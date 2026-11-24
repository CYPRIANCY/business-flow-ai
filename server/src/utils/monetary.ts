import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { currencyCodeSchema, DEFAULT_CURRENCY, type SupportedCurrency } from '../config/constants.js';

export interface CurrencySummary {
  currency: SupportedCurrency;
  totalAmount: string;
  count: number;
}

export interface MonetaryRecordInput {
  currency: SupportedCurrency;
  estimatedValue: Prisma.Decimal | string | number | null | undefined;
}

/**
 * Serializes a Prisma Decimal / numeric value to a fixed 2-decimal-place string
 * (or null when unset) without IEEE-754 floating-point precision loss.
 */
export function serializeMoneyDecimal(
  value: Prisma.Decimal | string | number | null | undefined
): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  const decimalValue = value instanceof Prisma.Decimal ? value : new Prisma.Decimal(value);
  return decimalValue.toFixed(2);
}

export const nonNegativeMoneySchema = z
  .union([z.number(), z.string()])
  .transform((value, ctx) => {
    const raw = typeof value === 'number' ? value.toString() : value.trim();
    if (!/^\d+(\.\d{1,2})?$/.test(raw)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Monetary value must be a non-negative number with at most 2 decimal places',
      });
      return z.NEVER;
    }
    return new Prisma.Decimal(raw);
  });

/**
 * New enquiries inherit the workspace's saved default currency unless
 * the caller explicitly selects another supported currency.
 */
export function resolveEnquiryCurrency(
  requestedCurrency: SupportedCurrency | undefined | null,
  businessDefaultCurrency: SupportedCurrency = DEFAULT_CURRENCY
): SupportedCurrency {
  if (!requestedCurrency) {
    return businessDefaultCurrency;
  }
  return currencyCodeSchema.parse(requestedCurrency);
}

/**
 * Sums monetary amounts strictly grouped by currency using Decimal arithmetic.
 * Never adds different currencies together.
 */
export function groupMonetaryTotalsByCurrency(
  records: ReadonlyArray<MonetaryRecordInput>
): CurrencySummary[] {
  const buckets = new Map<SupportedCurrency, { sum: Prisma.Decimal; count: number }>();

  for (const record of records) {
    if (record.estimatedValue === null || record.estimatedValue === undefined) {
      continue;
    }

    const decimalValue =
      record.estimatedValue instanceof Prisma.Decimal
        ? record.estimatedValue
        : new Prisma.Decimal(record.estimatedValue);

    if (decimalValue.isNegative()) {
      throw new Error('Monetary value cannot be negative');
    }

    const existing = buckets.get(record.currency);
    if (existing) {
      existing.sum = existing.sum.plus(decimalValue);
      existing.count += 1;
    } else {
      buckets.set(record.currency, {
        sum: decimalValue,
        count: 1,
      });
    }
  }

  return Array.from(buckets.entries()).map(([currency, { sum, count }]) => ({
    currency,
    totalAmount: sum.toFixed(2),
    count,
  }));
}
