import { z } from 'zod';

/**
 * All Prisma models use `@id @default(cuid())` (lowercase alphanumeric CUID strings)
 * and `activity_events.entity_id` is bounded to `VARCHAR(64)`. Allowing URL-safe
 * `[A-Za-z0-9_-]` up to 64 chars validates real Prisma CUIDs and deterministic test
 * fixtures while rejecting whitespace, path traversal, and oversized strings.
 */
export const ENTITY_ID_REGEX = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

export const entityIdSchema = z
  .string()
  .trim()
  .min(1, 'Identifier is required.')
  .max(64, 'Identifier must be 64 characters or fewer.')
  .regex(ENTITY_ID_REGEX, 'Invalid identifier format.');

export const idParamSchema = z
  .object({
    id: entityIdSchema,
  })
  .strict();

export type IdParam = z.infer<typeof idParamSchema>;

export const sortOrderSchema = z.enum(['asc', 'desc']).default('desc');

export type SortOrder = z.infer<typeof sortOrderSchema>;

export const optionalBooleanQuerySchema = z.preprocess((value) => {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  if (typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true') return true;
    if (normalized === 'false') return false;
  }
  return value;
}, z.boolean().optional());

export const isoDateTimeQuerySchema = z.preprocess(
  (value) => {
    if (value === undefined || value === null || value === '') {
      return undefined;
    }
    if (value instanceof Date) {
      return Number.isNaN(value.getTime()) ? value : value;
    }
    if (typeof value === 'string') {
      const trimmed = value.trim();
      const parsed = new Date(trimmed);
      if (!Number.isNaN(parsed.getTime())) {
        return parsed;
      }
    }
    return value;
  },
  z.date({ error: 'Please provide a valid ISO date or datetime.' })
);

export const optionalSearchQuerySchema = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.string().trim().min(1).max(160, 'Search query must be 160 characters or fewer.').optional()
);

export function hasAtLeastOneDefinedField(obj: Record<string, unknown>): boolean {
  return Object.values(obj).some((value) => value !== undefined);
}
