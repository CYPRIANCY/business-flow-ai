import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { createAuthMiddleware } from '../src/middleware/auth.js';
import {
  createApiRateLimiter,
  createAuthRateLimiter,
  createForgotPasswordRateLimiter,
  createResendVerificationRateLimiter,
  createResetPasswordRateLimiter,
  createVerifyEmailRateLimiter,
} from '../src/middleware/rateLimiter.js';
import { createAuthRouter } from '../src/modules/auth/auth.routes.js';
import { AuthService } from '../src/modules/auth/auth.service.js';
import { ResendEmailProvider } from '../src/modules/email/email.provider.js';
import { EmailService } from '../src/modules/email/email.service.js';
import type { EmailMessage, EmailProvider, EmailSendResult } from '../src/modules/email/email.types.js';
import { hashPassword, validatePasswordStrength } from '../src/utils/password.js';
import { hashPasswordResetToken } from '../src/utils/passwordResetToken.js';
import { createMockAuthDatabase } from './helpers/mockAuthDb.js';

const TEST_SECRET = 'test-session-secret-with-at-least-32-characters-12345';

class MockEmailProvider implements EmailProvider {
  public readonly name = 'mock';
  public sentMessages: EmailMessage[] = [];
  public nextResult: EmailSendResult | Error | null = null;
  public configured = true;
  public sendDelayMs = 0;

  public isConfigured(): boolean {
    return this.configured;
  }

  public async send(message: EmailMessage): Promise<EmailSendResult> {
    if (this.sendDelayMs > 0) {
      await new Promise((r) => setTimeout(r, this.sendDelayMs));
    }
    if (!this.configured) {
      return {
        delivered: false,
        errorCode: 'EMAIL_PROVIDER_NOT_CONFIGURED',
      };
    }
    if (this.nextResult instanceof Error) {
      throw this.nextResult;
    }
    if (this.nextResult) {
      const res = this.nextResult;
      this.nextResult = null;
      if (res.delivered && res.messageId) {
        this.sentMessages.push(message);
      }
      return res;
    }
    this.sentMessages.push(message);
    return {
      delivered: true,
      messageId: `msg_${this.sentMessages.length}`,
    };
  }
}

function extractTokenFromEmail(message: EmailMessage): string {
  const match = message.text.match(/token=([^\s]+)/);
  if (!match) throw new Error('Token not found in email body');
  return decodeURIComponent(match[1]);
}

function buildTestHarness(
  options: {
    loginLimit?: number;
    resendLimit?: number;
    verifyLimit?: number;
    forgotPasswordLimit?: number;
    resetValidateLimit?: number;
    resetPasswordLimit?: number;
  } = {}
) {
  process.env.SESSION_SECRET = TEST_SECRET;
  process.env.COOKIE_SECURE = 'false';
  process.env.APP_URL = 'http://localhost:3000';

  const { state, prismaMock } = createMockAuthDatabase();
  const mockProvider = new MockEmailProvider();
  const emailService = new EmailService(mockProvider);
  const authService = new AuthService(
    prismaMock,
    emailService,
    () => TEST_SECRET,
    () => process.env.APP_URL || 'http://localhost:3000'
  );

  const { requireAuth, requireWorkspace } = createAuthMiddleware(
    prismaMock,
    () => TEST_SECRET
  );

  const authRouter = createAuthRouter({
    authService,
    requireAuthMiddleware: requireAuth,
    requireWorkspaceMiddleware: requireWorkspace,
    loginLimiter: createAuthRateLimiter(options.loginLimit ?? 100),
    resendLimiter: createResendVerificationRateLimiter(options.resendLimit ?? 100),
    verifyEmailLimiter: createVerifyEmailRateLimiter(options.verifyLimit ?? 100),
    forgotPasswordLimiter: createForgotPasswordRateLimiter(options.forgotPasswordLimit ?? 100),
    resetTokenValidationLimiter: createResetPasswordRateLimiter(
      options.resetValidateLimit ?? 100
    ),
    resetPasswordLimiter: createResetPasswordRateLimiter(options.resetPasswordLimit ?? 100),
  });

  const app = createApp({
    authRouter,
    apiLimiter: createApiRateLimiter(1000),
    cookieSecret: TEST_SECRET,
  });

  return { app, state, prismaMock, mockProvider, authService };
}

describe('Password UTF-8 byte & complexity policy', () => {
  it('enforces minimum length, letter+digit, and 72 UTF-8 byte limit', async () => {
    expect(validatePasswordStrength('Short1')).toMatch(/at least 8/);
    expect(validatePasswordStrength('onlyletters')).toMatch(/letter and one number/);
    expect(validatePasswordStrength('12345678')).toMatch(/letter and one number/);
    const multiBytePassword = `${'🔒'.repeat(25)}A1`;
    expect(multiBytePassword.length).toBeLessThan(72);
    expect(Buffer.byteLength(multiBytePassword, 'utf8')).toBeGreaterThan(72);
    expect(validatePasswordStrength(multiBytePassword)).toMatch(/72 UTF-8 bytes/);
    await expect(hashPassword(multiBytePassword)).rejects.toThrow(/72 UTF-8 bytes/);
  });
});

