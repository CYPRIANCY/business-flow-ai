import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createAuthMiddleware } from '../src/middleware/auth.js';
import { createActivityRouter } from '../src/modules/activity/activity.routes.js';
import { ActivityService, recordActivity } from '../src/modules/activity/activity.service.js';
import { createAuthRouter } from '../src/modules/auth/auth.routes.js';
import { AuthService } from '../src/modules/auth/auth.service.js';
import { EmailService } from '../src/modules/email/email.service.js';
import type { EmailMessage, EmailProvider, EmailSendResult } from '../src/modules/email/email.types.js';
import { createMockAuthDatabase } from './helpers/mockAuthDb.js';

const TEST_SECRET = 'activity-module-test-secret-32-chars-minimum';

class CapturingEmailProvider implements EmailProvider {
  public readonly name = 'capturing';
  public messages: EmailMessage[] = [];
  public isConfigured() {
    return true;
  }
  public async send(message: EmailMessage): Promise<EmailSendResult> {
    this.messages.push(message);
    return { delivered: true, messageId: `msg_${this.messages.length}` };
  }
}

function buildActivityHarness() {
  process.env.SESSION_SECRET = TEST_SECRET;
  process.env.COOKIE_SECURE = 'false';
  process.env.APP_URL = 'http://localhost:3000';

  const { state, prismaMock } = createMockAuthDatabase();
  const provider = new CapturingEmailProvider();
  const authService = new AuthService(
    prismaMock,
    new EmailService(provider),
    () => TEST_SECRET,
    () => 'http://localhost:3000'
  );
  const activityService = new ActivityService(prismaMock);
  const { requireAuth, requireWorkspace } = createAuthMiddleware(
    prismaMock,
    () => TEST_SECRET
  );

  const authRouter = createAuthRouter({
    authService,
    requireAuthMiddleware: requireAuth,
    requireWorkspaceMiddleware: requireWorkspace,
  });

  const activityRouter = createActivityRouter({
    activityService,
    requireAuthMiddleware: requireAuth,
    requireWorkspaceMiddleware: requireWorkspace,
  });

  const app = createApp({
    authRouter,
    activityRouter,
    cookieSecret: TEST_SECRET,
  });

  return { app, state, prismaMock, provider, activityService };
}

async function registerVerifyAndLogin(
  harness: ReturnType<typeof buildActivityHarness>,
  input: { name: string; email: string; businessName: string }
) {
  await request(harness.app).post('/api/v1/auth/register').send({
    name: input.name,
    email: input.email,
    password: 'Password123',
    businessName: input.businessName,
  });

  const verificationEmail = harness.provider.messages.find((m) => m.to === input.email)!;
  const token = decodeURIComponent(verificationEmail.text.match(/token=([^\s]+)/)![1]);
  await request(harness.app).get('/api/v1/auth/verify-email').query({ token });

  const agent = request.agent(harness.app);
  const loginRes = await agent.post('/api/v1/auth/login').send({
    email: input.email,
    password: 'Password123',
  });

  return {
    agent,
    user: loginRes.body.data.user as { id: string; name: string; email: string },
    workspace: loginRes.body.data.workspace as { id: string; name: string },
  };
}

