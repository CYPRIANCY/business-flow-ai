import { Prisma } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { isValidTimezone } from '../src/config/constants.js';
import {
  getDayBoundsInTimezone,
  isDueTodayInTimezone,
  isOverdueInTimezone,
} from '../src/utils/dateRange.js';
import {
  groupMonetaryTotalsByCurrency,
  nonNegativeMoneySchema,
  resolveEnquiryCurrency,
} from '../src/utils/monetary.js';
import { normalizedEmailSchema, normalizeEmail } from '../src/utils/normalization.js';
import {
  createPasswordResetTokenBundle,
  generatePasswordResetToken,
  getPasswordResetCooldownCutoffDate,
  getPasswordResetExpirationDate,
  hashPasswordResetToken,
  PASSWORD_RESET_COOLDOWN_MS,
  PASSWORD_RESET_TOKEN_TTL_MS,
} from '../src/utils/passwordResetToken.js';
import { hashSessionToken } from '../src/utils/sessionToken.js';
import { hashVerificationToken } from '../src/utils/verificationToken.js';
import {
  validateSameWorkspaceLinks,
  type WorkspaceLinkValidationClients,
} from '../src/utils/workspaceScope.js';

describe('Email & input normalization utilities', () => {
  it('normalizes email addresses with trim and lowercase', () => {
    expect(normalizeEmail('  Owner@Agency.NG  ')).toBe('owner@agency.ng');
    expect(normalizedEmailSchema.parse('  Ada@LagosPulse.ng ')).toBe('ada@lagospulse.ng');
  });
});

describe('Monetary precision & currency grouping utilities', () => {
  it('inherits workspace defaultCurrency when enquiry currency is omitted', () => {
    expect(resolveEnquiryCurrency(undefined, 'USD')).toBe('USD');
    expect(resolveEnquiryCurrency(null, 'NGN')).toBe('NGN');
    expect(resolveEnquiryCurrency('GBP', 'NGN')).toBe('GBP');
  });

  it('groups monetary totals strictly by currency using Decimal precision', () => {
    const totals = groupMonetaryTotalsByCurrency([
      { currency: 'NGN', estimatedValue: new Prisma.Decimal('450000.50') },
      { currency: 'NGN', estimatedValue: '150000.25' },
      { currency: 'USD', estimatedValue: '1200.00' },
      { currency: 'NGN', estimatedValue: null },
    ]);

    expect(totals).toEqual([
      { currency: 'NGN', totalAmount: '600000.75', count: 2 },
      { currency: 'USD', totalAmount: '1200.00', count: 1 },
    ]);
  });

  it('rejects negative monetary inputs', () => {
    expect(nonNegativeMoneySchema.safeParse('-100.00').success).toBe(false);
    expect(nonNegativeMoneySchema.safeParse('150000.50').success).toBe(true);
  });
});

