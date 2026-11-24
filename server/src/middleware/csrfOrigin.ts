import type { NextFunction, Request, Response } from 'express';
import { getAuthCookieConfig } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export interface SameOriginOptions {
  allowMissingOriginForCookieAuth?: boolean;
}

function getAllowedOrigins(req: Request): Set<string> {
  const allowed = new Set<string>();
  const appUrl = process.env.APP_URL?.trim();
  if (appUrl) {
    try {
      allowed.add(new URL(appUrl).origin);
    } catch {
      // Ignore malformed APP_URL here; parseEnv handles strict validation
    }
  }

  // Only allow the active request host/protocol automatically in non-production environments
  // (e.g., local dev and Supertest ephemeral ports), and never blindly trust both HTTP and HTTPS.
  if (process.env.NODE_ENV !== 'production') {
    const host = req.get('host');
    if (host) {
      const protocol = req.protocol || 'http';
      allowed.add(`${protocol}://${host}`);
    }
  }

  return allowed;
}

function hasSessionCookie(req: Request): boolean {
  const { cookieName } = getAuthCookieConfig();
  if (
    typeof req.signedCookies?.[cookieName] === 'string' &&
    req.signedCookies[cookieName].length > 0
  ) {
    return true;
  }
  if (typeof req.cookies?.[cookieName] === 'string' && req.cookies[cookieName].length > 0) {
    return true;
  }
  const cookieHeader = req.get('cookie');
  if (!cookieHeader) {
    return false;
  }
  return cookieHeader
    .split(';')
    .some((part) => part.trim().startsWith(`${cookieName}=`));
}

/**
 * Protects state-changing endpoints against Cross-Site Request Forgery (CSRF)
 * by validating Sec-Fetch-Site, Origin, and Referer headers against explicitly
 * trusted application origins, and requiring origin metadata on cookie-authenticated
 * mutating requests.
 */
export function createSameOriginMiddleware(options: SameOriginOptions = {}) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!MUTATING_METHODS.has(req.method.toUpperCase())) {
      return next();
    }

    const secFetchSite = req.get('sec-fetch-site')?.trim().toLowerCase();
    if (secFetchSite === 'cross-site') {
      return next(
        new AppError('Cross-site request blocked by origin policy.', 403, 'INVALID_ORIGIN')
      );
    }

    const allowedOrigins = getAllowedOrigins(req);
    const originHeader = req.get('origin');

    if (originHeader) {
      try {
        const origin = new URL(originHeader).origin;
        if (!allowedOrigins.has(origin)) {
          return next(
            new AppError('Request origin is not permitted.', 403, 'INVALID_ORIGIN')
          );
        }
        return next();
      } catch {
        return next(new AppError('Invalid request origin header.', 403, 'INVALID_ORIGIN'));
      }
    }

    const refererHeader = req.get('referer');
    if (refererHeader) {
      try {
        const refererOrigin = new URL(refererHeader).origin;
        if (!allowedOrigins.has(refererOrigin)) {
          return next(
            new AppError('Request referer origin is not permitted.', 403, 'INVALID_ORIGIN')
          );
        }
        return next();
      } catch {
        return next(new AppError('Invalid request referer header.', 403, 'INVALID_ORIGIN'));
      }
    }

    // Both Origin and Referer are missing:
    // - If a session cookie is attached, require explicit browser same-origin Fetch Metadata
    //   (unless explicitly enabled for isolated unit tests) so cookie-authenticated requests
    //   cannot bypass origin verification.
    // - Unauthenticated mutating endpoints (e.g., login/register from CLI/mobile API clients)
    //   do not carry an ambient session cookie and remain accessible when headers are absent.
    if (hasSessionCookie(req)) {
      if (secFetchSite === 'same-origin') {
        return next();
      }
      if (
        options.allowMissingOriginForCookieAuth &&
        process.env.NODE_ENV === 'test'
      ) {
        return next();
      }
      return next(
        new AppError(
          'Origin or Referer header is required for cookie-authenticated requests.',
          403,
          'INVALID_ORIGIN'
        )
      );
    }

    return next();
  };
}

export const requireSameOrigin = createSameOriginMiddleware();
