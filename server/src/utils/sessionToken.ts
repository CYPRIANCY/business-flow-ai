import { createHmac, randomBytes } from 'node:crypto';

export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function generateSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashSessionToken(rawToken: string, secret: string): string {
  return createHmac('sha256', secret).update(`session:${rawToken}`).digest('hex');
}

export function getSessionExpirationDate(fromDate: Date = new Date()): Date {
  return new Date(fromDate.getTime() + SESSION_TTL_MS);
}
