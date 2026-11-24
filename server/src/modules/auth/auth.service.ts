import { Prisma, type BusinessRole, type CurrencyCode, type PrismaClient, type WelcomeEmailStatus } from '@prisma/client';
import { DEFAULT_CURRENCY, DEFAULT_TIMEZONE } from '../../config/constants.js';
import { getSessionSecret } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../utils/AppError.js';
import { normalizeEmail } from '../../utils/normalization.js';
import { hashPassword, validatePasswordStrength, verifyDummyPassword, verifyPassword } from '../../utils/password.js';
import {
  createPasswordResetTokenBundle,
  getPasswordResetCooldownCutoffDate,
  hashPasswordResetToken,
} from '../../utils/passwordResetToken.js';
import {
  generateSessionToken,
  getSessionExpirationDate,
  hashSessionToken,
} from '../../utils/sessionToken.js';
import {
  generateVerificationToken,
  getVerificationExpirationDate,
  hashVerificationToken,
  RESEND_VERIFICATION_COOLDOWN_MS,
} from '../../utils/verificationToken.js';
import { defaultEmailService, type EmailService } from '../email/email.service.js';
import type { LoginInput, RegisterInput } from './auth.validation.js';

export interface SafeUserDto {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  emailVerifiedAt: Date | null;
  welcomeEmailStatus: WelcomeEmailStatus;
  createdAt: Date;
}

export interface SafeWorkspaceDto {
  id: string;
  name: string;
  defaultCurrency: CurrencyCode;
  timezone: string;
  role: BusinessRole;
  createdAt: Date;
}

export interface RequestSessionMeta {
  previousRawSessionToken?: string;
  userAgent?: string;
  ipAddress?: string;
}

const GENERIC_REGISTER_MESSAGE =
  'Your registration request has been received. If this email address is eligible for a new account, you will receive instructions to verify it. If you already have an account, please sign in or request a new verification email.';

const GENERIC_RESEND_MESSAGE =
  'If an unverified account exists for that email address, a verification link has been sent.';

const GENERIC_FORGOT_PASSWORD_MESSAGE =
  'If an account exists for that email address, password reset instructions have been sent.';

const INVALID_OR_EXPIRED_RESET_MESSAGE =
  'Password reset link is invalid, expired, or has already been used.';

const STALE_SENDING_LOCK_MS = 5 * 60 * 1000;

export class AuthService {
  constructor(
    private readonly db: PrismaClient = prisma,
    private readonly emailService: EmailService = defaultEmailService,
    private readonly resolveSecret: () => string = () => getSessionSecret(),
    private readonly resolveAppUrl: () => string = () => process.env.APP_URL?.trim() || 'http://localhost:3000'
  ) {}

