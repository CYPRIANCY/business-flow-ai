import { Prisma } from '@prisma/client';
import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { serializeMoneyDecimal } from '../src/utils/monetary.js';
import {
  buildPaginationMeta,
  DEFAULT_PAGE,
  DEFAULT_PAGE_SIZE,
  getPaginationParams,
  MAX_PAGE_SIZE,
  paginationQuerySchema,
} from '../src/utils/pagination.js';
import {
  entityIdSchema,
  hasAtLeastOneDefinedField,
  idParamSchema,
  isoDateTimeQuerySchema,
  optionalBooleanQuerySchema,
} from '../src/utils/validation.js';

describe('Stage 1A: Pagination Validation & Metadata', () => {
  it('uses sensible defaults when page and pageSize are omitted or empty', () => {
    const parsedDefault = paginationQuerySchema.parse({});
    expect(parsedDefault).toEqual({ page: DEFAULT_PAGE, pageSize: DEFAULT_PAGE_SIZE });

    const parsedEmpty = paginationQuerySchema.parse({ page: '', pageSize: '   ' });
    expect(parsedEmpty).toEqual({ page: DEFAULT_PAGE, pageSize: DEFAULT_PAGE_SIZE });

    expect(getPaginationParams(parsedDefault)).toEqual({
      page: 1,
      pageSize: 20,
      skip: 0,
      take: 20,
    });
    expect(getPaginationParams({ page: 3, pageSize: 25 })).toEqual({
      page: 3,
      pageSize: 25,
      skip: 50,
      take: 25,
    });
  });

  it('rejects out-of-bounds, fractional, non-numeric, and unknown pagination fields', () => {
    expect(paginationQuerySchema.safeParse({ page: 0 }).success).toBe(false);
    expect(paginationQuerySchema.safeParse({ page: -2 }).success).toBe(false);
    expect(paginationQuerySchema.safeParse({ page: '1.5' }).success).toBe(false);
    expect(paginationQuerySchema.safeParse({ page: 'abc' }).success).toBe(false);
    expect(paginationQuerySchema.safeParse({ page: ['1', '2'] }).success).toBe(false);
    expect(paginationQuerySchema.safeParse({ pageSize: 0 }).success).toBe(false);
    expect(paginationQuerySchema.safeParse({ pageSize: MAX_PAGE_SIZE + 1 }).success).toBe(false);
    expect(paginationQuerySchema.safeParse({ page: 1, businessId: 'forged' }).success).toBe(false);
  });

  it('builds accurate pagination metadata across empty, single-page, and multi-page totals', () => {
    expect(buildPaginationMeta(0, 1, 20)).toEqual({
      page: 1,
      pageSize: 20,
      total: 0,
      totalPages: 0,
      hasNextPage: false,
      hasPreviousPage: false,
    });

    expect(buildPaginationMeta(45, 1, 20)).toEqual({
      page: 1,
      pageSize: 20,
      total: 45,
      totalPages: 3,
      hasNextPage: true,
      hasPreviousPage: false,
    });

    expect(buildPaginationMeta(45, 2, 20)).toEqual({
      page: 2,
      pageSize: 20,
      total: 45,
      totalPages: 3,
      hasNextPage: true,
      hasPreviousPage: true,
    });

    expect(buildPaginationMeta(45, 3, 20)).toEqual({
      page: 3,
      pageSize: 20,
      total: 45,
      totalPages: 3,
      hasNextPage: false,
      hasPreviousPage: true,
    });
  });
});

describe('Stage 1A: ID, Request Validation & Decimal Serialization', () => {
  it('validates Prisma CUIDs and deterministic workspace identifiers while rejecting unsafe formats', () => {
    expect(entityIdSchema.safeParse('cjld2cyuq0000t3rmniod1foy').success).toBe(true);
    expect(entityIdSchema.safeParse('cm3abc123def456ghi789jkl0').success).toBe(true);
    expect(entityIdSchema.safeParse('cust_123').success).toBe(true);

    expect(idParamSchema.safeParse({ id: '  cjld2cyuq0000t3rmniod1foy  ' }).success).toBe(true);
    expect(idParamSchema.safeParse({ id: '' }).success).toBe(false);
    expect(idParamSchema.safeParse({ id: '../etc/passwd' }).success).toBe(false);
    expect(idParamSchema.safeParse({ id: 'bad id with spaces' }).success).toBe(false);
    expect(idParamSchema.safeParse({ id: 'a'.repeat(65) }).success).toBe(false);
    expect(idParamSchema.safeParse({ id: 'cust_1', extra: 'nope' }).success).toBe(false);
  });

  it('parses strict boolean and ISO datetime query values safely', () => {
    expect(optionalBooleanQuerySchema.parse('true')).toBe(true);
    expect(optionalBooleanQuerySchema.parse('FALSE')).toBe(false);
    expect(optionalBooleanQuerySchema.parse('')).toBeUndefined();
    expect(optionalBooleanQuerySchema.safeParse('yes').success).toBe(false);

    const dt = isoDateTimeQuerySchema.parse('2026-11-20T10:30:00.000Z');
    expect(dt).toBeInstanceOf(Date);
    expect(dt.toISOString()).toBe('2026-11-20T10:30:00.000Z');
    expect(isoDateTimeQuerySchema.safeParse('not-a-date').success).toBe(false);

    expect(hasAtLeastOneDefinedField({ name: undefined, phone: undefined })).toBe(false);
    expect(hasAtLeastOneDefinedField({ name: 'Ada', phone: undefined })).toBe(true);
  });

  it('serializes Prisma Decimal values safely with fixed 2-decimal precision', () => {
    expect(serializeMoneyDecimal(null)).toBeNull();
    expect(serializeMoneyDecimal(undefined)).toBeNull();
    expect(serializeMoneyDecimal(new Prisma.Decimal('0'))).toBe('0.00');
    expect(serializeMoneyDecimal(new Prisma.Decimal('850000.5'))).toBe('850000.50');
    expect(serializeMoneyDecimal('999999999999.99')).toBe('999999999999.99');
  });
});

