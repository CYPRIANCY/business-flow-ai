import { FollowUpStatus } from '@prisma/client';
import { z } from 'zod';
import { paginationQueryFields } from '../../utils/pagination.js';
import {
  entityIdSchema,
  hasAtLeastOneDefinedField,
  idParamSchema,
  isoDateTimeQuerySchema,
  optionalBooleanQuerySchema,
  optionalSearchQuerySchema,
  sortOrderSchema,
} from '../../utils/validation.js';

export const FOLLOW_UP_STATUS_VALUES = [
  FollowUpStatus.PENDING,
  FollowUpStatus.COMPLETED,
  FollowUpStatus.CANCELLED,
] as const;

export const FOLLOW_UP_SORT_FIELDS = [
  'dueAt',
  'createdAt',
  'updatedAt',
  'status',
] as const;

const optionalNullableTrimmedString = (maxLength: number, label: string) =>
  z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
    z
      .string()
      .trim()
      .max(maxLength, `${label} must be ${maxLength} characters or fewer.`)
      .nullable()
      .optional()
  );

const optionalNullableEntityId = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
  entityIdSchema.nullable().optional()
);

export const followUpIdParamSchema = idParamSchema;

export const createFollowUpBodySchema = z
  .object({
    customerId: optionalNullableEntityId,
    enquiryId: optionalNullableEntityId,
    taskId: optionalNullableEntityId,
    dueAt: isoDateTimeQuerySchema,
    status: z.enum(FOLLOW_UP_STATUS_VALUES).optional().default(FollowUpStatus.PENDING),
    notes: optionalNullableTrimmedString(5000, 'Notes'),
    outcome: optionalNullableTrimmedString(5000, 'Outcome'),
  })
  .strict()
  .superRefine((data, ctx) => {
    const hasAnyParent = Boolean(data.customerId || data.enquiryId || data.taskId);
    if (!hasAnyParent) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['customerId'],
        message: 'A follow-up must be linked to at least one customerId, enquiryId, or taskId.',
      });
    }
  });

export const updateFollowUpBodySchema = z
  .object({
    customerId: optionalNullableEntityId,
    enquiryId: optionalNullableEntityId,
    taskId: optionalNullableEntityId,
    dueAt: isoDateTimeQuerySchema.optional(),
    status: z.enum(FOLLOW_UP_STATUS_VALUES).optional(),
    notes: optionalNullableTrimmedString(5000, 'Notes'),
    outcome: optionalNullableTrimmedString(5000, 'Outcome'),
  })
  .strict()
  .refine((data) => hasAtLeastOneDefinedField(data), {
    message: 'At least one follow-up field must be provided for update.',
  });

export const followUpListQuerySchema = z
  .object({
    ...paginationQueryFields,
    search: optionalSearchQuerySchema,
    status: z.enum(FOLLOW_UP_STATUS_VALUES).optional(),
    customerId: entityIdSchema.optional(),
    enquiryId: entityIdSchema.optional(),
    taskId: entityIdSchema.optional(),
    dueFrom: isoDateTimeQuerySchema.optional(),
    dueTo: isoDateTimeQuerySchema.optional(),
    overdue: optionalBooleanQuerySchema,
    sortBy: z.enum(FOLLOW_UP_SORT_FIELDS).default('dueAt'),
    sortOrder: sortOrderSchema,
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.dueFrom && data.dueTo && data.dueFrom.getTime() > data.dueTo.getTime()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['dueFrom'],
        message: 'Start date (`dueFrom`) must be earlier than or equal to end date (`dueTo`).',
      });
    }
  });

export type CreateFollowUpInput = z.infer<typeof createFollowUpBodySchema>;
export type UpdateFollowUpInput = z.infer<typeof updateFollowUpBodySchema>;
export type FollowUpListQuery = z.infer<typeof followUpListQuerySchema>;