describe('Milestone 2: Registration, Email Verification, Welcome Email, Login & Sessions', () => {
  let harness: ReturnType<typeof buildTestHarness>;

  beforeEach(() => {
    harness = buildTestHarness();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.env.NODE_ENV = 'test';
    process.env.APP_URL = 'http://localhost:3000';
    process.env.COOKIE_SECURE = 'false';
  });

  it('registers atomically with delivery-neutral 202 response, default agency name, hashed token, and no cookie', async () => {
    const res = await request(harness.app).post('/api/v1/auth/register').send({
      name: 'Adaeze Okafor',
      email: '  Ada@LagosPulse.NG ',
      password: 'Password123',
    });

    expect(res.status).toBe(202);
    expect(res.body.success).toBe(true);
    expect(res.body.data.requiresEmailVerification).toBe(true);
    expect(res.body.data.message).toBe(
      'Your registration request has been received. If this email address is eligible for a new account, you will receive instructions to verify it. If you already have an account, please sign in or request a new verification email.'
    );
    expect(res.body.data.message.toLowerCase()).not.toContain('we have sent');
    expect(res.body.data.user).toBeUndefined();
    expect(res.body.data.workspace).toBeUndefined();
    expect(res.body.data.verificationEmailSent).toBeUndefined();
    expect(res.headers['set-cookie']).toBeUndefined();

    expect(harness.state.users).toHaveLength(1);
    expect(harness.state.users[0].email).toBe('ada@lagospulse.ng');
    expect(harness.state.users[0].emailVerifiedAt).toBeNull();
    expect(harness.state.businesses).toHaveLength(1);
    expect(harness.state.businesses[0].name).toBe("Adaeze Okafor's Agency");
    expect(harness.state.businesses[0].defaultCurrency).toBe('NGN');
    expect(harness.state.businesses[0].timezone).toBe('Africa/Lagos');
    expect(harness.state.businessMembers).toHaveLength(1);
    expect(harness.state.businessMembers[0].role).toBe('OWNER');
    expect(harness.state.activities).toHaveLength(1);
    expect(harness.state.activities[0].action).toBe('WORKSPACE_CREATED');
    expect(harness.state.verificationTokens).toHaveLength(1);
    expect(harness.state.sessions).toHaveLength(0);

    const verificationMessage = harness.mockProvider.sentMessages[0];
    expect(verificationMessage.text).toContain('http://localhost:3000/verify-email?token=');
    expect(verificationMessage.text).not.toContain('/api/v1/auth/verify-email');
    const rawToken = extractTokenFromEmail(verificationMessage);
    expect(harness.state.verificationTokens[0].tokenHash).not.toBe(rawToken);
    expect(harness.state.verificationTokens[0].tokenHash).toHaveLength(64);
  });

  it('returns without waiting for slow email provider I/O and commits account safely even if async email fails', async () => {
    harness.mockProvider.sendDelayMs = 800;

    const start = Date.now();
    const res = await request(harness.app).post('/api/v1/auth/register').send({
      name: 'Async User',
      email: 'async@lagospulse.ng',
      password: 'Password123',
    });
    const elapsedMs = Date.now() - start;

    expect(res.status).toBe(202);
    expect(elapsedMs).toBeLessThan(700);
    // Email provider has not finished sending yet when 202 is returned
    expect(harness.mockProvider.sentMessages).toHaveLength(0);
    expect(harness.state.users).toHaveLength(1);
    expect(harness.state.verificationTokens).toHaveLength(1);

    await new Promise((r) => setTimeout(r, 850));
    expect(harness.mockProvider.sentMessages).toHaveLength(1);

    // Async provider failure/rejection must NOT trigger unhandledRejection or roll back user/token
    harness.mockProvider.sendDelayMs = 0;
    let unhandledTriggered = false;
    const onUnhandled = () => {
      unhandledTriggered = true;
    };
    process.on('unhandledRejection', onUnhandled);

    try {
      harness.mockProvider.nextResult = new Error('Simulated async provider crash');
      const failRes = await request(harness.app).post('/api/v1/auth/register').send({
        name: 'Recoverable User',
        email: 'recover@lagospulse.ng',
        password: 'Password123',
      });

      expect(failRes.status).toBe(202);
      expect(failRes.body.data.message).toBe(res.body.data.message);
      await new Promise((r) => setTimeout(r, 30));

      expect(unhandledTriggered).toBe(false);
      expect(harness.state.users).toHaveLength(2);
      expect(harness.state.verificationTokens).toHaveLength(2);
      expect(harness.mockProvider.sentMessages).toHaveLength(1);

      // User recovers via resend-verification once provider recovers
      harness.mockProvider.nextResult = null;
      harness.state.verificationTokens[1].createdAt = new Date(Date.now() - 120 * 1000);
      const resendRes = await request(harness.app)
        .post('/api/v1/auth/resend-verification')
        .send({ email: 'recover@lagospulse.ng' });
      expect(resendRes.status).toBe(200);
      expect(harness.mockProvider.sentMessages).toHaveLength(2);

      const recoveredToken = extractTokenFromEmail(harness.mockProvider.sentMessages[1]);
      const verifyRes = await request(harness.app)
        .get('/api/v1/auth/verify-email')
        .query({ token: recoveredToken });
      expect(verifyRes.status).toBe(200);
      expect(verifyRes.body.data.verified).toBe(true);
    } finally {
      process.off('unhandledRejection', onUnhandled);
    }
  });

  it('returns identical generic non-enumerating response on duplicate registration without creating records or sending unsolicited emails', async () => {
    const first = await request(harness.app).post('/api/v1/auth/register').send({
      name: 'Adaeze Okafor',
      email: 'ada@lagospulse.ng',
      password: 'Password123',
      businessName: 'Lagos Pulse Studio',
    });
    expect(first.status).toBe(202);
    expect(harness.mockProvider.sentMessages).toHaveLength(1);

    const dup = await request(harness.app).post('/api/v1/auth/register').send({
      name: 'Other Name',
      email: 'ADA@lagospulse.ng',
      password: 'Password123',
    });

    expect(dup.status).toBe(first.status);
    expect(dup.body).toEqual(first.body);
    expect(dup.headers['set-cookie']).toBeUndefined();
    expect(harness.state.users).toHaveLength(1);
    expect(harness.state.businesses).toHaveLength(1);
    expect(harness.state.businessMembers).toHaveLength(1);
    expect(harness.state.activities).toHaveLength(1);
    expect(harness.state.verificationTokens).toHaveLength(1);
    expect(harness.mockProvider.sentMessages).toHaveLength(1);

    // Existing unverified user can still request a new verification email via resend-verification
    harness.state.verificationTokens[0].createdAt = new Date(Date.now() - 120 * 1000);
    const resend = await request(harness.app)
      .post('/api/v1/auth/resend-verification')
      .send({ email: 'ada@lagospulse.ng' });
    expect(resend.status).toBe(200);
    expect(harness.mockProvider.sentMessages).toHaveLength(2);
  });

  it('rejects invalid fields, weak passwords, and unexpected properties strictly across auth endpoints', async () => {
    const badEmail = await request(harness.app).post('/api/v1/auth/register').send({
      name: 'Test User',
      email: 'not-an-email',
      password: 'Password123',
    });
    expect(badEmail.status).toBe(400);

    const missing = await request(harness.app).post('/api/v1/auth/register').send({
      email: 'x@example.com',
    });
    expect(missing.status).toBe(400);

    const weak = await request(harness.app).post('/api/v1/auth/register').send({
      name: 'Test User',
      email: 'weak@example.com',
      password: 'short',
    });
    expect(weak.status).toBe(400);

    const extraRegister = await request(harness.app).post('/api/v1/auth/register').send({
      name: 'Strict User',
      email: 'strict@example.com',
      password: 'Password123',
      businessId: 'forged_biz',
      role: 'ADMIN',
    });
    expect(extraRegister.status).toBe(400);
    expect(extraRegister.body.error.code).toBe('VALIDATION_ERROR');
    expect(harness.state.users).toHaveLength(0);

    const extraLogin = await request(harness.app).post('/api/v1/auth/login').send({
      email: 'strict@example.com',
      password: 'Password123',
      rememberMe: true,
    });
    expect(extraLogin.status).toBe(400);
    expect(extraLogin.body.error.code).toBe('VALIDATION_ERROR');

    const extraResend = await request(harness.app)
      .post('/api/v1/auth/resend-verification')
      .send({
        email: 'strict@example.com',
        extraField: 'unexpected',
      });
    expect(extraResend.status).toBe(400);
    expect(extraResend.body.error.code).toBe('VALIDATION_ERROR');

    const extraVerify = await request(harness.app)
      .get('/api/v1/auth/verify-email')
      .query({ token: 'a'.repeat(32), businessId: 'forged' });
    expect(extraVerify.status).toBe(400);
    expect(extraVerify.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rolls back user, business, and membership atomically if registration transaction fails', async () => {
    harness.state.failNextTokenCreate = true;

    const res = await request(harness.app).post('/api/v1/auth/register').send({
      name: 'Rollback User',
      email: 'rollback@agency.ng',
      password: 'Password123',
    });

    expect(res.status).toBe(500);
    expect(harness.state.users).toHaveLength(0);
    expect(harness.state.businesses).toHaveLength(0);
    expect(harness.state.businessMembers).toHaveLength(0);
  });

  it('blocks unverified users from logging in or using protected endpoints', async () => {
    await request(harness.app).post('/api/v1/auth/register').send({
      name: 'Chidi Obi',
      email: 'chidi@agency.ng',
      password: 'Password123',
    });

    const loginRes = await request(harness.app).post('/api/v1/auth/login').send({
      email: 'chidi@agency.ng',
      password: 'Password123',
    });
    expect(loginRes.status).toBe(403);
    expect(loginRes.body.error.code).toBe('EMAIL_NOT_VERIFIED');
    expect(loginRes.headers['set-cookie']).toBeUndefined();

    const unverifiedRes = await request(harness.app).get('/api/v1/auth/me');
    expect(unverifiedRes.status).toBe(401);
  });

  it('verifies email once, rejects concurrent duplicate verification attempts, sends welcome email once, and rejects reused/expired/invalid tokens', async () => {
    await request(harness.app).post('/api/v1/auth/register').send({
      name: 'Adaeze Okafor',
      email: 'ada@lagospulse.ng',
      password: 'Password123',
      businessName: 'Lagos Pulse Media',
    });

    expect(harness.mockProvider.sentMessages).toHaveLength(1);
    const verificationToken = extractTokenFromEmail(harness.mockProvider.sentMessages[0]);

    const badVerify = await request(harness.app)
      .get('/api/v1/auth/verify-email')
      .query({ token: 'invalid-token-1234567890' });
    expect(badVerify.status).toBe(400);

    // Simultaneous verification attempts with same token: only one succeeds
    const [verifyA, verifyB] = await Promise.all([
      request(harness.app).get('/api/v1/auth/verify-email').query({ token: verificationToken }),
      request(harness.app).get('/api/v1/auth/verify-email').query({ token: verificationToken }),
    ]);
    const statuses = [verifyA.status, verifyB.status].sort((a, b) => a - b);
    expect(statuses).toEqual([200, 400]);

    const okVerify = verifyA.status === 200 ? verifyA : verifyB;
    expect(okVerify.body.data).toEqual({
      verified: true,
      emailVerifiedAt: expect.any(String),
    });
    expect(okVerify.body.data.welcomeEmailStatus).toBeUndefined();
    expect(okVerify.body.data.welcomeEmailSent).toBeUndefined();

    // Welcome email dispatched asynchronously once after verification commit
    await new Promise((r) => setTimeout(r, 20));
    expect(harness.mockProvider.sentMessages).toHaveLength(2);
    const welcomeMsg = harness.mockProvider.sentMessages[1];
    expect(welcomeMsg.subject).toContain('Welcome to BusinessFlow AI');
    expect(welcomeMsg.text).toContain('Hi Adaeze');
    expect(welcomeMsg.text).toContain('Lagos Pulse Media');
    expect(welcomeMsg.text).toContain('customers, enquiries, tasks, and follow-ups');

    // Repeating welcome dispatch does NOT duplicate
    const repeatWelcome = await harness.authService.dispatchWelcomeEmailIfPending(
      harness.state.users[0].id
    );
    expect(repeatWelcome.sentNow).toBe(false);
    expect(harness.mockProvider.sentMessages).toHaveLength(2);

    // Expired token rejected
    await request(harness.app).post('/api/v1/auth/register').send({
      name: 'Expired User',
      email: 'expired@agency.ng',
      password: 'Password123',
    });
    const expToken = extractTokenFromEmail(harness.mockProvider.sentMessages[2]);
    harness.state.verificationTokens[1].expiresAt = new Date(Date.now() - 1000);
    const expVerify = await request(harness.app)
      .get('/api/v1/auth/verify-email')
      .query({ token: expToken });
    expect(expVerify.status).toBe(400);
  });

  it('returns verify-email response without waiting for slow welcome email I/O, commits before dispatch, and ignores async welcome rejections', async () => {
    await request(harness.app).post('/api/v1/auth/register').send({
      name: 'Async Welcome User',
      email: 'async-welcome@agency.ng',
      password: 'Password123',
      businessName: 'Fast Verify Studio',
    });

    const user = harness.state.users[0];
    // Welcome email must never dispatch before verification
    const preVerifyAttempt = await harness.authService.dispatchWelcomeEmailIfPending(user.id);
    expect(preVerifyAttempt.sentNow).toBe(false);
    expect(harness.mockProvider.sentMessages).toHaveLength(1);

    const token = extractTokenFromEmail(harness.mockProvider.sentMessages[0]);

    // Delay welcome email provider by 800ms to prove verify-email returns before delivery
    harness.mockProvider.sendDelayMs = 800;
    const start = Date.now();
    const verifyRes = await request(harness.app)
      .get('/api/v1/auth/verify-email')
      .query({ token });
    const elapsedMs = Date.now() - start;

    expect(verifyRes.status).toBe(200);
    expect(elapsedMs).toBeLessThan(700);
    expect(verifyRes.body.data).toEqual({
      verified: true,
      emailVerifiedAt: expect.any(String),
    });
    expect(verifyRes.body.data.welcomeEmailSent).toBeUndefined();
    expect(verifyRes.body.data.welcomeEmailStatus).toBeUndefined();

    // Verification transaction committed even before welcome email finishes sending
    expect(user.emailVerifiedAt).not.toBeNull();
    expect(harness.state.verificationTokens[0].usedAt).not.toBeNull();
    expect(harness.mockProvider.sentMessages).toHaveLength(1);

    await new Promise((r) => setTimeout(r, 850));
    expect(harness.mockProvider.sentMessages).toHaveLength(2);
    expect(user.welcomeEmailStatus).toBe('SENT');

    // Rejected async welcome-email dispatch must not trigger unhandledRejection or undo verification
    harness.mockProvider.sendDelayMs = 0;
    let unhandledTriggered = false;
    const onUnhandled = () => {
      unhandledTriggered = true;
    };
    process.on('unhandledRejection', onUnhandled);

    try {
      await request(harness.app).post('/api/v1/auth/register').send({
        name: 'Rejected Welcome User',
        email: 'rejected-welcome@agency.ng',
        password: 'Password123',
      });
      const token2 = extractTokenFromEmail(harness.mockProvider.sentMessages[2]);
      harness.mockProvider.nextResult = new Error('Simulated async welcome failure');

      const verifyRes2 = await request(harness.app)
        .get('/api/v1/auth/verify-email')
        .query({ token: token2 });
      expect(verifyRes2.status).toBe(200);
      expect(verifyRes2.body.data.verified).toBe(true);

      await new Promise((r) => setTimeout(r, 30));
      expect(unhandledTriggered).toBe(false);
      expect(harness.state.users[1].emailVerifiedAt).not.toBeNull();
      expect(harness.state.users[1].welcomeEmailStatus).toBe('FAILED');
      expect(harness.mockProvider.sentMessages).toHaveLength(3);
    } finally {
      process.off('unhandledRejection', onUnhandled);
    }
  });

  it('recovers welcome email safely across FAILED, verified NOT_SENT, stale SENDING lock, and concurrent claims', async () => {
    await request(harness.app).post('/api/v1/auth/register').send({
      name: 'Tolu Adeyemi',
      email: 'tolu@agency.ng',
      password: 'Password123',
    });

    const token = extractTokenFromEmail(harness.mockProvider.sentMessages[0]);
    harness.mockProvider.nextResult = {
      delivered: false,
      errorCode: 'HTTP_500',
    };

    const verifyRes = await request(harness.app)
      .get('/api/v1/auth/verify-email')
      .query({ token });

    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data).toEqual({
      verified: true,
      emailVerifiedAt: expect.any(String),
    });
    expect(verifyRes.body.data.welcomeEmailStatus).toBeUndefined();
    expect(verifyRes.body.data.welcomeEmailSent).toBeUndefined();
    expect(harness.state.users[0].emailVerifiedAt).not.toBeNull();

    // Wait for async non-blocking welcome email attempt to settle as FAILED
    await new Promise((r) => setTimeout(r, 20));
    expect(harness.state.users[0].welcomeEmailStatus).toBe('FAILED');

    // Missing provider messageId stays FAILED
    harness.mockProvider.nextResult = { delivered: true };
    const retryMissingId = await harness.authService.retryFailedWelcomeEmail(
      harness.state.users[0].id
    );
    expect(retryMissingId.sentNow).toBe(false);
    expect(harness.state.users[0].welcomeEmailStatus).toBe('FAILED');

    // Simulate stale SENDING lock (> 5 minutes old): login recovers and sends once
    harness.state.users[0].welcomeEmailStatus = 'SENDING';
    harness.state.users[0].welcomeEmailClaimedAt = new Date(Date.now() - 6 * 60 * 1000);

    const loginRes = await request(harness.app).post('/api/v1/auth/login').send({
      email: 'tolu@agency.ng',
      password: 'Password123',
    });
    expect(loginRes.status).toBe(200);

    await new Promise((r) => setTimeout(r, 20));
    expect(harness.state.users[0].welcomeEmailStatus).toBe('SENT');
    expect(harness.state.users[0].welcomeEmailMessageId).toBe('msg_2');

    // Second user: verified NOT_SENT recovery on login + concurrent claim protection
    await request(harness.app).post('/api/v1/auth/register').send({
      name: 'Kemi Yusuf',
      email: 'kemi@agency.ng',
      password: 'Password123',
    });
    const kemiUser = harness.state.users[1];
    kemiUser.emailVerifiedAt = new Date();
    kemiUser.welcomeEmailStatus = 'NOT_SENT';

    // Concurrent direct claims: only 1 succeeds
    harness.mockProvider.sendDelayMs = 15;
    const [claim1, claim2, claim3] = await Promise.all([
      harness.authService.dispatchWelcomeEmailIfPending(kemiUser.id),
      harness.authService.dispatchWelcomeEmailIfPending(kemiUser.id),
      harness.authService.dispatchWelcomeEmailIfPending(kemiUser.id),
    ]);
    harness.mockProvider.sendDelayMs = 0;

    const sentCount = [claim1, claim2, claim3].filter((c) => c.sentNow).length;
    expect(sentCount).toBe(1);
    expect(kemiUser.welcomeEmailStatus).toBe('SENT');

    // Also confirm login recovery handles NOT_SENT when emailVerifiedAt is already set
    await request(harness.app).post('/api/v1/auth/register').send({
      name: 'Bola Peters',
      email: 'bola@agency.ng',
      password: 'Password123',
    });
    const bolaUser = harness.state.users[2];
    bolaUser.emailVerifiedAt = new Date();
    bolaUser.welcomeEmailStatus = 'NOT_SENT';

    const bolaLogin = await request(harness.app).post('/api/v1/auth/login').send({
      email: 'bola@agency.ng',
      password: 'Password123',
    });
    expect(bolaLogin.status).toBe(200);
    await new Promise((r) => setTimeout(r, 20));
    expect(bolaUser.welcomeEmailStatus).toBe('SENT');
  });

  it('prevents concurrent resend-verification race while preserving cooldown, rate limit, and non-enumeration', async () => {
    const rateHarness = buildTestHarness({ resendLimit: 5 });

    await request(rateHarness.app).post('/api/v1/auth/register').send({
      name: 'Seyi Balogun',
      email: 'seyi@agency.ng',
      password: 'Password123',
    });
    const firstToken = extractTokenFromEmail(rateHarness.mockProvider.sentMessages[0]);

    // Backdate token creation past 60s cooldown
    rateHarness.state.verificationTokens[0].createdAt = new Date(Date.now() - 120 * 1000);

    // Simultaneous resend calls must serialize via user lock so only 1 replacement token/email is issued
    const [simA, simB] = await Promise.all([
      request(rateHarness.app).post('/api/v1/auth/resend-verification').send({ email: 'seyi@agency.ng' }),
      request(rateHarness.app).post('/api/v1/auth/resend-verification').send({ email: 'seyi@agency.ng' }),
    ]);
    expect(simA.status).toBe(200);
    expect(simB.status).toBe(200);
    expect(simA.body.data.message).toBe(simB.body.data.message);
    expect(rateHarness.mockProvider.sentMessages).toHaveLength(2);
    expect(rateHarness.state.verificationTokens).toHaveLength(2);

    // Unknown email returns identical generic response
    const resendUnknown = await request(rateHarness.app)
      .post('/api/v1/auth/resend-verification')
      .send({ email: 'unknown@agency.ng' });
    expect(resendUnknown.status).toBe(200);
    expect(resendUnknown.body.data.message).toBe(simA.body.data.message);
    expect(rateHarness.mockProvider.sentMessages).toHaveLength(2);
    expect(rateHarness.mockProvider.sentMessages[1].subject).toContain('Verify your email');

    // First token was revoked when replacement token was created
    const oldTokenTry = await request(rateHarness.app)
      .get('/api/v1/auth/verify-email')
      .query({ token: firstToken });
    expect(oldTokenTry.status).toBe(400);

    // Next two calls hit cooldown + rate limit (5 max: simA, simB, resendUnknown, cooldown, 5th -> 200; 6th -> 429)
    const cooldownRes = await request(rateHarness.app)
      .post('/api/v1/auth/resend-verification')
      .send({ email: 'seyi@agency.ng' });
    expect(cooldownRes.status).toBe(200);
    const fifthRes = await request(rateHarness.app)
      .post('/api/v1/auth/resend-verification')
      .send({ email: 'seyi@agency.ng' });
    expect(fifthRes.status).toBe(200);
    const rateLimited = await request(rateHarness.app)
      .post('/api/v1/auth/resend-verification')
      .send({ email: 'seyi@agency.ng' });
    expect(rateLimited.status).toBe(429);
  });

  it('handles login, signed HTTP-only cookies, multi-device session preservation, /me, logout, CSRF, and rate limiting', async () => {
    const rateHarness = buildTestHarness({ loginLimit: 7 });

    await request(rateHarness.app).post('/api/v1/auth/register').send({
      name: 'Adaeze Okafor',
      email: 'ada@lagospulse.ng',
      password: 'Password123',
    });
    const token = extractTokenFromEmail(rateHarness.mockProvider.sentMessages[0]);
    await request(rateHarness.app).get('/api/v1/auth/verify-email').query({ token });

    // Unknown email & wrong password give identical generic 401
    const unknownLogin = await request(rateHarness.app).post('/api/v1/auth/login').send({
      email: 'nobody@agency.ng',
      password: 'Password123',
    });
    const badPwLogin = await request(rateHarness.app).post('/api/v1/auth/login').send({
      email: 'ada@lagospulse.ng',
      password: 'WrongPassword1',
    });
    expect(unknownLogin.status).toBe(401);
    expect(badPwLogin.status).toBe(401);
    expect(unknownLogin.body.error.message).toBe(badPwLogin.body.error.message);

    // Device 1 login (no Origin header -> unauthenticated non-browser API client allowed)
    const device1 = request.agent(rateHarness.app);
    const loginRes1 = await device1.post('/api/v1/auth/login').send({
      email: 'ada@lagospulse.ng',
      password: 'Password123',
    });
    expect(loginRes1.status).toBe(200);
    const cookies1 = loginRes1.headers['set-cookie'] as unknown as string[];
    expect(cookies1[0]).toContain('bf_session=');
    expect(cookies1[0]).toContain('HttpOnly');
    expect(cookies1[0]).toContain('SameSite=Lax');

    // Device 2 login preserves Device 1's active session
    const device2 = request.agent(rateHarness.app);
    const loginRes2 = await device2.post('/api/v1/auth/login').send({
      email: 'ada@lagospulse.ng',
      password: 'Password123',
    });
    expect(loginRes2.status).toBe(200);
    expect(rateHarness.state.sessions).toHaveLength(2);
    expect(rateHarness.state.sessions[0].revokedAt).toBeNull();
    expect(rateHarness.state.sessions[1].revokedAt).toBeNull();

    // Both devices access /me successfully
    const me1 = await device1.get('/api/v1/auth/me');
    const me2 = await device2.get('/api/v1/auth/me');
    expect(me1.status).toBe(200);
    expect(me2.status).toBe(200);
    expect(me1.body.data.user.email).toBe('ada@lagospulse.ng');
    expect(me1.body.data.user.passwordHash).toBeUndefined();
    expect(me1.body.data.workspace.name).toBe("Adaeze Okafor's Agency");

    // Tampered cookie rejected
    const tamperedRes = await request(rateHarness.app)
      .get('/api/v1/auth/me')
      .set('Cookie', ['bf_session=s%3Atampered-token.invalidsignature']);
    expect(tamperedRes.status).toBe(401);

    // Cookie-authenticated POST /logout WITHOUT Origin/Referer/Sec-Fetch-Site is rejected (403)
    const missingHeaderLogout = await device1.post('/api/v1/auth/logout');
    expect(missingHeaderLogout.status).toBe(403);
    expect(missingHeaderLogout.body.error.code).toBe('INVALID_ORIGIN');

    // Cross-site Origin rejected
    const csrfRes = await device1
      .post('/api/v1/auth/logout')
      .set('Origin', 'https://evil-site.example');
    expect(csrfRes.status).toBe(403);
    expect(csrfRes.body.error.code).toBe('INVALID_ORIGIN');

    // Cross-site Sec-Fetch-Site rejected even without Origin
    const fetchMetaCsrf = await device1
      .post('/api/v1/auth/logout')
      .set('Sec-Fetch-Site', 'cross-site');
    expect(fetchMetaCsrf.status).toBe(403);
    expect(fetchMetaCsrf.body.error.code).toBe('INVALID_ORIGIN');

    // Valid same-origin logout revokes Device 1 session while keeping Device 2 active
    const logoutRes = await device1
      .post('/api/v1/auth/logout')
      .set('Origin', 'http://localhost:3000');
    expect(logoutRes.status).toBe(200);
    expect(rateHarness.state.sessions[0].revokedAt).not.toBeNull();
    expect(rateHarness.state.sessions[1].revokedAt).toBeNull();

    // Reuse of Device 1's captured cookie after logout is rejected, while Device 2 remains signed in
    const reuseRes = await request(rateHarness.app)
      .get('/api/v1/auth/me')
      .set('Cookie', cookies1);
    expect(reuseRes.status).toBe(401);
    expect((await device2.get('/api/v1/auth/me')).status).toBe(200);

    // Device 2 can also log out cleanly using Sec-Fetch-Site: same-origin
    const device2Logout = await device2
      .post('/api/v1/auth/logout')
      .set('Sec-Fetch-Site', 'same-origin');
    expect(device2Logout.status).toBe(200);

    // Expired session rejected
    const login3 = await request(rateHarness.app).post('/api/v1/auth/login').send({
      email: 'ada@lagospulse.ng',
      password: 'Password123',
    });
    const cookies3 = login3.headers['set-cookie'] as unknown as string[];
    rateHarness.state.sessions[2].expiresAt = new Date(Date.now() - 1000);
    const expiredRes = await request(rateHarness.app)
      .get('/api/v1/auth/me')
      .set('Cookie', cookies3);
    expect(expiredRes.status).toBe(401);

    // Rate limit triggered on 7th auth request (register + 6 logins/attempts)
    await request(rateHarness.app).post('/api/v1/auth/login').send({
      email: 'ada@lagospulse.ng',
      password: 'Password123',
    });
    const rateLimitedLogin = await request(rateHarness.app).post('/api/v1/auth/login').send({
      email: 'ada@lagospulse.ng',
      password: 'Password123',
    });
    expect(rateLimitedLogin.status).toBe(429);
  });

  it('enforces strict HTTPS origin trust in production without trusting HTTP host variant', async () => {
    await request(harness.app).post('/api/v1/auth/register').send({
      name: 'Prod Owner',
      email: 'prod@agency.ng',
      password: 'Password123',
    });
    const token = extractTokenFromEmail(harness.mockProvider.sentMessages[0]);
    await request(harness.app).get('/api/v1/auth/verify-email').query({ token });

    const agent = request.agent(harness.app);
    await agent.post('/api/v1/auth/login').send({
      email: 'prod@agency.ng',
      password: 'Password123',
    });

    process.env.NODE_ENV = 'production';
    process.env.APP_URL = 'https://app.businessflow.ng';

    // HTTP variant of same host must be rejected in production
    const httpDowngrade = await agent
      .post('/api/v1/auth/logout')
      .set('Host', 'app.businessflow.ng')
      .set('Origin', 'http://app.businessflow.ng');
    expect(httpDowngrade.status).toBe(403);
    expect(httpDowngrade.body.error.code).toBe('INVALID_ORIGIN');

    // Missing Origin/Referer on cookie-authenticated request rejected in production
    const missingInProd = await agent
      .post('/api/v1/auth/logout')
      .set('Host', 'app.businessflow.ng');
    expect(missingInProd.status).toBe(403);
    expect(missingInProd.body.error.code).toBe('INVALID_ORIGIN');

    // Exact HTTPS APP_URL origin succeeds
    const validHttps = await agent
      .post('/api/v1/auth/logout')
      .set('Host', 'app.businessflow.ng')
      .set('Origin', 'https://app.businessflow.ng');
    expect(validHttps.status).toBe(200);
  });

  it('denies protected route access if session exists for an unverified user', async () => {
    await request(harness.app).post('/api/v1/auth/register').send({
      name: 'Unverified User',
      email: 'unverified@agency.ng',
      password: 'Password123',
    });

    const loginAttempt = await request(harness.app).post('/api/v1/auth/login').send({
      email: 'unverified@agency.ng',
      password: 'Password123',
    });
    expect(loginAttempt.status).toBe(403);

    const { hashSessionToken, generateSessionToken, getSessionExpirationDate } = await import(
      '../src/utils/sessionToken.js'
    );
    const rawToken = generateSessionToken();
    harness.state.sessions.push({
      id: 'ses_forced',
      userId: harness.state.users[0].id,
      businessId: harness.state.businesses[0].id,
      tokenHash: hashSessionToken(rawToken, TEST_SECRET),
      expiresAt: getSessionExpirationDate(),
      revokedAt: null,
      lastSeenAt: null,
      userAgent: null,
      ipAddress: null,
      createdAt: new Date(),
    });

    const { createHmac } = await import('node:crypto');
    const sig = createHmac('sha256', TEST_SECRET)
      .update(rawToken)
      .digest('base64')
      .replace(/=+$/, '');
    const signedCookie = `bf_session=s%3A${encodeURIComponent(`${rawToken}.${sig}`)}`;

    const meRes = await request(harness.app)
      .get('/api/v1/auth/me')
      .set('Cookie', [signedCookie]);
    expect(meRes.status).toBe(403);
    expect(meRes.body.error.code).toBe('EMAIL_NOT_VERIFIED');
  });

  it('enforces dedicated rate limiting on GET /api/v1/auth/verify-email without weakening general or other auth limits', async () => {
    const rateHarness = buildTestHarness({ verifyLimit: 3, loginLimit: 5, resendLimit: 2 });

    await request(rateHarness.app).post('/api/v1/auth/register').send({
      name: 'Rate Limit User',
      email: 'verify-limit@agency.ng',
      password: 'Password123',
    });
    const validToken = extractTokenFromEmail(rateHarness.mockProvider.sentMessages[0]);

    // 1st attempt: invalid token (< limit) -> 400 + general API & verify limiter headers present
    const attempt1 = await request(rateHarness.app)
      .get('/api/v1/auth/verify-email')
      .query({ token: 'invalid-token-attempt-123456' });
    expect(attempt1.status).toBe(400);
    expect(attempt1.headers['ratelimit-limit']).toBeDefined();

    // 2nd attempt: valid token (< limit) -> 200
    const attempt2 = await request(rateHarness.app)
      .get('/api/v1/auth/verify-email')
      .query({ token: validToken });
    expect(attempt2.status).toBe(200);

    // 3rd attempt: at limit (even malformed short query triggers rate limiter first, then validation) -> 400
    const attempt3 = await request(rateHarness.app)
      .get('/api/v1/auth/verify-email')
      .query({ token: 'short' });
    expect(attempt3.status).toBe(400);

    // 4th attempt: exceeds verifyEmailLimiter -> 429 regardless of token format/existence (no validation/DB leak)
    const attempt4 = await request(rateHarness.app)
      .get('/api/v1/auth/verify-email')
      .query({ token: 'short' });
    expect(attempt4.status).toBe(429);
    expect(attempt4.body).toEqual({
      success: false,
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many verification attempts. Please try again later.',
      },
    });

    // Other auth routes remain operational under their own independent rate limiters
    const loginRes = await request(rateHarness.app).post('/api/v1/auth/login').send({
      email: 'verify-limit@agency.ng',
      password: 'Password123',
    });
    expect(loginRes.status).toBe(200);
  });
});

