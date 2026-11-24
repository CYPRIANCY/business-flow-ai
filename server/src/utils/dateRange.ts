import { DEFAULT_TIMEZONE, isValidTimezone } from '../config/constants.js';

export interface ZonedDayBounds {
  timezone: string;
  dateKey: string;
  startOfDay: Date;
  endOfDay: Date;
  nextDayStart: Date;
}

function getZonedParts(date: Date, timeZone: string) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const parts = formatter.formatToParts(date);
  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = part.value;
    }
  }

  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour === '24' ? '0' : map.hour),
    minute: Number(map.minute),
    second: Number(map.second),
  };
}

function zonedDateTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  ms: number,
  timeZone: string
): Date {
  const utcGuess = Date.UTC(year, month - 1, day, hour, minute, second, ms);

  const firstParts = getZonedParts(new Date(utcGuess), timeZone);
  const firstTzAsUtc = Date.UTC(
    firstParts.year,
    firstParts.month - 1,
    firstParts.day,
    firstParts.hour,
    firstParts.minute,
    firstParts.second,
    ms
  );
  const firstAdjusted = utcGuess - (firstTzAsUtc - utcGuess);

  // Second pass ensures exact conversion across DST boundaries if a non-WAT timezone is chosen
  const secondParts = getZonedParts(new Date(firstAdjusted), timeZone);
  const secondTzAsUtc = Date.UTC(
    secondParts.year,
    secondParts.month - 1,
    secondParts.day,
    secondParts.hour,
    secondParts.minute,
    secondParts.second,
    ms
  );
  const secondOffset = secondTzAsUtc - firstAdjusted;
  return new Date(utcGuess - secondOffset);
}

export function getDayBoundsInTimezone(
  referenceDate: Date = new Date(),
  timezone: string = DEFAULT_TIMEZONE
): ZonedDayBounds {
  const safeTimezone = isValidTimezone(timezone) ? timezone : DEFAULT_TIMEZONE;
  const { year, month, day } = getZonedParts(referenceDate, safeTimezone);

  const startOfDay = zonedDateTimeToUtc(year, month, day, 0, 0, 0, 0, safeTimezone);

  const nextCalendarDay = new Date(Date.UTC(year, month - 1, day + 1));
  const nextDayStart = zonedDateTimeToUtc(
    nextCalendarDay.getUTCFullYear(),
    nextCalendarDay.getUTCMonth() + 1,
    nextCalendarDay.getUTCDate(),
    0,
    0,
    0,
    0,
    safeTimezone
  );

  const endOfDay = new Date(nextDayStart.getTime() - 1);
  const dateKey = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  return {
    timezone: safeTimezone,
    dateKey,
    startOfDay,
    endOfDay,
    nextDayStart,
  };
}

export function isOverdueInTimezone(
  dueAt: Date | null | undefined,
  referenceDate: Date = new Date()
): boolean {
  if (!dueAt) return false;
  return dueAt.getTime() < referenceDate.getTime();
}

export function isDueTodayInTimezone(
  dueAt: Date | null | undefined,
  referenceDate: Date = new Date(),
  timezone: string = DEFAULT_TIMEZONE
): boolean {
  if (!dueAt) return false;
  const { startOfDay, nextDayStart } = getDayBoundsInTimezone(referenceDate, timezone);
  const ts = dueAt.getTime();
  return ts >= startOfDay.getTime() && ts < nextDayStart.getTime();
}
