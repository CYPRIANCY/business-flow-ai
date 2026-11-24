import { describe, expect, it } from 'vitest';
import {
  formatDateInTimezone,
  formatDateTimeInTimezone,
  formatDateTimeLocalInput,
  formatMoney,
  parseDateTimeLocalToUtcIso,
} from './formatters';

describe('Currency & timezone formatting utilities', () => {
  it('formats NGN and foreign currencies with explicit currency codes', () => {
    expect(formatMoney('850000.00', 'NGN')).toBe('₦ 850,000.00 (NGN)');
    expect(formatMoney(1250.5, 'USD')).toBe('$ 1,250.50 (USD)');
    expect(formatMoney(null, 'NGN')).toBe('—');
  });

  it('formats ISO timestamps and dates in Africa/Lagos timezone', () => {
    const formattedDateTime = formatDateTimeInTimezone('2026-10-15T10:30:00.000Z', 'Africa/Lagos');
    expect(formattedDateTime).toContain('2026');
    expect(formattedDateTime).toContain('Oct');

    const formattedDate = formatDateInTimezone('2026-11-20T23:30:00.000Z', 'Africa/Lagos');
    expect(formattedDate).toContain('2026');
    expect(formattedDate).toContain('Nov');
    expect(formattedDate).toContain('21');
    expect(formatDateInTimezone(null, 'Africa/Lagos')).toBe('—');
  });

  it('converts UTC ISO timestamps to datetime-local values in Africa/Lagos across midnight', () => {
    expect(formatDateTimeLocalInput('2026-11-20T23:30:00.000Z', 'Africa/Lagos')).toBe(
      '2026-11-21T00:30'
    );
    expect(formatDateTimeLocalInput('', 'Africa/Lagos')).toBe('');
    expect(formatDateTimeLocalInput('not-a-date', 'Africa/Lagos')).toBe('');
  });

  it('parses Africa/Lagos datetime-local inputs to UTC ISO strings and preserves round-trips', () => {
    const utcIso = parseDateTimeLocalToUtcIso('2026-11-21T00:30', 'Africa/Lagos');
    expect(utcIso).toBe('2026-11-20T23:30:00.000Z');
    expect(formatDateTimeLocalInput(utcIso, 'Africa/Lagos')).toBe('2026-11-21T00:30');

    // DST-observing zone round-trip verification (EST vs EDT)
    const winterIso = parseDateTimeLocalToUtcIso('2026-01-15T09:15', 'America/New_York');
    expect(winterIso).toBe('2026-01-15T14:15:00.000Z');
    const summerIso = parseDateTimeLocalToUtcIso('2026-07-15T09:15', 'America/New_York');
    expect(summerIso).toBe('2026-07-15T13:15:00.000Z');
  });

  it('strictly rejects invalid calendar dates and nonexistent DST spring-forward local times', () => {
    expect(parseDateTimeLocalToUtcIso('2026-02-30T10:00', 'Africa/Lagos')).toBeNull();
    expect(parseDateTimeLocalToUtcIso('2026-13-01T10:00', 'Africa/Lagos')).toBeNull();
    expect(parseDateTimeLocalToUtcIso('2026-04-31T09:15', 'Africa/Lagos')).toBeNull();
    expect(parseDateTimeLocalToUtcIso('2026-01-01T25:00', 'Africa/Lagos')).toBeNull();
    expect(parseDateTimeLocalToUtcIso('invalid', 'Africa/Lagos')).toBeNull();
    expect(parseDateTimeLocalToUtcIso('2026-06-01T10:00', 'Invalid/Zone')).toBeNull();

    // 2026-03-08 02:30 does not exist in America/New_York due to spring-forward gap (02:00 -> 03:00)
    expect(parseDateTimeLocalToUtcIso('2026-03-08T02:30', 'America/New_York')).toBeNull();
  });
});
