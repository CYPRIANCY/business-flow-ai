import { TaskPriority, TaskStatus } from '@prisma/client';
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

export const TASK_STATUS_VALUES = [
  TaskStatus.OPEN,
  TaskStatus.IN_PROGRESS,
  TaskStatus.COMPLETED,
  TaskStatus.CANCELLED,
] as const;

export const TASK_PRIORITY_VALUES = [
  TaskPriority.LOW,
  TaskPriority.MEDIUM,
  TaskPriority.HIGH,
  TaskPriority.URGENT,
] as const;

export const TASK_SORT_FIELDS = [
  'createdAt',
  'updatedAt',
  'dueAt',
  'priority',
  'status',
  'title',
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

const optionalNullableDateTime = z.preprocess(
  (value) => {
    if (value === null) return null;
    if (typeof value === 'string' && value.trim() === '') return null;
    return value;
  },
  isoDateTimeQuerySchema.nullable().optional()
);

export const taskIdParamSchema = idParamSchema;

export const createTaskBodySchema = z
  .object({
    customerId: optionalNullableEntityId,
    enquiryId: optionalNullableEntityId,
    assigneeId: optionalNullableEntityId,
    title: z
      .string()
      .trim()
      .min(2, 'Task title must be at least 2 characters.')
      .max(200, 'Task title must be 200 characters or fewer.'),
    description: optionalNullableTrimmedString(5000, 'Description'),
    status: z.enum(TASK_STATUS_VALUES).optional().default(TaskStatus.OPEN),
    priority: z.enum(TASK_PRIORITY_VALUES).optional().default(TaskPriority.MEDIUM),
    dueAt: optionalNullableDateTime,
  })
  .strict();

export const updateTaskBodySchema = z
  .object({
    customerId: optionalNullableEntityId,
    enquiryId: optionalNullableEntityId,
    assigneeId: optionalNullableEntityId,
    title: z
      .string()
      .trim()
      .min(2, 'Task title must be at least 2 characters.')
      .max(200, 'Task title must be 200 characters or fewer.')
      .optional(),
    description: optionalNullableTrimmedString(5000, 'Description'),
    status: z.enum(TASK_STATUS_VALUES).optional(),
    priority: z.enum(TASK_PRIORITY_VALUES).optional(),
    dueAt: optionalNullableDateTime,
    archived: z.boolean().optional(),
  })
  .strict()
  .refine((data) => hasAtLeastOneDefinedField(data), {
    message: 'At least one task field must be provided for update.',
  });

export const taskListQuerySchema = z
  .object({
    ...paginationQueryFields,
    search: optionalSearchQuerySchema,
    status: z.enum(TASK_STATUS_VALUES).optional(),
    priority: z.enum(TASK_PRIORITY_VALUES).optional(),
    customerId: entityIdSchema.optional(),
    enquiryId: entityIdSchema.optional(),
    assigneeId: entityIdSchema.optional(),
    dueFrom: isoDateTimeQuerySchema.optional(),
    dueTo: isoDateTimeQuerySchema.optional(),
    overdue: optionalBooleanQuerySchema,
    archived: optionalBooleanQuerySchema,
    includeArchived: optionalBooleanQuerySchema,
    sortBy: z.enum(TASK_SORT_FIELDS).default('createdAt'),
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
    if (data.archived !== undefined && data.includeArchived !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['archived'],
        message: 'Specify either `archived` or `includeArchived`, not both.',
      });
    }
  });

export type CreateTaskInput = z.infer<typeof createTaskBodySchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskBodySchema>;
export type TaskListQuery = z.infer<typeof taskListQuerySchema>;