  private formatUser(user: {
    id: string;
    name: string;
    email: string;
    emailVerifiedAt: Date | null;
    welcomeEmailStatus: WelcomeEmailStatus;
    createdAt: Date;
  }): SafeUserDto {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerified: Boolean(user.emailVerifiedAt),
      emailVerifiedAt: user.emailVerifiedAt,
      welcomeEmailStatus: user.welcomeEmailStatus,
      createdAt: user.createdAt,
    };
  }

  private buildVerificationUrl(rawToken: string): string {
    const baseUrl = this.resolveAppUrl().replace(/\/+$/, '');
    return `${baseUrl}/verify-email?token=${encodeURIComponent(rawToken)}`;
  }

  private buildPasswordResetUrl(rawToken: string): string {
    const baseUrl = this.resolveAppUrl().replace(/\/+$/, '');
    return `${baseUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;
  }

  public async register(input: RegisterInput) {
    const email = normalizeEmail(input.email);
    const fullName = input.name.trim();
    const businessName = input.businessName?.trim() || `${fullName}'s Agency`;

    const existing = await this.db.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (existing) {
      // Equalize timing without creating users, businesses, tokens, or sending emails
      await verifyDummyPassword(input.password);
      return {
        message: GENERIC_REGISTER_MESSAGE,
        requiresEmailVerification: true,
      };
    }

    const passwordHash = await hashPassword(input.password);
    const secret = this.resolveSecret();
    const rawVerificationToken = generateVerificationToken();
    const verificationTokenHash = hashVerificationToken(rawVerificationToken, secret);
    const verificationExpiresAt = getVerificationExpirationDate();

    let created: {
      user: {
        id: string;
        name: string;
        email: string;
      };
      business: {
        id: string;
        name: string;
      };
    };

    try {
      created = await this.db.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: {
            name: fullName,
            email,
            passwordHash,
            emailVerifiedAt: null,
            welcomeEmailStatus: 'NOT_SENT',
          },
          select: {
            id: true,
            name: true,
            email: true,
          },
        });

        const business = await tx.business.create({
          data: {
            name: businessName,
            defaultCurrency: DEFAULT_CURRENCY,
            timezone: DEFAULT_TIMEZONE,
          },
          select: {
            id: true,
            name: true,
          },
        });

        await tx.businessMember.create({
          data: {
            businessId: business.id,
            userId: user.id,
            role: 'OWNER',
          },
          select: {
            role: true,
          },
        });

        await tx.activityEvent.create({
          data: {
            businessId: business.id,
            actorId: user.id,
            entityType: 'BUSINESS',
            entityId: business.id,
            action: 'WORKSPACE_CREATED',
            summary: `Created workspace ${business.name}`,
          },
        });

        await tx.emailVerificationToken.create({
          data: {
            userId: user.id,
            tokenHash: verificationTokenHash,
            expiresAt: verificationExpiresAt,
          },
        });

        return { user, business };
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        return {
          message: GENERIC_REGISTER_MESSAGE,
          requiresEmailVerification: true,
        };
      }
      throw err;
    }

    // Dispatch verification email asynchronously after the DB transaction has committed
    // so external provider latency/timeouts cannot block the HTTP response or leak timing.
    // The committed verification token remains recoverable via /resend-verification on failure.
    void this.emailService
      .sendVerificationEmail({
        to: created.user.email,
        name: created.user.name,
        businessName: created.business.name,
        verificationUrl: this.buildVerificationUrl(rawVerificationToken),
      })
      .catch(() => undefined);

    return {
      message: GENERIC_REGISTER_MESSAGE,
      requiresEmailVerification: true,
    };
  }

  public async verifyEmail(rawToken: string) {
    const secret = this.resolveSecret();
    const tokenHash = hashVerificationToken(rawToken, secret);
    const now = new Date();

    const tokenRecord = await this.db.emailVerificationToken.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        userId: true,
        expiresAt: true,
        usedAt: true,
        revokedAt: true,
      },
    });

    if (
      !tokenRecord ||
      tokenRecord.usedAt !== null ||
      tokenRecord.revokedAt !== null ||
      tokenRecord.expiresAt <= now
    ) {
      throw new AppError(
        'Verification link is invalid, expired, or has already been used.',
        400,
        'INVALID_OR_EXPIRED_VERIFICATION_TOKEN'
      );
    }

    await this.db.$transaction(async (tx) => {
      const consumed = await tx.emailVerificationToken.updateMany({
        where: {
          id: tokenRecord.id,
          usedAt: null,
          revokedAt: null,
          expiresAt: { gt: now },
        },
        data: { usedAt: now },
      });

      if (consumed.count === 0) {
        throw new AppError(
          'Verification link is invalid, expired, or has already been used.',
          400,
          'INVALID_OR_EXPIRED_VERIFICATION_TOKEN'
        );
      }

      await tx.emailVerificationToken.updateMany({
        where: {
          userId: tokenRecord.userId,
          id: { not: tokenRecord.id },
          usedAt: null,
          revokedAt: null,
        },
        data: { revokedAt: now },
      });

      await tx.user.updateMany({
        where: {
          id: tokenRecord.userId,
          emailVerifiedAt: null,
        },
        data: {
          emailVerifiedAt: now,
        },
      });
    });

    const verifiedUser = await this.db.user.findUnique({
      where: { id: tokenRecord.userId },
      select: {
        emailVerifiedAt: true,
      },
    });

    // Trigger welcome email dispatch asynchronously only after verification commits
    // so external email provider latency or failures never delay or roll back verification.
    void this.dispatchWelcomeEmailIfPending(tokenRecord.userId).catch(() => undefined);

    return {
      verified: true,
      emailVerifiedAt: verifiedUser?.emailVerifiedAt ?? now,
    };
  }

  public async dispatchWelcomeEmailIfPending(userId: string): Promise<{
    sentNow: boolean;
    status: WelcomeEmailStatus;
  }> {
    const now = new Date();
    const staleBefore = new Date(now.getTime() - STALE_SENDING_LOCK_MS);

    const claimed = await this.db.user.updateMany({
      where: {
        id: userId,
        emailVerifiedAt: { not: null },
        welcomeEmailSentAt: null,
        OR: [
          { welcomeEmailStatus: { in: ['NOT_SENT', 'FAILED'] } },
          {
            welcomeEmailStatus: 'SENDING',
            welcomeEmailClaimedAt: { lt: staleBefore },
          },
          {
            welcomeEmailStatus: 'SENDING',
            welcomeEmailClaimedAt: null,
          },
        ],
      },
      data: {
        welcomeEmailStatus: 'SENDING',
        welcomeEmailClaimedAt: now,
      },
    });

    if (claimed.count === 0) {
      const current = await this.db.user.findUnique({
        where: { id: userId },
        select: { welcomeEmailStatus: true },
      });
      return {
        sentNow: false,
        status: current?.welcomeEmailStatus ?? 'NOT_SENT',
      };
    }

    const user = await this.db.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        memberships: {
          take: 1,
          orderBy: { createdAt: 'asc' },
          select: {
            business: {
              select: { name: true },
            },
          },
        },
      },
    });

    if (!user) {
      return { sentNow: false, status: 'FAILED' };
    }

    const businessName = user.memberships[0]?.business.name ?? `${user.name}'s Agency`;

    try {
      const result = await this.emailService.sendWelcomeEmail({
        to: user.email,
        name: user.name,
        businessName,
      });

      if (result.delivered && result.messageId) {
        await this.db.user.update({
          where: { id: user.id },
          data: {
            welcomeEmailStatus: 'SENT',
            welcomeEmailSentAt: new Date(),
            welcomeEmailMessageId: result.messageId.slice(0, 128),
            welcomeEmailLastError: null,
          },
        });
        return { sentNow: true, status: 'SENT' };
      }

      await this.db.user.update({
        where: { id: user.id },
        data: {
          welcomeEmailStatus: 'FAILED',
          welcomeEmailLastError: (result.errorCode ?? 'DELIVERY_FAILED').slice(0, 160),
        },
      });
      return { sentNow: false, status: 'FAILED' };
    } catch {
      await this.db.user.update({
        where: { id: user.id },
        data: {
          welcomeEmailStatus: 'FAILED',
          welcomeEmailLastError: 'PROVIDER_EXCEPTION',
        },
      });
      return { sentNow: false, status: 'FAILED' };
    }
  }

  public async retryFailedWelcomeEmail(userId: string) {
    return this.dispatchWelcomeEmailIfPending(userId);
  }

  public async resendVerification(rawEmail: string) {
    const email = normalizeEmail(rawEmail);
    const user = await this.db.user.findUnique({
      where: { email },
      select: {
        id: true,
        name: true,
        email: true,
        emailVerifiedAt: true,
        memberships: {
          take: 1,
          orderBy: { createdAt: 'asc' },
          select: {
            business: {
              select: { name: true },
            },
          },
        },
      },
    });

    if (!user || user.emailVerifiedAt !== null) {
      return {
        message: GENERIC_RESEND_MESSAGE,
        emailDispatched: false,
      };
    }

    const now = new Date();
    const cooldownCutoff = new Date(now.getTime() - RESEND_VERIFICATION_COOLDOWN_MS);
    const secret = this.resolveSecret();
    const rawVerificationToken = generateVerificationToken();
    const tokenHash = hashVerificationToken(rawVerificationToken, secret);
    const expiresAt = getVerificationExpirationDate(now);

    const { issued } = await this.db.$transaction(async (tx) => {
      // Lock the user row inside the transaction so simultaneous resend requests
      // serialize before evaluating the 60-second cooldown and issuing a replacement token.
      if (typeof (tx as { $queryRaw?: unknown }).$queryRaw === 'function') {
        await tx.$queryRaw`SELECT "id" FROM "users" WHERE "id" = ${user.id} FOR UPDATE`;
      }

      const recentToken = await tx.emailVerificationToken.findFirst({
        where: {
          userId: user.id,
          usedAt: null,
          revokedAt: null,
          createdAt: { gt: cooldownCutoff },
        },
        select: { id: true },
      });

      if (recentToken) {
        return { issued: false };
      }

      await tx.emailVerificationToken.updateMany({
        where: {
          userId: user.id,
          usedAt: null,
          revokedAt: null,
        },
        data: { revokedAt: now },
      });

      await tx.emailVerificationToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      });

      return { issued: true };
    });

    if (!issued) {
      return {
        message: GENERIC_RESEND_MESSAGE,
        emailDispatched: false,
      };
    }

    const businessName = user.memberships[0]?.business.name ?? `${user.name}'s Agency`;

    let emailDispatched = false;
    try {
      const sendResult = await this.emailService.sendVerificationEmail({
        to: user.email,
        name: user.name,
        businessName,
        verificationUrl: this.buildVerificationUrl(rawVerificationToken),
      });
      emailDispatched = sendResult.delivered;
    } catch {
      emailDispatched = false;
    }

    return {
      message: GENERIC_RESEND_MESSAGE,
      emailDispatched,
    };
  }

  public async login(input: LoginInput, meta: RequestSessionMeta = {}) {
    const email = normalizeEmail(input.email);
    const user = await this.db.user.findUnique({
      where: { email },
      select: {
        id: true,
        name: true,
        email: true,
        passwordHash: true,
        emailVerifiedAt: true,
        welcomeEmailStatus: true,
        welcomeEmailClaimedAt: true,
        welcomeEmailSentAt: true,
        createdAt: true,
        memberships: {
          take: 1,
          orderBy: { createdAt: 'asc' },
          select: {
            role: true,
            businessId: true,
            business: {
              select: {
                id: true,
                name: true,
                defaultCurrency: true,
                timezone: true,
                createdAt: true,
              },
            },
          },
        },
      },
    });

    if (!user) {
      await verifyDummyPassword(input.password);
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }

    const passwordValid = await verifyPassword(input.password, user.passwordHash);
    if (!passwordValid) {
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }

    if (!user.emailVerifiedAt) {
      throw new AppError(
        'Please verify your email address before signing in.',
        403,
        'EMAIL_NOT_VERIFIED'
      );
    }

    const membership = user.memberships[0];
    if (!membership) {
      throw new AppError('Workspace membership not found.', 403, 'WORKSPACE_ACCESS_DENIED');
    }

    const secret = this.resolveSecret();
    const rawSessionToken = generateSessionToken();
    const tokenHash = hashSessionToken(rawSessionToken, secret);
    const now = new Date();
    const expiresAt = getSessionExpirationDate(now);

    await this.db.$transaction(async (tx) => {
      if (meta.previousRawSessionToken) {
        const prevHash = hashSessionToken(meta.previousRawSessionToken, secret);
        await tx.session.updateMany({
          where: { tokenHash: prevHash, revokedAt: null },
          data: { revokedAt: now },
        });
      }

      await tx.session.create({
        data: {
          userId: user.id,
          businessId: membership.business.id,
          tokenHash,
          expiresAt,
          lastSeenAt: now,
          userAgent: meta.userAgent?.slice(0, 255) ?? null,
          ipAddress: meta.ipAddress?.slice(0, 64) ?? null,
        },
      });
    });

    const isStaleSending =
      user.welcomeEmailStatus === 'SENDING' &&
      (user.welcomeEmailClaimedAt === null ||
        now.getTime() - user.welcomeEmailClaimedAt.getTime() > STALE_SENDING_LOCK_MS);

    if (
      user.welcomeEmailSentAt === null &&
      (user.welcomeEmailStatus === 'FAILED' ||
        user.welcomeEmailStatus === 'NOT_SENT' ||
        isStaleSending)
    ) {
      void this.dispatchWelcomeEmailIfPending(user.id).catch(() => undefined);
    }

    return {
      rawSessionToken,
      expiresAt,
      user: this.formatUser(user),
      workspace: {
        id: membership.business.id,
        name: membership.business.name,
        defaultCurrency: membership.business.defaultCurrency,
        timezone: membership.business.timezone,
        role: membership.role,
        createdAt: membership.business.createdAt,
      },
    };
  }

  public async logout(sessionId: string): Promise<void> {
    await this.db.session.updateMany({
      where: {
        id: sessionId,
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
      },
    });
  }

  public async requestPasswordReset(rawEmail: string): Promise<{ message: string }> {
    const email = normalizeEmail(rawEmail);
    const now = new Date();
    const secret = this.resolveSecret();
    const { rawToken, tokenHash, expiresAt } = createPasswordResetTokenBundle(secret, now);

    const user = await this.db.user.findUnique({
      where: { email },
      select: {
        id: true,
        name: true,
        email: true,
        emailVerifiedAt: true,
      },
    });

    if (!user || user.emailVerifiedAt === null) {
      return {
        message: GENERIC_FORGOT_PASSWORD_MESSAGE,
      };
    }

    const cooldownCutoff = getPasswordResetCooldownCutoffDate(now);

    const { issued } = await this.db.$transaction(async (tx) => {
      if (typeof (tx as { $queryRaw?: unknown }).$queryRaw === 'function') {
        await tx.$queryRaw`SELECT "id" FROM "users" WHERE "id" = ${user.id} FOR UPDATE`;
      }

      const recentToken = await tx.passwordResetToken.findFirst({
        where: {
          userId: user.id,
          usedAt: null,
          revokedAt: null,
          createdAt: { gt: cooldownCutoff },
        },
        select: { id: true },
      });

      if (recentToken) {
        return { issued: false };
      }

      await tx.passwordResetToken.updateMany({
        where: {
          userId: user.id,
          usedAt: null,
          revokedAt: null,
        },
        data: { revokedAt: now },
      });

      await tx.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      });

      return { issued: true };
    });

    if (issued) {
      // Dispatch asynchronously after commit so provider latency or failures never leak timing or block the response.
      void this.emailService
        .sendPasswordResetEmail({
          to: user.email,
          name: user.name,
          resetUrl: this.buildPasswordResetUrl(rawToken),
        })
        .then((result) => {
          if (!result.delivered && process.env.NODE_ENV !== 'test') {
            const safeErrorCode = (result.errorCode ?? 'DELIVERY_FAILED')
              .replace(/[^A-Za-z0-9_:-]/g, '_')
              .slice(0, 64);
            console.warn(
              `[Email Warning] Password reset email delivery failed (${safeErrorCode}).`
            );
          }
        })
        .catch(() => {
          if (process.env.NODE_ENV !== 'test') {
            console.warn(
              '[Email Warning] Password reset email delivery failed (PROVIDER_EXCEPTION).'
            );
          }
        });
    }

    return {
      message: GENERIC_FORGOT_PASSWORD_MESSAGE,
    };
  }

  public async validatePasswordResetToken(rawToken: string): Promise<{ valid: true }> {
    const secret = this.resolveSecret();
    const tokenHash = hashPasswordResetToken(rawToken, secret);
    const now = new Date();

    const tokenRecord = await this.db.passwordResetToken.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        userId: true,
        expiresAt: true,
        usedAt: true,
        revokedAt: true,
      },
    });

    if (
      !tokenRecord ||
      tokenRecord.usedAt !== null ||
      tokenRecord.revokedAt !== null ||
      tokenRecord.expiresAt <= now
    ) {
      throw new AppError(
        INVALID_OR_EXPIRED_RESET_MESSAGE,
        400,
        'INVALID_OR_EXPIRED_PASSWORD_RESET_TOKEN'
      );
    }

    const user = await this.db.user.findUnique({
      where: { id: tokenRecord.userId },
      select: { emailVerifiedAt: true },
    });

    if (!user || user.emailVerifiedAt === null) {
      throw new AppError(
        INVALID_OR_EXPIRED_RESET_MESSAGE,
        400,
        'INVALID_OR_EXPIRED_PASSWORD_RESET_TOKEN'
      );
    }

    return { valid: true };
  }

  public async resetPassword(
    rawToken: string,
    newPassword: string
  ): Promise<{ reset: true; message: string }> {
    const passwordError = validatePasswordStrength(newPassword);
    if (passwordError) {
      throw new AppError(passwordError, 400, 'VALIDATION_ERROR');
    }

    // Hash the new password before starting the DB transaction to avoid holding locks during bcrypt work.
    const newPasswordHash = await hashPassword(newPassword);
    const secret = this.resolveSecret();
    const tokenHash = hashPasswordResetToken(rawToken, secret);
    const now = new Date();

    const tokenRecord = await this.db.passwordResetToken.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        userId: true,
        expiresAt: true,
        usedAt: true,
        revokedAt: true,
      },
    });

    if (
      !tokenRecord ||
      tokenRecord.usedAt !== null ||
      tokenRecord.revokedAt !== null ||
      tokenRecord.expiresAt <= now
    ) {
      throw new AppError(
        INVALID_OR_EXPIRED_RESET_MESSAGE,
        400,
        'INVALID_OR_EXPIRED_PASSWORD_RESET_TOKEN'
      );
    }

    const user = await this.db.user.findUnique({
      where: { id: tokenRecord.userId },
      select: { emailVerifiedAt: true },
    });

    if (!user || user.emailVerifiedAt === null) {
      throw new AppError(
        INVALID_OR_EXPIRED_RESET_MESSAGE,
        400,
        'INVALID_OR_EXPIRED_PASSWORD_RESET_TOKEN'
      );
    }

    await this.db.$transaction(async (tx) => {
      const consumed = await tx.passwordResetToken.updateMany({
        where: {
          id: tokenRecord.id,
          usedAt: null,
          revokedAt: null,
          expiresAt: { gt: now },
        },
        data: { usedAt: now },
      });

      if (consumed.count === 0) {
        throw new AppError(
          INVALID_OR_EXPIRED_RESET_MESSAGE,
          400,
          'INVALID_OR_EXPIRED_PASSWORD_RESET_TOKEN'
        );
      }

      await tx.passwordResetToken.updateMany({
        where: {
          userId: tokenRecord.userId,
          id: { not: tokenRecord.id },
          usedAt: null,
          revokedAt: null,
        },
        data: { revokedAt: now },
      });

      await tx.user.update({
        where: { id: tokenRecord.userId },
        data: {
          passwordHash: newPasswordHash,
        },
      });

      await tx.session.updateMany({
        where: {
          userId: tokenRecord.userId,
          revokedAt: null,
        },
        data: {
          revokedAt: now,
        },
      });
    });

    return {
      reset: true,
      message: 'Your password has been reset. Please sign in with your new password.',
    };
  }
}

export const defaultAuthService = new AuthService();
