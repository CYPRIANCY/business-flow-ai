import type { CurrencyCode } from '../types/domain';

const CURRENCY_LOCALES: Record<CurrencyCode, string> = {
  NGN: 'en-NG',
  USD: 'en-US',
  GBP: 'en-GB',
  EUR: 'en-IE',
  GHS: 'en-GH',
  KES: 'en-KE',
  ZAR: 'en-ZA',
  AED: 'en-AE',
};

const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  NGN: '₦',
  USD: '$',
  GBP: '£',
  EUR: '€',
  GHS: 'GH₵',
  KES: 'KSh',
  ZAR: 'R',
  AED: 'AED',
};

export function formatMoney(
  amount: string | number | null | undefined,
  currency: CurrencyCode = 'NGN'
): string {
  if (amount === null || amount === undefined || amount === '') {
    return '—';
  }
  const numeric = typeof amount === 'number' ? amount : Number(amount);
  if (!Number.isFinite(numeric)) {
    return '—';
  }

  const formattedNumber = new Intl.NumberFormat(CURRENCY_LOCALES[currency] ?? 'en-NG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(numeric);

  return `${CURRENCY_SYMBOLS[currency] ?? currency} ${formattedNumber} (${currency})`;
}

interface ZonedDateTimeParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const DATETIME_LOCAL_REGEX = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

function padTwo(value: number): string {
  return String(value).padStart(2, '0');
}

function getZonedDateTimeParts(date: Date, timezone: string): ZonedDateTimeParts | null {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });

    const parts = formatter.formatToParts(date);
    const lookup: Record<string, string> = {};
    for (const part of parts) {
      if (part.type !== 'literal') {
        lookup[part.type] = part.value;
      }
    }

    const year = Number(lookup.year);
    const month = Number(lookup.month);
    const day = Number(lookup.day);
    const rawHour = Number(lookup.hour);
    const hour = rawHour === 24 ? 0 : rawHour;
    const minute = Number(lookup.minute);
    const second = Number(lookup.second);

    if (
      !Number.isInteger(year) ||
      !Number.isInteger(month) ||
      !Number.isInteger(day) ||
      !Number.isInteger(hour) ||
      !Number.isInteger(minute) ||
      !Number.isInteger(second)
    ) {
      return null;
    }

    return { year, month, day, hour, minute, second };
  } catch {
    return null;
  }
}

export function formatDateTimeInTimezone(
  isoDate: string | Date | null | undefined,
  timezone = 'Africa/Lagos'
): string {
  if (!isoDate) return '—';
  const date = isoDate instanceof Date ? isoDate : new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '—';

  try {
    return new Intl.DateTimeFormat('en-NG', {
      timeZone: timezone,
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return '—';
  }
}

export function formatDateInTimezone(
  isoDate: string | Date | null | undefined,
  timezone = 'Africa/Lagos'
): string {
  if (!isoDate) return '—';
  const date = isoDate instanceof Date ? isoDate : new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '—';

  try {
    return new Intl.DateTimeFormat('en-NG', {
      timeZone: timezone,
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(date);
  } catch {
    return '—';
  }
}

/**
 * Converts an ISO timestamp or Date into a `YYYY-MM-DDTHH:mm` string for
 * `<input type="datetime-local">` expressed in the specified IANA workspace timezone.
 */
export function formatDateTimeLocalInput(
  isoDate: string | Date | null | undefined,
  timezone = 'Africa/Lagos'
): string {
  if (!isoDate) return '';
  const date = isoDate instanceof Date ? isoDate : new Date(isoDate);
  if (Number.isNaN(date.getTime())) return '';

  const parts = getZonedDateTimeParts(date, timezone);
  if (!parts) return '';

  return `${String(parts.year).padStart(4, '0')}-${padTwo(parts.month)}-${padTwo(parts.day)}T${padTwo(parts.hour)}:${padTwo(parts.minute)}`;
}

/**
 * Converts a `<input type="datetime-local">` string interpreted in the workspace's
 * IANA timezone into an ISO-8601 UTC string. Rejects invalid calendar dates,
 * invalid timezones, and nonexistent DST gap times cleanly by returning `null`.
 */
export function parseDateTimeLocalToUtcIso(
  localDateTime: string | null | undefined,
  timezone = 'Africa/Lagos'
): string | null {
  if (!localDateTime) return null;
  const trimmed = localDateTime.trim();
  const match = DATETIME_LOCAL_REGEX.exec(trimmed);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = match[6] ? Number(match[6]) : 0;

  // Reject invalid calendar dates (e.g. Feb 30, month 13, hour 24+)
  const utcWallMs = Date.UTC(year, month - 1, day, hour, minute, second, 0);
  const calendarProbe = new Date(utcWallMs);
  if (
    Number.isNaN(calendarProbe.getTime()) ||
    calendarProbe.getUTCFullYear() !== year ||
    calendarProbe.getUTCMonth() !== month - 1 ||
    calendarProbe.getUTCDate() !== day ||
    calendarProbe.getUTCHours() !== hour ||
    calendarProbe.getUTCMinutes() !== minute ||
    calendarProbe.getUTCSeconds() !== second
  ) {
    return null;
  }

  const guessParts = getZonedDateTimeParts(calendarProbe, timezone);
  if (!guessParts) return null;

  const guessLocalMs = Date.UTC(
    guessParts.year,
    guessParts.month - 1,
    guessParts.day,
    guessParts.hour,
    guessParts.minute,
    guessParts.second,
    0
  );
  const initialOffsetMs = guessLocalMs - utcWallMs;
  const firstCandidateMs = utcWallMs - initialOffsetMs;

  const secondParts = getZonedDateTimeParts(new Date(firstCandidateMs), timezone);
  if (!secondParts) return null;

  const secondLocalMs = Date.UTC(
    secondParts.year,
    secondParts.month - 1,
    secondParts.day,
    secondParts.hour,
    secondParts.minute,
    secondParts.second,
    0
  );
  const refinedOffsetMs = secondLocalMs - firstCandidateMs;
  const finalUtcMs = utcWallMs - refinedOffsetMs;
  const finalDate = new Date(finalUtcMs);

  // Verify the resolved UTC instant maps back to the exact requested local wall-clock time
  // (catches nonexistent spring-forward DST gap times in IANA zones with DST).
  const verifiedParts = getZonedDateTimeParts(finalDate, timezone);
  if (
    !verifiedParts ||
    verifiedParts.year !== year ||
    verifiedParts.month !== month ||
    verifiedParts.day !== day ||
    verifiedParts.hour !== hour ||
    verifiedParts.minute !== minute ||
    verifiedParts.second !== second
  ) {
    return null;
  }

  return finalDate.toISOString();
}
