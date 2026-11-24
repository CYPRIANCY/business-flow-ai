import { z } from 'zod';

export const DEFAULT_PAGE = 1;
export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

const optionalCoercedInt = (schema: z.ZodType<number>, defaultValue: number) =>
  z.preprocess((value) => {
    if (value === undefined || value === null) {
      return defaultValue;
    }
    if (typeof value === 'string' && value.trim() === '') {
      return defaultValue;
    }
    if (typeof value === 'boolean' || Array.isArray(value)) {
      return Number.NaN;
    }
    return value;
  }, schema);

export const paginationQueryFields = {
  page: optionalCoercedInt(
    z.coerce
      .number()
      .int('Page must be a whole number.')
      .min(1, 'Page must be at least 1.')
      .max(100_000, 'Page number is out of range.'),
    DEFAULT_PAGE
  ),
  pageSize: optionalCoercedInt(
    z.coerce
      .number()
      .int('Page size must be a whole number.')
      .min(1, 'Page size must be at least 1.')
      .max(MAX_PAGE_SIZE, `Page size must be ${MAX_PAGE_SIZE} or fewer.`),
    DEFAULT_PAGE_SIZE
  ),
};

export const paginationQuerySchema = z.object(paginationQueryFields).strict();

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export interface PaginationParams {
  page: number;
  pageSize: number;
  skip: number;
  take: number;
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export function getPaginationParams(input: Partial<PaginationQuery> = {}): PaginationParams {
  const page = input.page ?? DEFAULT_PAGE;
  const pageSize = input.pageSize ?? DEFAULT_PAGE_SIZE;
  return {
    page,
    pageSize,
    skip: (page - 1) * pageSize,
    take: pageSize,
  };
}

export function buildPaginationMeta(
  total: number,
  page: number,
  pageSize: number
): PaginationMeta {
  const safeTotal = Math.max(0, total);
  const totalPages = safeTotal === 0 ? 0 : Math.ceil(safeTotal / pageSize);
  return {
    page,
    pageSize,
    total: safeTotal,
    totalPages,
    hasNextPage: totalPages > 0 && page < totalPages,
    hasPreviousPage: totalPages > 0 && page > 1,
  };
}
