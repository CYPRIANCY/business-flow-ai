import { EnquiryStatus } from '@prisma/client';
import { z } from 'zod';
import { currencyCodeSchema } from '../../config/constants.js';
import { nonNegativeMoneySchema } from '../../utils/monetary.js';
import { normalizedOptionalEmailSchema } from '../../utils/normalization.js';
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

export const ENQUIRY_STATUS_VALUES = [
  EnquiryStatus.NEW,
  EnquiryStatus.CONTACTED,
  EnquiryStatus.QUOTATION_SENT,
  EnquiryStatus.WON,
  EnquiryStatus.LOST,
  EnquiryStatus.ON_HOLD,
] as const;

export const ENQUIRY_SORT_FIELDS = [
  'receivedAt',
  'createdAt',
  'updatedAt',
  'estimatedValue',
  'title',
  'status',
] as const;

const MAX_DECIMAL_14_2 = '999999999999.99';
const MIN_LOST_REASON_LENGTH = 3;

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

const optionalNullableMoneySchema = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
  nonNegativeMoneySchema
    .refine(
      (decimal) => decimal.lessThanOrEqualTo(MAX_DECIMAL_14_2),
      `Estimated value must not exceed ${MAX_DECIMAL_14_2}.`
    )
    .nullable()
    .optional()
);

export const enquiryIdParamSchema = idParamSchema;

export const createEnquiryBodySchema = z
  .object({
    customerId: optionalNullableEntityId,
    prospectName: optionalNullableTrimmedString(160, 'Prospect name'),
    prospectPhone: optionalNullableTrimmedString(40, 'Prospect phone'),
    prospectEmail: normalizedOptionalEmailSchema,
    prospectCompany: optionalNullableTrimmedString(160, 'Prospect company'),
    title: z
      .string()
      .trim()
      .min(2, 'Enquiry title must be at least 2 characters.')
      .max(200, 'Enquiry title must be 200 characters or fewer.'),
    description: optionalNullableTrimmedString(5000, 'Description'),
    source: z
      .string()
      .trim()
      .min(1, 'Enquiry source is required.')
      .max(80, 'Enquiry source must be 80 characters or fewer.'),
    status: z.enum(ENQUIRY_STATUS_VALUES).optional().default(EnquiryStatus.NEW),
    estimatedValue: optionalNullableMoneySchema,
    currency: currencyCodeSchema.optional(),
    receivedAt: isoDateTimeQuerySchema.optional(),
    lostReason: optionalNullableTrimmedString(2000, 'Lost reason'),
  })
  .strict()
  .superRefine((data, ctx) => {
    const hasCustomer = Boolean(data.customerId);
    const hasProspectName =
      typeof data.prospectName === 'string' && data.prospectName.trim().length > 0;

    if (!hasCustomer && !hasProspectName) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['customerId'],
        message: 'Provide either an existing customerId or a non-empty prospectName.',
      });
    }

    if (data.status === EnquiryStatus.LOST) {
      const reason = data.lostReason?.trim() ?? '';
      if (reason.length < MIN_LOST_REASON_LENGTH) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['lostReason'],
          message: `A meaningful lost reason (at least ${MIN_LOST_REASON_LENGTH} characters) is required when status is LOST.`,
        });
      }
    }
  });

export const updateEnquiryBodySchema = z
  .object({
    customerId: optionalNullableEntityId,
    prospectName: optionalNullableTrimmedString(160, 'Prospect name'),
    prospectPhone: optionalNullableTrimmedString(40, 'Prospect phone'),
    prospectEmail: normalizedOptionalEmailSchema,
    prospectCompany: optionalNullableTrimmedString(160, 'Prospect company'),
    title: z
      .string()
      .trim()
      .min(2, 'Enquiry title must be at least 2 characters.')
      .max(200, 'Enquiry title must be 200 characters or fewer.')
      .optional(),
    description: optionalNullableTrimmedString(5000, 'Description'),
    source: z
      .string()
      .trim()
      .min(1, 'Enquiry source cannot be empty.')
      .max(80, 'Enquiry source must be 80 characters or fewer.')
      .optional(),
    status: z.enum(ENQUIRY_STATUS_VALUES).optional(),
    estimatedValue: optionalNullableMoneySchema,
    currency: currencyCodeSchema.optional(),
    receivedAt: isoDateTimeQuerySchema.optional(),
    lostReason: optionalNullableTrimmedString(2000, 'Lost reason'),
    archived: z.boolean().optional(),
  })
  .strict()
  .refine((data) => hasAtLeastOneDefinedField(data), {
    message: 'At least one enquiry field must be provided for update.',
  });

export const enquiryListQuerySchema = z
  .object({
    ...paginationQueryFields,
    search: optionalSearchQuerySchema,
    status: z.enum(ENQUIRY_STATUS_VALUES).optional(),
    source: z.preprocess(
      (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
      z.string().trim().min(1).max(80).optional()
    ),
    currency: currencyCodeSchema.optional(),
    customerId: entityIdSchema.optional(),
    from: isoDateTimeQuerySchema.optional(),
    to: isoDateTimeQuerySchema.optional(),
    archived: optionalBooleanQuerySchema,
    includeArchived: optionalBooleanQuerySchema,
    sortBy: z.enum(ENQUIRY_SORT_FIELDS).default('receivedAt'),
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
    if (data.archived !== undefined && data.includeArchived !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['archived'],
        message: 'Specify either `archived` or `includeArchived`, not both.',
      });
    }
  });

export const convertEnquiryToCustomerBodySchema = z.preprocess(
  (value) => (value === undefined ? {} : value),
  z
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
    })
    .strict()
);

export function isMeaningfulLostReason(value: string | null | undefined): boolean {
  return typeof value === 'string' && value.trim().length >= MIN_LOST_REASON_LENGTH;
}

export type CreateEnquiryInput = z.infer<typeof createEnquiryBodySchema>;
export type UpdateEnquiryInput = z.infer<typeof updateEnquiryBodySchema>;
export type EnquiryListQuery = z.infer<typeof enquiryListQuerySchema>;
export type ConvertEnquiryToCustomerInput = z.infer<
  typeof convertEnquiryToCustomerBodySchema
>;