describe('ResendEmailProvider HTTP & Error Handling', () => {
  const prevKey = process.env.RESEND_API_KEY;
  const prevFrom = process.env.EMAIL_FROM;

  afterEach(() => {
    vi.restoreAllMocks();
    if (prevKey !== undefined) process.env.RESEND_API_KEY = prevKey;
    else delete process.env.RESEND_API_KEY;
    if (prevFrom !== undefined) process.env.EMAIL_FROM = prevFrom;
    else delete process.env.EMAIL_FROM;
  });

  const sampleMsg: EmailMessage = {
    to: 'test@example.com',
    subject: 'Test',
    html: '<p>Test</p>',
    text: 'Test',
  };

  it('fails safely without pretending delivery when credentials are missing', async () => {
    delete process.env.RESEND_API_KEY;
    delete process.env.EMAIL_FROM;

    const provider = new ResendEmailProvider();
    expect(provider.isConfigured()).toBe(false);
    const result = await provider.send(sampleMsg);
    expect(result.delivered).toBe(false);
    expect(result.errorCode).toBe('EMAIL_PROVIDER_NOT_CONFIGURED');
  });

  it('handles mocked HTTP success with ID, success without ID, HTTP errors, network errors, and timeouts', async () => {
    process.env.RESEND_API_KEY = 're_test_key';
    process.env.EMAIL_FROM = 'BusinessFlow AI <no-reply@businessflow.ng>';
    const provider = new ResendEmailProvider();
    expect(provider.isConfigured()).toBe(true);

    // 1. Successful HTTP 200 with message ID
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ id: 're_msg_123' }), { status: 200 })
    );
    const okRes = await provider.send(sampleMsg);
    expect(okRes).toEqual({ delivered: true, messageId: 're_msg_123' });

    // 2. HTTP 200 missing message ID -> NOT delivered
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    const missingIdRes = await provider.send(sampleMsg);
    expect(missingIdRes.delivered).toBe(false);
    expect(missingIdRes.errorCode).toBe('MISSING_PROVIDER_MESSAGE_ID');

    // 3. HTTP 500 error
    fetchMock.mockResolvedValueOnce(new Response('Internal Error', { status: 500 }));
    const httpErrRes = await provider.send(sampleMsg);
    expect(httpErrRes.delivered).toBe(false);
    expect(httpErrRes.errorCode).toBe('HTTP_500');

    // 4. Network error
    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));
    const netErrRes = await provider.send(sampleMsg);
    expect(netErrRes.delivered).toBe(false);
    expect(netErrRes.errorCode).toBe('PROVIDER_NETWORK_ERROR');

    // 5. Timeout error
    const timeoutErr = new Error('The operation timed out.');
    timeoutErr.name = 'TimeoutError';
    fetchMock.mockRejectedValueOnce(timeoutErr);
    const timeoutRes = await provider.send(sampleMsg);
    expect(timeoutRes.delivered).toBe(false);
    expect(timeoutRes.errorCode).toBe('PROVIDER_TIMEOUT');
  });
});

