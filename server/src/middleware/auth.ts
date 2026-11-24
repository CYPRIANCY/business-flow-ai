import type { BusinessRole, CurrencyCode, WelcomeEmailStatus } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { getAuthCookieConfig, getSessionSecret } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/AppError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { hashSessionToken } from '../utils/sessionToken.js';

export interface AuthenticatedUserSummary {
  id: string;
  name: string;
  email: string;
  emailVerifiedAt: Date;
  welcomeEmailStatus: WelcomeEmailStatus;
  createdAt: Date;
}

export interface AuthenticatedWorkspaceSummary {
  id: string;
  name: string;
  defaultCurrency: CurrencyCode;
  timezone: string;
  role: BusinessRole;
  createdAt: Date;
}

export interface AuthContext {
  sessionId: string;
  userId: string;
  businessId: string;
  role: BusinessRole;
  user: AuthenticatedUserSummary;
  workspace: AuthenticatedWorkspaceSummary;
}

export interface AuthSessionRecord {
  id: string;
  userId: string;
  businessId: string;
  expiresAt: Date;
  revokedAt: Date | null;
  lastSeenAt: Date | null;
  user: {
    id: string;
    name: string;
    email: string;
    emailVerifiedAt: Date | null;
    welcomeEmailStatus: WelcomeEmailStatus;
    createdAt: Date;
  };
}

export interface AuthMiddlewareDb {
  session: {
    findUnique(args: {
      where: { tokenHash: string };
      select: {
        id: true;
        userId: true;
        businessId: true;
        expiresAt: true;
        revokedAt: true;
        lastSeenAt: true;
        user: {
          select: {
            id: true;
            name: true;
            email: true;
            emailVerifiedAt: true;
            welcomeEmailStatus: true;
            createdAt: true;
          };
        };
      };
    }): Promise<AuthSessionRecord | null>;
    updateMany(args: {
      where: { id: string };
      data: { lastSeenAt: Date };
    }): Promise<{ count: number }>;
  };
  businessMember: {
    findUnique(args: {
      where: { businessId_userId: { businessId: string; userId: string } };
      select: {
        role: true;
        business: {
          select: {
            id: true;
            name: true;
            defaultCurrency: true;
            timezone: true;
            createdAt: true;
          };
        };
      };
    }): Promise<{
      role: BusinessRole;
      business: {
        id: string;
        name: string;
        defaultCurrency: CurrencyCode;
        timezone: string;
        createdAt: Date;
      };
    } | null>;
  };
}

declare global {
  namespace Express {
    interface Request {
      authSession?: {
        sessionId: string;
        userId: string;
        businessId: string;
        user: AuthenticatedUserSummary;
      };
      auth?: AuthContext;
    }
  }
}

const LAST_SEEN_UPDATE_INTERVAL_MS = 60 * 60 * 1000;

function clearSessionCookie(res: Response) {
  const cookieConfig = getAuthCookieConfig();
  res.clearCookie(cookieConfig.cookieName, {
    httpOnly: cookieConfig.httpOnly,
    secure: cookieConfig.secure,
    sameSite: cookieConfig.sameSite,
    path: cookieConfig.path,
  });
}

export function createAuthMiddleware(
  db: AuthMiddlewareDb = prisma as unknown as AuthMiddlewareDb,
  resolveSecret: () => string = () => getSessionSecret()
) {
  const requireAuth = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { cookieName } = getAuthCookieConfig();
    const rawToken = req.signedCookies?.[cookieName];

    if (typeof rawToken !== 'string' || rawToken.trim().length === 0) {
      throw new AppError('Authentication is required.', 401, 'UNAUTHORIZED');
    }

    const secret = resolveSecret();
    const tokenHash = hashSessionToken(rawToken, secret);

    const session = await db.session.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        userId: true,
        businessId: true,
        expiresAt: true,
        revokedAt: true,
        lastSeenAt: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            emailVerifiedAt: true,
            welcomeEmailStatus: true,
            createdAt: true,
          },
        },
      },
    });

    const now = new Date();
    if (!session || session.revokedAt !== null || session.expiresAt <= now) {
      clearSessionCookie(res);
      throw new AppError('Session is invalid or has expired.', 401, 'UNAUTHORIZED');
    }

    if (!session.user.emailVerifiedAt) {
      throw new AppError(
        'Please verify your email address before accessing your workspace.',
        403,
        'EMAIL_NOT_VERIFIED'
      );
    }

    req.authSession = {
      sessionId: session.id,
      userId: session.userId,
      businessId: session.businessId,
      user: {
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
        emailVerifiedAt: session.user.emailVerifiedAt,
        welcomeEmailStatus: session.user.welcomeEmailStatus,
        createdAt: session.user.createdAt,
      },
    };

    if (
      !session.lastSeenAt ||
      now.getTime() - session.lastSeenAt.getTime() > LAST_SEEN_UPDATE_INTERVAL_MS
    ) {
      void db.session
        .updateMany({
          where: { id: session.id },
          data: { lastSeenAt: now },
        })
        .catch(() => undefined);
    }

    next();
  });

  const requireWorkspace = asyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
    if (!req.authSession) {
      throw new AppError('Authentication is required.', 401, 'UNAUTHORIZED');
    }

    // Derive workspace membership strictly from the database, never from client-supplied IDs
    const membership = await db.businessMember.findUnique({
      where: {
        businessId_userId: {
          businessId: req.authSession.businessId,
          userId: req.authSession.userId,
        },
      },
      select: {
        role: true,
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
    });

    if (!membership) {
      throw new AppError('Workspace access denied.', 403, 'WORKSPACE_ACCESS_DENIED');
    }

    req.auth = {
      sessionId: req.authSession.sessionId,
      userId: req.authSession.userId,
      businessId: membership.business.id,
      role: membership.role,
      user: req.authSession.user,
      workspace: {
        id: membership.business.id,
        name: membership.business.name,
        defaultCurrency: membership.business.defaultCurrency,
        timezone: membership.business.timezone,
        role: membership.role,
        createdAt: membership.business.createdAt,
      },
    };

    next();
  });

  return { requireAuth, requireWorkspace };
}

const defaultAuthMiddleware = createAuthMiddleware();
export const requireAuth = defaultAuthMiddleware.requireAuth;
export const requireWorkspace = defaultAuthMiddleware.requireWorkspace;