describe('Stage 1B: Activity History Module', () => {
  let harness: ReturnType<typeof buildActivityHarness>;

  beforeEach(() => {
    harness = buildActivityHarness();
  });

  it('rejects unauthenticated and unverified access to GET /api/v1/activity', async () => {
    const unauth = await request(harness.app).get('/api/v1/activity');
    expect(unauth.status).toBe(401);
    expect(unauth.body.error.code).toBe('UNAUTHORIZED');

    // Register without verifying and forge a session cookie for an unverified user
    await request(harness.app).post('/api/v1/auth/register').send({
      name: 'Unverified Owner',
      email: 'unverified@agency.ng',
      password: 'Password123',
      businessName: 'Pending Studio',
    });
    const { hashSessionToken, generateSessionToken, getSessionExpirationDate } = await import(
      '../src/utils/sessionToken.js'
    );
    const rawToken = generateSessionToken();
    harness.state.sessions.push({
      id: 'ses_unverified',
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

    const unverifiedRes = await request(harness.app)
      .get('/api/v1/activity')
      .set('Cookie', [signedCookie]);
    expect(unverifiedRes.status).toBe(403);
    expect(unverifiedRes.body.error.code).toBe('EMAIL_NOT_VERIFIED');
  });

  it('enforces strict cross-workspace isolation and rejects forged businessId/write methods (append-only)', async () => {
    const accountA = await registerVerifyAndLogin(harness, {
      name: 'Owner A',
      email: 'owner-a@agency.ng',
      businessName: 'Agency Alpha',
    });
    const accountB = await registerVerifyAndLogin(harness, {
      name: 'Owner B',
      email: 'owner-b@agency.ng',
      businessName: 'Agency Beta',
    });

    await harness.prismaMock.$transaction(async (tx: any) => {
      await recordActivity(tx, {
        businessId: accountA.workspace.id,
        actorId: accountA.user.id,
        entityType: 'CUSTOMER',
        entityId: 'cust_a1',
        action: 'CUSTOMER_CREATED',
        summary: 'Added customer Alpha Foods',
      });
      await recordActivity(tx, {
        businessId: accountB.workspace.id,
        actorId: accountB.user.id,
        entityType: 'CUSTOMER',
        entityId: 'cust_b1',
        action: 'CUSTOMER_CREATED',
        summary: 'Added customer Beta Motors (secret)',
      });
    });

    // Account A only sees Workspace A's 2 events (WORKSPACE_CREATED + CUSTOMER_CREATED)
    const listA = await accountA.agent
      .get('/api/v1/activity')
      .set('x-business-id', accountB.workspace.id);
    expect(listA.status).toBe(200);
    expect(listA.body.data.items).toHaveLength(2);
    for (const item of listA.body.data.items) {
      expect(item.businessId).toBe(accountA.workspace.id);
      expect(item.summary).not.toContain('Beta');
    }

    // Forged businessId query parameter is rejected strictly with 400 VALIDATION_ERROR
    const forgedQuery = await accountA.agent
      .get('/api/v1/activity')
      .query({ businessId: accountB.workspace.id });
    expect(forgedQuery.status).toBe(400);
    expect(forgedQuery.body.error.code).toBe('VALIDATION_ERROR');

    // Append-only enforcement: POST, PATCH, PUT, DELETE are not exposed
    const postAttempt = await accountA.agent
      .post('/api/v1/activity')
      .set('Origin', 'http://localhost:3000')
      .send({
        businessId: accountB.workspace.id,
        actorId: accountB.user.id,
        entityType: 'CUSTOMER',
        entityId: 'cust_x',
        action: 'TAMPER',
        summary: 'Should not exist',
      });
    expect(postAttempt.status).toBe(404);

    const firstId = listA.body.data.items[0].id;
    const patchAttempt = await accountA.agent
      .patch(`/api/v1/activity/${firstId}`)
      .set('Origin', 'http://localhost:3000')
      .send({ summary: 'Tampered' });
    expect(patchAttempt.status).toBe(404);

    const putAttempt = await accountA.agent
      .put(`/api/v1/activity/${firstId}`)
      .set('Origin', 'http://localhost:3000')
      .send({ summary: 'Tampered' });
    expect(putAttempt.status).toBe(404);

    const deleteAttempt = await accountA.agent
      .delete(`/api/v1/activity/${firstId}`)
      .set('Origin', 'http://localhost:3000');
    expect(deleteAttempt.status).toBe(404);
  });

  it('supports pagination, sorting, filtering, actorId derivation, and rejects invalid query params', async () => {
    const accountA = await registerVerifyAndLogin(harness, {
      name: 'Adaeze Okafor',
      email: 'ada@lagospulse.ng',
      businessName: 'Lagos Pulse Media',
    });

    // Backdate WORKSPACE_CREATED so chronological sorting is unambiguous
    harness.state.activities[0].createdAt = new Date('2026-11-18T09:00:00.000Z');

    await harness.prismaMock.$transaction(async (tx: any) => {
      await recordActivity(tx, {
        businessId: accountA.workspace.id,
        actorId: accountA.user.id,
        entityType: 'CUSTOMER',
        entityId: 'cust_1',
        action: 'CUSTOMER_CREATED',
        summary: 'Added customer Verve Foods Nigeria',
        metadata: { source: 'manual' },
      });
      await recordActivity(tx, {
        businessId: accountA.workspace.id,
        actorId: accountA.user.id,
        entityType: 'ENQUIRY',
        entityId: 'enq_1',
        action: 'ENQUIRY_CREATED',
        summary: 'Logged enquiry Q4 Retainer for Verve Foods',
      });
      await recordActivity(tx, {
        businessId: accountA.workspace.id,
        actorId: accountA.user.id,
        entityType: 'TASK',
        entityId: 'task_1',
        action: 'TASK_COMPLETED',
        summary: 'Completed proposal review task',
      });
    });

    // Assign deterministic timestamps for sorting/date-range checks
    harness.state.activities[1].createdAt = new Date('2026-11-19T10:00:00.000Z');
    harness.state.activities[2].createdAt = new Date('2026-11-19T12:00:00.000Z');
    harness.state.activities[3].createdAt = new Date('2026-11-20T08:00:00.000Z');

    // Default pagination (page=1, pageSize=20) and descending order
    const defaultList = await accountA.agent.get('/api/v1/activity');
    expect(defaultList.status).toBe(200);
    expect(defaultList.body.data.meta).toEqual({
      page: 1,
      pageSize: 20,
      total: 4,
      totalPages: 1,
      hasNextPage: false,
      hasPreviousPage: false,
    });
    expect(defaultList.body.data.items.map((i: any) => i.action)).toEqual([
      'TASK_COMPLETED',
      'ENQUIRY_CREATED',
      'CUSTOMER_CREATED',
      'WORKSPACE_CREATED',
    ]);
    expect(defaultList.body.data.items[0].actorId).toBe(accountA.user.id);
    expect(defaultList.body.data.items[0].actor).toEqual({
      id: accountA.user.id,
      name: 'Adaeze Okafor',
      email: 'ada@lagospulse.ng',
    });

    // Pagination + ascending sort
    const page1Asc = await accountA.agent
      .get('/api/v1/activity')
      .query({ page: 1, pageSize: 2, sortOrder: 'asc' });
    expect(page1Asc.status).toBe(200);
    expect(page1Asc.body.data.items.map((i: any) => i.action)).toEqual([
      'WORKSPACE_CREATED',
      'CUSTOMER_CREATED',
    ]);
    expect(page1Asc.body.data.meta).toEqual({
      page: 1,
      pageSize: 2,
      total: 4,
      totalPages: 2,
      hasNextPage: true,
      hasPreviousPage: false,
    });

    const page2Asc = await accountA.agent
      .get('/api/v1/activity')
      .query({ page: 2, pageSize: 2, sortOrder: 'asc' });
    expect(page2Asc.status).toBe(200);
    expect(page2Asc.body.data.items.map((i: any) => i.action)).toEqual([
      'ENQUIRY_CREATED',
      'TASK_COMPLETED',
    ]);

    // Filter by entityType & entityId
    const byEntity = await accountA.agent
      .get('/api/v1/activity')
      .query({ entityType: 'ENQUIRY', entityId: 'enq_1' });
    expect(byEntity.status).toBe(200);
    expect(byEntity.body.data.items).toHaveLength(1);
    expect(byEntity.body.data.items[0].entityId).toBe('enq_1');

    // Filter by case-insensitive action & search
    const byActionAndSearch = await accountA.agent
      .get('/api/v1/activity')
      .query({ action: 'customer_created', search: 'verve foods' });
    expect(byActionAndSearch.status).toBe(200);
    expect(byActionAndSearch.body.data.items).toHaveLength(1);
    expect(byActionAndSearch.body.data.items[0].entityId).toBe('cust_1');

    // Filter by actorId and date range
    const byDateRange = await accountA.agent.get('/api/v1/activity').query({
      actorId: accountA.user.id,
      from: '2026-11-19T00:00:00.000Z',
      to: '2026-11-19T23:59:59.999Z',
    });
    expect(byDateRange.status).toBe(200);
    expect(byDateRange.body.data.items).toHaveLength(2);

    // Invalid date range (from > to) and invalid pageSize
    const badRange = await accountA.agent.get('/api/v1/activity').query({
      from: '2026-11-20T00:00:00.000Z',
      to: '2026-11-19T00:00:00.000Z',
    });
    expect(badRange.status).toBe(400);
    expect(badRange.body.error.code).toBe('VALIDATION_ERROR');

    const badPageSize = await accountA.agent.get('/api/v1/activity').query({ pageSize: 101 });
    expect(badPageSize.status).toBe(400);
  });

  it('rolls back the entire business transaction if recording activity fails and truncates oversized summaries cleanly', async () => {
    const account = await registerVerifyAndLogin(harness, {
      name: 'Adaeze Okafor',
      email: 'rollback@agency.ng',
      businessName: 'Rollback Studio',
    });

    const initialActivityCount = harness.state.activities.length;
    expect(harness.state.customers).toHaveLength(0);

    // Simulate failure inside activityEvent.create during a customer creation transaction
    harness.state.failNextActivityCreate = true;

    await expect(
      harness.prismaMock.$transaction(async (tx: any) => {
        const customer = await tx.customer.create({
          data: {
            businessId: account.workspace.id,
            name: 'Should Roll Back Customer',
          },
        });
        await recordActivity(tx, {
          businessId: account.workspace.id,
          actorId: account.user.id,
          entityType: 'CUSTOMER',
          entityId: customer.id,
          action: 'CUSTOMER_CREATED',
          summary: 'Added customer Should Roll Back Customer',
        });
      })
    ).rejects.toThrow('Simulated activity write failure');

    // Both customer creation AND activity creation rolled back cleanly
    expect(harness.state.customers).toHaveLength(0);
    expect(harness.state.activities).toHaveLength(initialActivityCount);

    // Summaries longer than 280 chars are cleanly truncated with ellipsis
    const longSummary = 'A'.repeat(320);
    const created = await harness.prismaMock.$transaction(async (tx: any) =>
      recordActivity(tx, {
        businessId: account.workspace.id,
        actorId: account.user.id,
        entityType: 'CUSTOMER',
        entityId: 'cust_long',
        action: 'CUSTOMER_UPDATED',
        summary: longSummary,
      })
    );
    expect(created.summary.length).toBe(280);
    expect(created.summary.endsWith('...')).toBe(true);
  });
});
