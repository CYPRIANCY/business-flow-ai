import bcrypt from 'bcryptjs';

export const BCRYPT_COST_FACTOR = 12;
export const MIN_PASSWORD_CHARS = 8;
export const MAX_PASSWORD_UTF8_BYTES = 72;

// Valid bcrypt hash of an unreachable random string, used to keep login timing consistent
const DUMMY_PASSWORD_HASH =
  '$2b$12$C6UzMDM.H6dfI/f/IKcEeO6tB8nZ8tI0Z8Z8Z8Z8Z8Z8Z8Z8Z8Z8K';

export function validatePasswordStrength(password: string): string | null {
  if (!password || password.trim().length === 0) {
    return 'Password is required.';
  }
  if (password.length < MIN_PASSWORD_CHARS) {
    return `Password must be at least ${MIN_PASSWORD_CHARS} characters long.`;
  }
  if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_UTF8_BYTES) {
    return `Password must not exceed ${MAX_PASSWORD_UTF8_BYTES} UTF-8 bytes.`;
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return 'Password must contain at least one letter and one number.';
  }
  return null;
}

export async function hashPassword(password: string): Promise<string> {
  const error = validatePasswordStrength(password);
  if (error) {
    throw new Error(error);
  }
  return bcrypt.hash(password, BCRYPT_COST_FACTOR);
}

export async function verifyPassword(password: string, passwordHash: string): Promise<boolean> {
  if (!password || Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_UTF8_BYTES) {
    return false;
  }
  return bcrypt.compare(password, passwordHash);
}

export async function verifyDummyPassword(password: string): Promise<void> {
  await bcrypt.compare(password || 'dummy-check', DUMMY_PASSWORD_HASH);
}
