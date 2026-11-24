import { ActivityEntityType } from '@prisma/client';
import { z } from 'zod';
import { paginationQueryFields } from '../../utils/pagination.js';
import {
  entityIdSchema,
  isoDateTimeQuerySchema,
  optionalSearchQuerySchema,
  sortOrderSchema,
} from '../../utils/validation.js';

export const ACTIVITY_ENTITY_TYPES = [
  ActivityEntityType.BUSINESS,
  ActivityEntityType.CUSTOMER,
  ActivityEntityType.ENQUIRY,
  ActivityEntityType.TASK,
  ActivityEntityType.FOLLOW_UP,
] as const;

export const activityListQuerySchema = z
  .object({
    ...paginationQueryFields,
    entityType: z.enum(ACTIVITY_ENTITY_TYPES).optional(),
    entityId: entityIdSchema.optional(),
    action: z.preprocess(
      (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
      z
        .string()
        .trim()
        .min(1, 'Action filter cannot be empty.')
        .max(80, 'Action filter must be 80 characters or fewer.')
        .optional()
    ),
    actorId: entityIdSchema.optional(),
    search: optionalSearchQuerySchema,
    from: isoDateTimeQuerySchema.optional(),
    to: isoDateTimeQuerySchema.optional(),
    sortOrder: sortOrderSchema,
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.from && data.to && data.from.getTime() > data.to.getTime()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['from'],
        message: 'Start date (`from`) must be earlier than or equal to end date (`to`).',
      });
    }
  });

export type ActivityListQuery = z.infer<typeof activityListQuerySchema>;
