import { createHmac, randomBytes } from 'node:crypto';

export const EMAIL_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
export const RESEND_VERIFICATION_COOLDOWN_MS = 60 * 1000;

export function generateVerificationToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashVerificationToken(rawToken: string, secret: string): string {
  return createHmac('sha256', secret).update(`email-verify:${rawToken}`).digest('hex');
}

export function getVerificationExpirationDate(fromDate: Date = new Date()): Date {
  return new Date(fromDate.getTime() + EMAIL_VERIFICATION_TTL_MS);
}