describe('Same-workspace link validation helper', () => {
  const mockClients = (validIds: Partial<Record<'customer' | 'enquiry' | 'task' | 'member', string>>): WorkspaceLinkValidationClients => ({
    customer: {
      findFirst: async ({ where }) =>
        where.businessId === 'biz_a' && where.id === validIds.customer ? { id: where.id } : null,
    },
    enquiry: {
      findFirst: async ({ where }) =>
        where.businessId === 'biz_a' && where.id === validIds.enquiry ? { id: where.id } : null,
    },
    task: {
      findFirst: async ({ where }) =>
        where.businessId === 'biz_a' && where.id === validIds.task ? { id: where.id } : null,
    },
    businessMember: {
      findFirst: async ({ where }) =>
        where.businessId === 'biz_a' && where.userId === validIds.member ? { id: 'mem_1' } : null,
    },
  });

  it('allows links belonging to the same workspace', async () => {
    await expect(
      validateSameWorkspaceLinks(
        mockClients({ customer: 'cust_a', enquiry: 'enq_a', task: 'task_a', member: 'user_a' }),
        'biz_a',
        { customerId: 'cust_a', enquiryId: 'enq_a', taskId: 'task_a', assigneeId: 'user_a' }
      )
    ).resolves.toBeUndefined();
  });

  it('rejects customer, enquiry, task, or assignee from another workspace', async () => {
    const db = mockClients({ customer: 'cust_a', enquiry: 'enq_a', task: 'task_a', member: 'user_a' });

    await expect(
      validateSameWorkspaceLinks(db, 'biz_a', { customerId: 'cust_other_biz' })
    ).rejects.toMatchObject({ statusCode: 404, code: 'CUSTOMER_NOT_FOUND' });

    await expect(
      validateSameWorkspaceLinks(db, 'biz_a', { enquiryId: 'enq_other_biz' })
    ).rejects.toMatchObject({ statusCode: 404, code: 'ENQUIRY_NOT_FOUND' });

    await expect(
      validateSameWorkspaceLinks(db, 'biz_a', { taskId: 'task_other_biz' })
    ).rejects.toMatchObject({ statusCode: 404, code: 'TASK_NOT_FOUND' });

    await expect(
      validateSameWorkspaceLinks(db, 'biz_a', { assigneeId: 'user_other_biz' })
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN_ASSIGNEE' });
  });
});

describe('Africa/Lagos timezone & date-range utilities', () => {
  it('validates IANA timezones accurately', () => {
    expect(isValidTimezone('Africa/Lagos')).toBe(true);
    expect(isValidTimezone('Invalid/Zone_Name')).toBe(false);
  });

  it('computes UTC boundaries for a calendar day in Africa/Lagos (UTC+1)', () => {
    // 2026-11-18T23:30:00Z is 2026-11-19 00:30:00 WAT (Africa/Lagos)
    const ref = new Date('2026-11-18T23:30:00.000Z');
    const bounds = getDayBoundsInTimezone(ref, 'Africa/Lagos');

    expect(bounds.dateKey).toBe('2026-11-19');
    expect(bounds.startOfDay.toISOString()).toBe('2026-11-18T23:00:00.000Z');
    expect(bounds.nextDayStart.toISOString()).toBe('2026-11-19T23:00:00.000Z');

    expect(
      isDueTodayInTimezone(new Date('2026-11-19T12:00:00.000Z'), ref, 'Africa/Lagos')
    ).toBe(true);
    expect(
      isDueTodayInTimezone(new Date('2026-11-18T22:59:59.000Z'), ref, 'Africa/Lagos')
    ).toBe(false);
    expect(
      isOverdueInTimezone(new Date('2026-11-18T22:59:59.000Z'), ref)
    ).toBe(true);
  });
});

describe('Password reset token utilities', () => {
  const testSecret = 'test-session-secret-with-at-least-32-characters-12345';

  it('generates 32-byte base64url tokens and hashes with distinct password-reset: HMAC domain separation', () => {
    const rawA = generatePasswordResetToken();
    const rawB = generatePasswordResetToken();

    expect(rawA).not.toBe(rawB);
    expect(rawA).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(Buffer.from(rawA, 'base64url')).toHaveLength(32);

    const resetHash = hashPasswordResetToken(rawA, testSecret);
    const verifyHash = hashVerificationToken(rawA, testSecret);
    const sessionHash = hashSessionToken(rawA, testSecret);

    expect(resetHash).toMatch(/^[a-f0-9]{64}$/);
    expect(resetHash).not.toBe(rawA);
    expect(resetHash).not.toBe(verifyHash);
    expect(resetHash).not.toBe(sessionHash);
    expect(hashPasswordResetToken(rawA, testSecret)).toBe(resetHash);
  });

  it('rejects short secrets and computes 1-hour expiry and 60-second cooldown boundaries accurately', () => {
    expect(() => hashPasswordResetToken('sample-token', 'too-short')).toThrow(/at least 32/);

    expect(PASSWORD_RESET_TOKEN_TTL_MS).toBe(60 * 60 * 1000);
    expect(PASSWORD_RESET_COOLDOWN_MS).toBe(60 * 1000);

    const now = new Date('2026-11-24T08:00:00.000Z');
    expect(getPasswordResetExpirationDate(now).toISOString()).toBe('2026-11-24T09:00:00.000Z');
    expect(getPasswordResetCooldownCutoffDate(now).toISOString()).toBe('2026-11-24T07:59:00.000Z');

    const bundle = createPasswordResetTokenBundle(testSecret, now);
    expect(bundle.rawToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(bundle.tokenHash).toBe(hashPasswordResetToken(bundle.rawToken, testSecret));
    expect(bundle.expiresAt.toISOString()).toBe('2026-11-24T09:00:00.000Z');
  });
});
