import { createHmac, randomBytes } from 'node:crypto';
import { getSessionSecret } from '../config/env.js';

export const PASSWORD_RESET_TOKEN_BYTES = 32;
export const PASSWORD_RESET_TOKEN_PURPOSE = 'password-reset' as const;
export const PASSWORD_RESET_TOKEN_TTL_MS = 60 * 60 * 1000;
export const PASSWORD_RESET_COOLDOWN_MS = 60 * 1000;

export interface PasswordResetTokenBundle {
  rawToken: string;
  tokenHash: string;
  expiresAt: Date;
}

export function generatePasswordResetToken(): string {
  return randomBytes(PASSWORD_RESET_TOKEN_BYTES).toString('base64url');
}

export function hashPasswordResetToken(
  rawToken: string,
  secret: string = getSessionSecret()
): string {
  if (!secret || secret.length < 32) {
    throw new Error(
      'SESSION_SECRET must be configured with at least 32 characters before hashing password reset tokens.'
    );
  }

  return createHmac('sha256', secret)
    .update(`${PASSWORD_RESET_TOKEN_PURPOSE}:${rawToken}`)
    .digest('hex');
}

export function getPasswordResetExpirationDate(fromDate: Date = new Date()): Date {
  return new Date(fromDate.getTime() + PASSWORD_RESET_TOKEN_TTL_MS);
}

export function getPasswordResetCooldownCutoffDate(fromDate: Date = new Date()): Date {
  return new Date(fromDate.getTime() - PASSWORD_RESET_COOLDOWN_MS);
}

export function createPasswordResetTokenBundle(
  secret: string = getSessionSecret(),
  fromDate: Date = new Date()
): PasswordResetTokenBundle {
  const rawToken = generatePasswordResetToken();
  return {
    rawToken,
    tokenHash: hashPasswordResetToken(rawToken, secret),
    expiresAt: getPasswordResetExpirationDate(fromDate),
  };
}