describe('Enhancement B Stage B2: Forgot Password & Reset Password', () => {
  let harness: ReturnType<typeof buildTestHarness>;

  async function createVerifiedUser(
    targetHarness: ReturnType<typeof buildTestHarness>,
    email: string,
    name: string,
    password = 'Password123'
  ) {
    await request(targetHarness.app).post('/api/v1/auth/register').send({
      name,
      email,
      password,
    });
    await new Promise((r) => setTimeout(r, 20));
    const verifyMsg = targetHarness.mockProvider.sentMessages.find(
      (m) => m.to === email.trim().toLowerCase() && m.subject.includes('Verify')
    );
    if (!verifyMsg) throw new Error('Expected verification email');
    const verifyToken = extractTokenFromEmail(verifyMsg);
    await request(targetHarness.app).get('/api/v1/auth/verify-email').query({ token: verifyToken });
    await new Promise((r) => setTimeout(r, 20));
  }

  beforeEach(() => {
    harness = buildTestHarness();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.env.NODE_ENV = 'test';
    process.env.APP_URL = 'http://localhost:3000';
    process.env.COOKIE_SECURE = 'false';
  });

  it('returns identical generic 200 responses for known verified, unknown, and unverified emails while only issuing hashed reset tokens for verified users', async () => {
    process.env.APP_URL = 'https://app.businessflow.ng';
    await createVerifiedUser(harness, 'verified@lagospulse.ng', 'Adaeze Okafor');

    await request(harness.app).post('/api/v1/auth/register').send({
      name: 'Unverified User',
      email: 'unverified@lagospulse.ng',
      password: 'Password123',
    });
    await new Promise((r) => setTimeout(r, 20));

    const sentCountBefore = harness.mockProvider.sentMessages.length;

    const unknownRes = await request(harness.app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'nobody@lagospulse.ng' });
    expect(unknownRes.status).toBe(200);
    expect(unknownRes.body).toEqual({
      success: true,
      data: {
        message:
          'If an account exists for that email address, password reset instructions have been sent.',
      },
    });
    expect(harness.state.passwordResetTokens).toHaveLength(0);
    expect(harness.mockProvider.sentMessages).toHaveLength(sentCountBefore);

    const unverifiedRes = await request(harness.app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'UNVERIFIED@lagospulse.ng' });
    expect(unverifiedRes.status).toBe(200);
    expect(unverifiedRes.body).toEqual(unknownRes.body);
    expect(harness.state.passwordResetTokens).toHaveLength(0);
    expect(harness.mockProvider.sentMessages).toHaveLength(sentCountBefore);

    const verifiedRes = await request(harness.app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: '  VERIFIED@LagosPulse.ng ' });
    expect(verifiedRes.status).toBe(200);
    expect(verifiedRes.body).toEqual(unknownRes.body);

    await new Promise((r) => setTimeout(r, 20));
    expect(harness.state.passwordResetTokens).toHaveLength(1);
    expect(harness.mockProvider.sentMessages).toHaveLength(sentCountBefore + 1);

    const resetEmail = harness.mockProvider.sentMessages[sentCountBefore];
    expect(resetEmail.to).toBe('verified@lagospulse.ng');
    expect(resetEmail.subject).toBe('Reset your password for BusinessFlow AI');
    expect(resetEmail.text).toContain('https://app.businessflow.ng/reset-password?token=');
    expect(resetEmail.text).toContain('1 hour');
    expect(resetEmail.html).toContain('https://app.businessflow.ng/reset-password?token=');

    const rawResetToken = extractTokenFromEmail(resetEmail);
    expect(harness.state.passwordResetTokens[0].tokenHash).not.toBe(rawResetToken);
    expect(harness.state.passwordResetTokens[0].tokenHash).toBe(
      hashPasswordResetToken(rawResetToken, TEST_SECRET)
    );
    expect(harness.state.passwordResetTokens[0].tokenHash).toHaveLength(64);
  });

  it('enforces 60s cooldown, concurrent request serialization, replacement-token revocation, and safe async email failure handling', async () => {
    await createVerifiedUser(harness, 'ada@lagospulse.ng', 'Adaeze Okafor');
    const initialEmailCount = harness.mockProvider.sentMessages.length;

    // Concurrent forgot-password requests serialize cleanly so only 1 token/email is issued
    const [reqA, reqB] = await Promise.all([
      request(harness.app).post('/api/v1/auth/forgot-password').send({ email: 'ada@lagospulse.ng' }),
      request(harness.app).post('/api/v1/auth/forgot-password').send({ email: 'ada@lagospulse.ng' }),
    ]);
    expect(reqA.status).toBe(200);
    expect(reqB.status).toBe(200);
    expect(reqA.body).toEqual(reqB.body);

    await new Promise((r) => setTimeout(r, 20));
    expect(harness.state.passwordResetTokens).toHaveLength(1);
    expect(harness.mockProvider.sentMessages).toHaveLength(initialEmailCount + 1);
    const firstToken = extractTokenFromEmail(
      harness.mockProvider.sentMessages[harness.mockProvider.sentMessages.length - 1]
    );

    // Within 60s cooldown: returns generic 200 without issuing another token
    const cooldownRes = await request(harness.app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'ada@lagospulse.ng' });
    expect(cooldownRes.status).toBe(200);
    await new Promise((r) => setTimeout(r, 20));
    expect(harness.state.passwordResetTokens).toHaveLength(1);

    // Backdate past 60s cooldown and simulate provider exception -> still 200, no unhandledRejection, old token revoked
    harness.state.passwordResetTokens[0].createdAt = new Date(Date.now() - 120 * 1000);
    let unhandledTriggered = false;
    const onUnhandled = () => {
      unhandledTriggered = true;
    };
    process.on('unhandledRejection', onUnhandled);
    try {
      harness.mockProvider.nextResult = new Error('Simulated Resend outage');
      const failureSafeRes = await request(harness.app)
        .post('/api/v1/auth/forgot-password')
        .send({ email: 'ada@lagospulse.ng' });
      expect(failureSafeRes.status).toBe(200);
      expect(failureSafeRes.body).toEqual(reqA.body);
      await new Promise((r) => setTimeout(r, 20));
      expect(unhandledTriggered).toBe(false);
    } finally {
      process.off('unhandledRejection', onUnhandled);
    }

    expect(harness.state.passwordResetTokens).toHaveLength(2);
    expect(harness.state.passwordResetTokens[0].revokedAt).not.toBeNull();

    // First token is now revoked and rejected by validation
    const oldValidation = await request(harness.app)
      .post('/api/v1/auth/reset-password/validate')
      .send({ token: firstToken });
    expect(oldValidation.status).toBe(400);
    expect(oldValidation.body.error.code).toBe('INVALID_OR_EXPIRED_PASSWORD_RESET_TOKEN');
  });

  it('validates tokens without consuming them and rejects invalid, expired, used, and revoked tokens', async () => {
    await createVerifiedUser(harness, 'ada@lagospulse.ng', 'Adaeze Okafor');
    await request(harness.app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'ada@lagospulse.ng' });
    await new Promise((r) => setTimeout(r, 20));

    const validToken = extractTokenFromEmail(
      harness.mockProvider.sentMessages[harness.mockProvider.sentMessages.length - 1]
    );

    // Valid token succeeds without consuming it
    const validate1 = await request(harness.app)
      .post('/api/v1/auth/reset-password/validate')
      .send({ token: validToken });
    const validate2 = await request(harness.app)
      .post('/api/v1/auth/reset-password/validate')
      .send({ token: validToken });
    expect(validate1.status).toBe(200);
    expect(validate1.body).toEqual({ success: true, data: { valid: true } });
    expect(validate2.status).toBe(200);
    expect(harness.state.passwordResetTokens[0].usedAt).toBeNull();

    // Unknown token fails
    const unknownValidate = await request(harness.app)
      .post('/api/v1/auth/reset-password/validate')
      .send({ token: 'unknown_reset_token_1234567890' });
    expect(unknownValidate.status).toBe(400);
    expect(unknownValidate.body.error.code).toBe('INVALID_OR_EXPIRED_PASSWORD_RESET_TOKEN');

    // Malformed / unexpected fields fail strict validation
    const malformedValidate = await request(harness.app)
      .post('/api/v1/auth/reset-password/validate')
      .send({ token: 'short', extra: true });
    expect(malformedValidate.status).toBe(400);
    expect(malformedValidate.body.error.code).toBe('VALIDATION_ERROR');

    // Expired token fails
    harness.state.passwordResetTokens[0].expiresAt = new Date(Date.now() - 1000);
    const expiredValidate = await request(harness.app)
      .post('/api/v1/auth/reset-password/validate')
      .send({ token: validToken });
    expect(expiredValidate.status).toBe(400);
    expect(expiredValidate.body.error.code).toBe('INVALID_OR_EXPIRED_PASSWORD_RESET_TOKEN');

    // Used token fails
    harness.state.passwordResetTokens[0].expiresAt = new Date(Date.now() + 60 * 60 * 1000);
    harness.state.passwordResetTokens[0].usedAt = new Date();
    const usedValidate = await request(harness.app)
      .post('/api/v1/auth/reset-password/validate')
      .send({ token: validToken });
    expect(usedValidate.status).toBe(400);
    expect(usedValidate.body.error.code).toBe('INVALID_OR_EXPIRED_PASSWORD_RESET_TOKEN');
  });

  it('enforces password policy, updates hash, revokes only target user sessions, clears cookie, preserves emailVerifiedAt, and rejects concurrent reuse', async () => {
    await createVerifiedUser(harness, 'usera@lagospulse.ng', 'User A', 'OldPassword1');
    await createVerifiedUser(harness, 'userb@lagospulse.ng', 'User B', 'UserBPassword1');

    const userA = harness.state.users.find((u) => u.email === 'usera@lagospulse.ng')!;
    const userB = harness.state.users.find((u) => u.email === 'userb@lagospulse.ng')!;
    const originalVerifiedAt = userA.emailVerifiedAt;
    const originalHashA = userA.passwordHash;

    // Sign in User A across two devices and User B on one device
    const agentA1 = request.agent(harness.app);
    const agentA2 = request.agent(harness.app);
    const agentB = request.agent(harness.app);
    await agentA1.post('/api/v1/auth/login').send({ email: 'usera@lagospulse.ng', password: 'OldPassword1' });
    await agentA2.post('/api/v1/auth/login').send({ email: 'usera@lagospulse.ng', password: 'OldPassword1' });
    await agentB.post('/api/v1/auth/login').send({ email: 'userb@lagospulse.ng', password: 'UserBPassword1' });

    expect((await agentA1.get('/api/v1/auth/me')).status).toBe(200);
    expect((await agentA2.get('/api/v1/auth/me')).status).toBe(200);
    expect((await agentB.get('/api/v1/auth/me')).status).toBe(200);

    await request(harness.app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'usera@lagospulse.ng' });
    await new Promise((r) => setTimeout(r, 20));
    const resetToken = extractTokenFromEmail(
      harness.mockProvider.sentMessages[harness.mockProvider.sentMessages.length - 1]
    );

    // Weak / >72-byte passwords rejected without consuming token
    const weakReset = await request(harness.app).post('/api/v1/auth/reset-password').send({
      token: resetToken,
      password: 'weak',
    });
    expect(weakReset.status).toBe(400);
    expect(weakReset.body.error.code).toBe('VALIDATION_ERROR');

    const tooLongReset = await request(harness.app).post('/api/v1/auth/reset-password').send({
      token: resetToken,
      password: `${'🔒'.repeat(25)}A1`,
    });
    expect(tooLongReset.status).toBe(400);
    expect(harness.state.passwordResetTokens[0].usedAt).toBeNull();

    // Concurrent reset attempts: only 1 succeeds; also clear current session cookie via agentA1
    const [resetAttempt1, resetAttempt2] = await Promise.all([
      agentA1
        .post('/api/v1/auth/reset-password')
        .set('Origin', 'http://localhost:3000')
        .send({ token: resetToken, password: 'NewPassword99' }),
      request(harness.app)
        .post('/api/v1/auth/reset-password')
        .send({ token: resetToken, password: 'NewPassword88' }),
    ]);

    const sortedStatuses = [resetAttempt1.status, resetAttempt2.status].sort((a, b) => a - b);
    expect(sortedStatuses).toEqual([200, 400]);

    const okReset = resetAttempt1.status === 200 ? resetAttempt1 : resetAttempt2;
    expect(okReset.body).toEqual({
      success: true,
      data: {
        reset: true,
        message: 'Your password has been reset. Please sign in with your new password.',
      },
    });

    // Session cookie cleared in response
    const clearCookies = resetAttempt1.headers['set-cookie'] as unknown as string[] | undefined;
    if (resetAttempt1.status === 200) {
      expect(clearCookies?.[0]).toContain('bf_session=;');
    } else {
      const clearCookies2 = resetAttempt2.headers['set-cookie'] as unknown as string[] | undefined;
      expect(clearCookies2?.[0]).toContain('bf_session=;');
    }

    // Password hash updated & emailVerifiedAt untouched
    expect(userA.passwordHash).not.toBe(originalHashA);
    expect(userA.emailVerifiedAt).toEqual(originalVerifiedAt);

    // Old password rejected, new password succeeds
    const oldLogin = await request(harness.app)
      .post('/api/v1/auth/login')
      .send({ email: 'usera@lagospulse.ng', password: 'OldPassword1' });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(harness.app)
      .post('/api/v1/auth/login')
      .send({ email: 'usera@lagospulse.ng', password: 'NewPassword99' });
    expect(newLogin.status).toBe(200);

    // Both old sessions for User A are revoked, while User B's session remains active
    expect((await agentA1.get('/api/v1/auth/me')).status).toBe(401);
    expect((await agentA2.get('/api/v1/auth/me')).status).toBe(401);
    expect((await agentB.get('/api/v1/auth/me')).status).toBe(200);

    const userASessionsBeforeLogin = harness.state.sessions.filter(
      (s) => s.userId === userA.id && s.revokedAt !== null
    );
    expect(userASessionsBeforeLogin).toHaveLength(2);
    const userBSessions = harness.state.sessions.filter((s) => s.userId === userB.id);
    expect(userBSessions).toHaveLength(1);
    expect(userBSessions[0].revokedAt).toBeNull();
  });

  it('rolls back token consumption and password change atomically when session revocation fails inside transaction', async () => {
    await createVerifiedUser(harness, 'rollback@lagospulse.ng', 'Rollback User', 'InitialPass1');
    const user = harness.state.users[0];
    const originalHash = user.passwordHash;

    const agent = request.agent(harness.app);
    await agent.post('/api/v1/auth/login').send({
      email: 'rollback@lagospulse.ng',
      password: 'InitialPass1',
    });

    await request(harness.app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'rollback@lagospulse.ng' });
    await new Promise((r) => setTimeout(r, 20));
    const resetToken = extractTokenFromEmail(
      harness.mockProvider.sentMessages[harness.mockProvider.sentMessages.length - 1]
    );

    harness.state.failNextSessionUpdateMany = true;
    const failedReset = await request(harness.app)
      .post('/api/v1/auth/reset-password')
      .send({ token: resetToken, password: 'UpdatedPass2' });
    expect(failedReset.status).toBe(500);

    // Everything rolled back: token still unused, password hash unchanged, session still active
    expect(harness.state.passwordResetTokens[0].usedAt).toBeNull();
    expect(harness.state.users[0].passwordHash).toBe(originalHash);
    expect(harness.state.sessions[0].revokedAt).toBeNull();
    expect((await agent.get('/api/v1/auth/me')).status).toBe(200);

    // Token still works once DB recovers
    const recoveredReset = await request(harness.app)
      .post('/api/v1/auth/reset-password')
      .send({ token: resetToken, password: 'UpdatedPass2' });
    expect(recoveredReset.status).toBe(200);
    expect(harness.state.passwordResetTokens[0].usedAt).not.toBeNull();
    expect((await agent.get('/api/v1/auth/me')).status).toBe(401);
  });

  it('enforces dedicated rate limits and same-origin protection on forgot-password, validate, and reset-password endpoints', async () => {
    const csrfHarness = buildTestHarness();
    await createVerifiedUser(csrfHarness, 'ada@lagospulse.ng', 'Adaeze Okafor');

    // Cross-site Origin blocked on all three endpoints
    expect(
      (
        await request(csrfHarness.app)
          .post('/api/v1/auth/forgot-password')
          .set('Origin', 'https://evil.example')
          .send({ email: 'ada@lagospulse.ng' })
      ).status
    ).toBe(403);
    expect(
      (
        await request(csrfHarness.app)
          .post('/api/v1/auth/reset-password/validate')
          .set('Origin', 'https://evil.example')
          .send({ token: 'valid_format_token_123456' })
      ).status
    ).toBe(403);
    expect(
      (
        await request(csrfHarness.app)
          .post('/api/v1/auth/reset-password')
          .set('Origin', 'https://evil.example')
          .send({ token: 'valid_format_token_123456', password: 'NewPassword1' })
      ).status
    ).toBe(403);

    // Cookie-authenticated reset without Origin/Referer/Sec-Fetch-Site is rejected by CSRF middleware
    const authedAgent = request.agent(csrfHarness.app);
    await authedAgent
      .post('/api/v1/auth/login')
      .send({ email: 'ada@lagospulse.ng', password: 'Password123' });
    const missingOriginReset = await authedAgent
      .post('/api/v1/auth/reset-password')
      .send({ token: 'valid_format_token_123456', password: 'NewPassword1' });
    expect(missingOriginReset.status).toBe(403);
    expect(missingOriginReset.body.error.code).toBe('INVALID_ORIGIN');

    const rateHarness = buildTestHarness({
      forgotPasswordLimit: 2,
      resetValidateLimit: 2,
      resetPasswordLimit: 2,
    });

    // Forgot-password rate limit (2 allowed, 3rd -> 429)
    expect(
      (
        await request(rateHarness.app)
          .post('/api/v1/auth/forgot-password')
          .send({ email: 'ada@lagospulse.ng' })
      ).status
    ).toBe(200);
    expect(
      (
        await request(rateHarness.app)
          .post('/api/v1/auth/forgot-password')
          .send({ email: 'other@lagospulse.ng' })
      ).status
    ).toBe(200);
    expect(
      (
        await request(rateHarness.app)
          .post('/api/v1/auth/forgot-password')
          .send({ email: 'third@lagospulse.ng' })
      ).status
    ).toBe(429);

    // Validation rate limit (2 allowed, 3rd -> 429)
    expect(
      (
        await request(rateHarness.app)
          .post('/api/v1/auth/reset-password/validate')
          .send({ token: 'unknown_token_attempt_1' })
      ).status
    ).toBe(400);
    expect(
      (
        await request(rateHarness.app)
          .post('/api/v1/auth/reset-password/validate')
          .send({ token: 'unknown_token_attempt_2' })
      ).status
    ).toBe(400);
    expect(
      (
        await request(rateHarness.app)
          .post('/api/v1/auth/reset-password/validate')
          .send({ token: 'unknown_token_attempt_3' })
      ).status
    ).toBe(429);

    // Reset submission rate limit (2 allowed, 3rd -> 429)
    expect(
      (
        await request(rateHarness.app)
          .post('/api/v1/auth/reset-password')
          .send({ token: 'unknown_token_attempt_1', password: 'NewPassword1' })
      ).status
    ).toBe(400);
    expect(
      (
        await request(rateHarness.app)
          .post('/api/v1/auth/reset-password')
          .send({ token: 'unknown_token_attempt_2', password: 'NewPassword1' })
      ).status
    ).toBe(400);
    expect(
      (
        await request(rateHarness.app)
          .post('/api/v1/auth/reset-password')
          .send({ token: 'unknown_token_attempt_3', password: 'NewPassword1' })
      ).status
    ).toBe(429);
  });

  it('mockAuthDb.session.updateMany strictly scopes session revocation by userId and never revokes another user sessions', async () => {
    const { state, prismaMock } = createMockAuthDatabase();

    await prismaMock.session.create({
      data: {
        userId: 'usr_a',
        businessId: 'biz_a',
        tokenHash: 'hash_a1',
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    await prismaMock.session.create({
      data: {
        userId: 'usr_a',
        businessId: 'biz_a',
        tokenHash: 'hash_a2',
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    await prismaMock.session.create({
      data: {
        userId: 'usr_b',
        businessId: 'biz_b',
        tokenHash: 'hash_b1',
        expiresAt: new Date(Date.now() + 60_000),
      },
    });

    const result = await prismaMock.session.updateMany({
      where: { userId: 'usr_a', revokedAt: null },
      data: { revokedAt: new Date() },
    });

    expect(result.count).toBe(2);
    expect(state.sessions.filter((s) => s.userId === 'usr_a').every((s) => s.revokedAt !== null)).toBe(
      true
    );
    expect(state.sessions.find((s) => s.userId === 'usr_b')?.revokedAt).toBeNull();
  });
});

describe('Enhancement B Stage B4.5: Backend Timing, Sanitized Diagnostics & Direct Token Rejection Hardening', () => {
  let harness: ReturnType<typeof buildTestHarness>;

  async function createVerifiedUser(
    targetHarness: ReturnType<typeof buildTestHarness>,
    email: string,
    name: string,
    password = 'Password123'
  ) {
    await request(targetHarness.app).post('/api/v1/auth/register').send({
      name,
      email,
      password,
    });
    await new Promise((r) => setTimeout(r, 20));
    const verifyMsg = targetHarness.mockProvider.sentMessages.find(
      (m) => m.to === email.trim().toLowerCase() && m.subject.includes('Verify')
    );
    if (!verifyMsg) throw new Error('Expected verification email');
    const verifyToken = extractTokenFromEmail(verifyMsg);
    await request(targetHarness.app).get('/api/v1/auth/verify-email').query({ token: verifyToken });
    await new Promise((r) => setTimeout(r, 20));
  }

  beforeEach(() => {
    harness = buildTestHarness();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    process.env.NODE_ENV = 'test';
    process.env.APP_URL = 'http://localhost:3000';
    process.env.COOKIE_SECURE = 'false';
  });

  it('returns forgot-password HTTP 200 promptly without blocking on slow email provider I/O', async () => {
    await createVerifiedUser(harness, 'slow-reset@lagospulse.ng', 'Slow Reset');
    const sentBefore = harness.mockProvider.sentMessages.length;

    harness.mockProvider.sendDelayMs = 1500;
    const startedAt = Date.now();
    const res = await request(harness.app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'slow-reset@lagospulse.ng' });
    const elapsedMs = Date.now() - startedAt;

    expect(res.status).toBe(200);
    expect(elapsedMs).toBeLessThan(700);
    expect(harness.state.passwordResetTokens).toHaveLength(1);
    expect(harness.mockProvider.sentMessages).toHaveLength(sentBefore);

    await new Promise((r) => setTimeout(r, 1550));
    expect(harness.mockProvider.sentMessages).toHaveLength(sentBefore + 1);
  });

  it('logs only sanitized provider error codes in non-test environments without exposing emails, tokens, URLs, or secrets', async () => {
    await createVerifiedUser(harness, 'warn-test@lagospulse.ng', 'Warn User');
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    process.env.NODE_ENV = 'development';
    harness.mockProvider.nextResult = { delivered: false, errorCode: 'HTTP_403' };

    const res1 = await request(harness.app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'warn-test@lagospulse.ng' });
    expect(res1.status).toBe(200);
    await new Promise((r) => setTimeout(r, 30));

    expect(warnSpy).toHaveBeenCalledTimes(1);
    const firstLog = String(warnSpy.mock.calls[0]?.[0] ?? '');
    expect(firstLog).toBe('[Email Warning] Password reset email delivery failed (HTTP_403).');
    expect(firstLog).not.toContain('warn-test@lagospulse.ng');
    expect(firstLog).not.toContain('token=');
    expect(firstLog).not.toContain(TEST_SECRET);

    // Provider exception also logs sanitized code without leaking details
    harness.state.passwordResetTokens[0].createdAt = new Date(Date.now() - 120 * 1000);
    harness.mockProvider.nextResult = new Error('Simulated provider crash with secret');

    const res2 = await request(harness.app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'warn-test@lagospulse.ng' });
    expect(res2.status).toBe(200);
    await new Promise((r) => setTimeout(r, 30));

    expect(warnSpy).toHaveBeenCalledTimes(2);
    const secondLog = String(warnSpy.mock.calls[1]?.[0] ?? '');
    expect(secondLog).toBe(
      '[Email Warning] Password reset email delivery failed (PROVIDER_EXCEPTION).'
    );
  });

  it('strictly rejects unexpected properties on forgot-password and reset-password and never leaks sensitive fields in success payloads', async () => {
    await createVerifiedUser(harness, 'strict-reset@lagospulse.ng', 'Strict Reset');

    const extraForgot = await request(harness.app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'strict-reset@lagospulse.ng', userId: 'forged_id' });
    expect(extraForgot.status).toBe(400);
    expect(extraForgot.body.error.code).toBe('VALIDATION_ERROR');

    const okForgot = await request(harness.app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'strict-reset@lagospulse.ng' });
    expect(okForgot.status).toBe(200);
    expect(JSON.stringify(okForgot.body)).not.toMatch(/token|tokenHash|passwordHash/i);

    await new Promise((r) => setTimeout(r, 20));
    const rawToken = extractTokenFromEmail(
      harness.mockProvider.sentMessages[harness.mockProvider.sentMessages.length - 1]
    );

    const extraReset = await request(harness.app)
      .post('/api/v1/auth/reset-password')
      .send({
        token: rawToken,
        password: 'NewPassword123',
        emailVerifiedAt: '2026-01-01T00:00:00.000Z',
      });
    expect(extraReset.status).toBe(400);
    expect(extraReset.body.error.code).toBe('VALIDATION_ERROR');

    const okReset = await request(harness.app)
      .post('/api/v1/auth/reset-password')
      .send({ token: rawToken, password: 'NewPassword123' });
    expect(okReset.status).toBe(200);
    expect(okReset.body).toEqual({
      success: true,
      data: {
        reset: true,
        message: 'Your password has been reset. Please sign in with your new password.',
      },
    });
    expect(JSON.stringify(okReset.body)).not.toMatch(/tokenHash|passwordHash/i);
  });

  it('rejects expired, replaced-revoked, used, and unverified-user tokens directly on reset-password and revokes sibling unconsumed tokens on consume', async () => {
    await createVerifiedUser(harness, 'direct-reject@lagospulse.ng', 'Direct Reject');
    const user = harness.state.users.find((u) => u.email === 'direct-reject@lagospulse.ng')!;

    // Issue token 1, then replace with token 2
    await request(harness.app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'direct-reject@lagospulse.ng' });
    await new Promise((r) => setTimeout(r, 20));
    const token1 = extractTokenFromEmail(
      harness.mockProvider.sentMessages[harness.mockProvider.sentMessages.length - 1]
    );

    harness.state.passwordResetTokens[0].createdAt = new Date(Date.now() - 120 * 1000);
    await request(harness.app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'direct-reject@lagospulse.ng' });
    await new Promise((r) => setTimeout(r, 20));
    const token2 = extractTokenFromEmail(
      harness.mockProvider.sentMessages[harness.mockProvider.sentMessages.length - 1]
    );

    // 1. Revoked-by-replacement token rejected directly on POST /reset-password
    const revokedReset = await request(harness.app)
      .post('/api/v1/auth/reset-password')
      .send({ token: token1, password: 'UpdatedPass1' });
    expect(revokedReset.status).toBe(400);
    expect(revokedReset.body.error.code).toBe('INVALID_OR_EXPIRED_PASSWORD_RESET_TOKEN');

    // 2. Expired token rejected directly on POST /reset-password
    const token2Record = harness.state.passwordResetTokens[1];
    token2Record.expiresAt = new Date(Date.now() - 1000);
    const expiredReset = await request(harness.app)
      .post('/api/v1/auth/reset-password')
      .send({ token: token2, password: 'UpdatedPass1' });
    expect(expiredReset.status).toBe(400);
    expect(expiredReset.body.error.code).toBe('INVALID_OR_EXPIRED_PASSWORD_RESET_TOKEN');

    // 3. Unverified user token rejected directly on POST /reset-password
    token2Record.expiresAt = new Date(Date.now() + 60 * 60 * 1000);
    const savedVerifiedAt = user.emailVerifiedAt;
    user.emailVerifiedAt = null;
    const unverifiedReset = await request(harness.app)
      .post('/api/v1/auth/reset-password')
      .send({ token: token2, password: 'UpdatedPass1' });
    expect(unverifiedReset.status).toBe(400);
    expect(unverifiedReset.body.error.code).toBe('INVALID_OR_EXPIRED_PASSWORD_RESET_TOKEN');
    user.emailVerifiedAt = savedVerifiedAt;

    // 4. Add a simulated sibling unconsumed token; consuming token2 revokes the sibling
    harness.state.passwordResetTokens.push({
      id: 'prt_sibling_unconsumed',
      userId: user.id,
      tokenHash: hashPasswordResetToken('sibling_unconsumed_token_123456', TEST_SECRET),
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      usedAt: null,
      revokedAt: null,
      createdAt: new Date(),
    });

    const validReset = await request(harness.app)
      .post('/api/v1/auth/reset-password')
      .send({ token: token2, password: 'UpdatedPass1' });
    expect(validReset.status).toBe(200);

    const siblingRecord = harness.state.passwordResetTokens.find(
      (t) => t.id === 'prt_sibling_unconsumed'
    )!;
    expect(siblingRecord.revokedAt).not.toBeNull();
    expect(siblingRecord.usedAt).toBeNull();

    // 5. Already-used token rejected directly on POST /reset-password
    const reusedReset = await request(harness.app)
      .post('/api/v1/auth/reset-password')
      .send({ token: token2, password: 'UpdatedPass2' });
    expect(reusedReset.status).toBe(400);
    expect(reusedReset.body.error.code).toBe('INVALID_OR_EXPIRED_PASSWORD_RESET_TOKEN');
  });
});