describe('Stage 1A: Prisma & Database Constraint Error Mapping', () => {
  function buildErrorProbeApp(errToThrow: unknown) {
    const app = express();
    app.get('/probe', (_req, _res, next) => next(errToThrow));
    app.use(errorHandler);
    return app;
  }

  it('maps P2002, P2025, P2003, P2000, P2004 check constraint, and PrismaClientValidationError cleanly', async () => {
    const p2002 = await request(
      buildErrorProbeApp(
        new Prisma.PrismaClientKnownRequestError('Unique constraint', {
          code: 'P2002',
          clientVersion: '6.6.0',
        })
      )
    ).get('/probe');
    expect(p2002.status).toBe(409);
    expect(p2002.body.error.code).toBe('CONFLICT');

    const p2025 = await request(
      buildErrorProbeApp(
        new Prisma.PrismaClientKnownRequestError('Record not found', {
          code: 'P2025',
          clientVersion: '6.6.0',
        })
      )
    ).get('/probe');
    expect(p2025.status).toBe(404);
    expect(p2025.body.error.code).toBe('NOT_FOUND');

    const p2003 = await request(
      buildErrorProbeApp(
        new Prisma.PrismaClientKnownRequestError('Foreign key violation', {
          code: 'P2003',
          clientVersion: '6.6.0',
        })
      )
    ).get('/probe');
    expect(p2003.status).toBe(400);
    expect(p2003.body.error.code).toBe('INVALID_REFERENCE');

    const p2000 = await request(
      buildErrorProbeApp(
        new Prisma.PrismaClientKnownRequestError('Value too long', {
          code: 'P2000',
          clientVersion: '6.6.0',
        })
      )
    ).get('/probe');
    expect(p2000.status).toBe(400);
    expect(p2000.body.error.code).toBe('VALIDATION_ERROR');

    const checkConstraint = await request(
      buildErrorProbeApp(
        new Prisma.PrismaClientKnownRequestError(
          'new row violates check constraint "enquiries_estimated_value_non_negative"',
          {
            code: 'P2004',
            clientVersion: '6.6.0',
          }
        )
      )
    ).get('/probe');
    expect(checkConstraint.status).toBe(400);
    expect(checkConstraint.body.error.code).toBe('CONSTRAINT_VIOLATION');
    expect(checkConstraint.body.error.message).toContain('greater than or equal to zero');

    const rawConstraint = await request(
      buildErrorProbeApp(
        new Prisma.PrismaClientKnownRequestError('Raw query failed', {
          code: 'P2010',
          clientVersion: '6.6.0',
          meta: { code: '23514', message: 'check constraint violated' },
        })
      )
    ).get('/probe');
    expect(rawConstraint.status).toBe(400);
    expect(rawConstraint.body.error.code).toBe('CONSTRAINT_VIOLATION');

    const unexpectedRaw = await request(
      buildErrorProbeApp(
        new Prisma.PrismaClientKnownRequestError('Raw query failed: syntax error near SELECT', {
          code: 'P2010',
          clientVersion: '6.6.0',
          meta: { code: '42601', message: 'syntax error at or near "SELECT"' },
        })
      )
    ).get('/probe');
    expect(unexpectedRaw.status).toBe(500);
    expect(unexpectedRaw.body.error.code).toBe('INTERNAL_SERVER_ERROR');
    expect(unexpectedRaw.body.error.message).not.toContain('SELECT');

    const validationErr = await request(
      buildErrorProbeApp(
        new Prisma.PrismaClientValidationError('Invalid argument', {
          clientVersion: '6.6.0',
        })
      )
    ).get('/probe');
    expect(validationErr.status).toBe(400);
    expect(validationErr.body.error.code).toBe('VALIDATION_ERROR');
  });
});
