import { z } from 'zod';
import { normalizedOptionalEmailSchema } from '../../utils/normalization.js';
import { paginationQueryFields } from '../../utils/pagination.js';
import {
  hasAtLeastOneDefinedField,
  idParamSchema,
  optionalBooleanQuerySchema,
  optionalSearchQuerySchema,
  sortOrderSchema,
} from '../../utils/validation.js';

export const CUSTOMER_SORT_FIELDS = ['createdAt', 'updatedAt', 'name'] as const;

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

export const customerIdParamSchema = idParamSchema;

export const createCustomerBodySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Customer name must be at least 2 characters.')
      .max(160, 'Customer name must be 160 characters or fewer.'),
    phone: z
      .string()
      .trim()
      .min(3, 'Phone number must be at least 3 characters.')
      .max(40, 'Phone number must be 40 characters or fewer.'),
    email: normalizedOptionalEmailSchema,
    companyName: optionalNullableTrimmedString(160, 'Company name'),
    notes: optionalNullableTrimmedString(5000, 'Notes'),
  })
  .strict();

export const updateCustomerBodySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Customer name must be at least 2 characters.')
      .max(160, 'Customer name must be 160 characters or fewer.')
      .optional(),
    phone: z
      .string()
      .trim()
      .min(3, 'Phone number must be at least 3 characters.')
      .max(40, 'Phone number must be 40 characters or fewer.')
      .optional(),
    email: normalizedOptionalEmailSchema,
    companyName: optionalNullableTrimmedString(160, 'Company name'),
    notes: optionalNullableTrimmedString(5000, 'Notes'),
    archived: z.boolean().optional(),
  })
  .strict()
  .refine((data) => hasAtLeastOneDefinedField(data), {
    message: 'At least one customer field must be provided for update.',
  });

export const customerListQuerySchema = z
  .object({
    ...paginationQueryFields,
    search: optionalSearchQuerySchema,
    archived: optionalBooleanQuerySchema,
    includeArchived: optionalBooleanQuerySchema,
    sortBy: z.enum(CUSTOMER_SORT_FIELDS).default('createdAt'),
    sortOrder: sortOrderSchema,
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.archived !== undefined && data.includeArchived !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['archived'],
        message: 'Specify either `archived` or `includeArchived`, not both.',
      });
    }
  });

export type CreateCustomerInput = z.infer<typeof createCustomerBodySchema>;
export type UpdateCustomerInput = z.infer<typeof updateCustomerBodySchema>;
export type CustomerListQuery = z.infer<typeof customerListQuerySchema>;
