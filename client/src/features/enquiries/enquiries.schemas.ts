import { z } from 'zod';
import {
  ENQUIRY_STATUS_VALUES,
  SUPPORTED_CURRENCIES,
  type CreateEnquiryPayload,
  type CurrencyCode,
  type EnquiryDto,
  type EnquiryListParams,
  type EnquiryStatus,
  type SortOrder,
  type UpdateEnquiryPayload,
} from '../../types/domain';
import {
  formatDateTimeLocalInput,
  parseDateTimeLocalToUtcIso,
} from '../../utils/formatters';

export const ENQUIRY_ENTITY_ID_REGEX = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
export const MONEY_DECIMAL_REGEX = /^\d+(\.\d{1,2})?$/;
export const MAX_DECIMAL_14_2_INTEGER_DIGITS = 12; // 999,999,999,999.99
export const MIN_LOST_REASON_LENGTH = 3;

export function isValidEnquiryId(id: string | undefined | null): id is string {
  if (!id) return false;
  return ENQUIRY_ENTITY_ID_REGEX.test(id.trim());
}

export const AGENCY_ENQUIRY_SOURCES = [
  'WhatsApp',
  'Instagram',
  'Referral',
  'Website',
  'LinkedIn',
  'Phone Call',
  'Email',
  'Walk-in / Event',
  'Other',
] as const;

export const ENQUIRY_STATUS_OPTIONS: Array<{ value: EnquiryStatus; label: string }> = [
  { value: 'NEW', label: 'New' },
  { value: 'CONTACTED', label: 'Contacted' },
  { value: 'QUOTATION_SENT', label: 'Quotation Sent' },
  { value: 'WON', label: 'Won' },
  { value: 'LOST', label: 'Lost' },
  { value: 'ON_HOLD', label: 'On Hold' },
];

export type EnquiryArchiveFilter = 'active' | 'all' | 'archived';

export const ENQUIRY_ARCHIVE_FILTER_OPTIONS: Array<{
  value: EnquiryArchiveFilter;
  label: string;
}> = [
  { value: 'active', label: 'Active only' },
  { value: 'all', label: 'Include archived' },
  { value: 'archived', label: 'Archived only' },
];

export type EnquirySortBy = NonNullable<EnquiryListParams['sortBy']>;

export interface EnquirySortPreset {
  value: string;
  label: string;
  sortBy: EnquirySortBy;
  sortOrder: SortOrder;
}

export const ENQUIRY_SORT_PRESETS: EnquirySortPreset[] = [
  { value: 'receivedAt:desc', label: 'Received (newest)', sortBy: 'receivedAt', sortOrder: 'desc' },
  { value: 'receivedAt:asc', label: 'Received (oldest)', sortBy: 'receivedAt', sortOrder: 'asc' },
  { value: 'updatedAt:desc', label: 'Recently updated', sortBy: 'updatedAt', sortOrder: 'desc' },
  {
    value: 'estimatedValue:desc',
    label: 'Estimated value (high–low)',
    sortBy: 'estimatedValue',
    sortOrder: 'desc',
  },
  {
    value: 'estimatedValue:asc',
    label: 'Estimated value (low–high)',
    sortBy: 'estimatedValue',
    sortOrder: 'asc',
  },
  { value: 'title:asc', label: 'Title (A–Z)', sortBy: 'title', sortOrder: 'asc' },
  { value: 'status:asc', label: 'Status (A–Z)', sortBy: 'status', sortOrder: 'asc' },
];

export const ENQUIRY_PAGE_SIZE_OPTIONS = [10, 20, 50] as const;

export type EnquiryLinkMode = 'customer' | 'prospect';

function isWithinMaxMoney14_2(trimmedValue: string): boolean {
  if (!MONEY_DECIMAL_REGEX.test(trimmedValue)) {
    return false;
  }
  const [integerPart] = trimmedValue.split('.');
  const normalizedInt = integerPart.replace(/^0+(?=\d)/, '');
  return normalizedInt.length <= MAX_DECIMAL_14_2_INTEGER_DIGITS;
}

export function createEnquiryFormSchema(timezone = 'Africa/Lagos') {
  return z
    .object({
      linkMode: z.enum(['customer', 'prospect']),
      customerId: z.string().trim(),
      prospectName: z
        .string()
        .trim()
        .max(160, 'Prospect name must be 160 characters or fewer.'),
      prospectPhone: z
        .string()
        .trim()
        .max(40, 'Prospect phone must be 40 characters or fewer.'),
      prospectEmail: z
        .string()
        .trim()
        .superRefine((val, ctx) => {
          if (val === '') return;
          if (val.length > 255) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: 'Email address must be 255 characters or fewer.',
            });
            return;
          }
          if (!z.string().email().safeParse(val).success) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: 'Please provide a valid email address.',
            });
          }
        }),
      prospectCompany: z
        .string()
        .trim()
        .max(160, 'Prospect company must be 160 characters or fewer.'),
      title: z
        .string()
        .trim()
        .min(2, 'Enquiry title must be at least 2 characters.')
        .max(200, 'Enquiry title must be 200 characters or fewer.'),
      description: z
        .string()
        .trim()
        .max(5000, 'Description must be 5000 characters or fewer.'),
      source: z
        .string()
        .trim()
        .min(1, 'Enquiry source is required.')
        .max(80, 'Enquiry source must be 80 characters or fewer.'),
      status: z.enum(ENQUIRY_STATUS_VALUES),
      estimatedValue: z
        .string()
        .trim()
        .superRefine((val, ctx) => {
          if (val === '') return;
          if (!MONEY_DECIMAL_REGEX.test(val)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: 'Enter a non-negative amount with up to 2 decimal places.',
            });
            return;
          }
          if (!isWithinMaxMoney14_2(val)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: 'Estimated value must not exceed 999999999999.99.',
            });
          }
        }),
      currency: z.enum(SUPPORTED_CURRENCIES),
      receivedAt: z
        .string()
        .trim()
        .superRefine((val, ctx) => {
          if (val === '') return;
          if (!parseDateTimeLocalToUtcIso(val, timezone)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: `Enter a valid date and time in ${timezone}.`,
            });
          }
        }),
      lostReason: z
        .string()
        .trim()
        .max(2000, 'Lost reason must be 2000 characters or fewer.'),
    })
    .superRefine((data, ctx) => {
      if (data.linkMode === 'customer') {
        if (!data.customerId) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['customerId'],
            message: 'Please select an active customer or switch to Prospect enquiry.',
          });
        }
      } else if (data.prospectName.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['prospectName'],
          message: 'Prospect name is required when no customer is linked.',
        });
      }

      if (data.status === 'LOST' && data.lostReason.trim().length < MIN_LOST_REASON_LENGTH) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['lostReason'],
          message: `A meaningful lost reason (at least ${MIN_LOST_REASON_LENGTH} characters) is required when status is LOST.`,
        });
      }
    });
}

export type EnquiryFormValues = z.infer<ReturnType<typeof createEnquiryFormSchema>>;

export function getDefaultEnquiryFormValues(
  enquiry: EnquiryDto | null | undefined,
  defaultCurrency: CurrencyCode,
  timezone = 'Africa/Lagos'
): EnquiryFormValues {
  if (!enquiry) {
    return {
      linkMode: 'customer',
      customerId: '',
      prospectName: '',
      prospectPhone: '',
      prospectEmail: '',
      prospectCompany: '',
      title: '',
      description: '',
      source: '',
      status: 'NEW',
      estimatedValue: '',
      currency: defaultCurrency,
      receivedAt: '',
      lostReason: '',
    };
  }

  return {
    linkMode: enquiry.customerId ? 'customer' : 'prospect',
    customerId: enquiry.customerId ?? '',
    prospectName: enquiry.prospectName ?? '',
    prospectPhone: enquiry.prospectPhone ?? '',
    prospectEmail: enquiry.prospectEmail ?? '',
    prospectCompany: enquiry.prospectCompany ?? '',
    title: enquiry.title,
    description: enquiry.description ?? '',
    source: enquiry.source,
    status: enquiry.status,
    estimatedValue: enquiry.estimatedValue ?? '',
    currency: enquiry.currency,
    receivedAt: formatDateTimeLocalInput(enquiry.receivedAt, timezone),
    lostReason: enquiry.lostReason ?? '',
  };
}

function normalizeOptionalText(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeOptionalEmail(value: string): string | null {
  const trimmed = value.trim().toLowerCase();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeDecimalMoneyString(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const [rawInt, rawDec = ''] = trimmed.split('.');
  const normalizedInt = rawInt.replace(/^0+(?=\d)/, '');
  const normalizedDec = rawDec.padEnd(2, '0').slice(0, 2);
  return `${normalizedInt}.${normalizedDec}`;
}

export function toCreateEnquiryPayload(
  values: EnquiryFormValues,
  timezone = 'Africa/Lagos'
): CreateEnquiryPayload {
  const isCustomer = values.linkMode === 'customer';
  const description = normalizeOptionalText(values.description);
  const estimatedValue = values.estimatedValue.trim();
  const receivedAtIso = values.receivedAt.trim()
    ? parseDateTimeLocalToUtcIso(values.receivedAt, timezone)
    : null;
  const lostReason = normalizeOptionalText(values.lostReason);

  const prospectName = !isCustomer ? normalizeOptionalText(values.prospectName) : null;
  const prospectPhone = !isCustomer ? normalizeOptionalText(values.prospectPhone) : null;
  const prospectEmail = !isCustomer ? normalizeOptionalEmail(values.prospectEmail) : null;
  const prospectCompany = !isCustomer ? normalizeOptionalText(values.prospectCompany) : null;

  return {
    ...(isCustomer ? { customerId: values.customerId } : {}),
    ...(prospectName !== null ? { prospectName } : {}),
    ...(prospectPhone !== null ? { prospectPhone } : {}),
    ...(prospectEmail !== null ? { prospectEmail } : {}),
    ...(prospectCompany !== null ? { prospectCompany } : {}),
    title: values.title.trim(),
    ...(description !== null ? { description } : {}),
    source: values.source.trim(),
    status: values.status,
    ...(estimatedValue ? { estimatedValue } : {}),
    currency: values.currency,
    ...(receivedAtIso ? { receivedAt: receivedAtIso } : {}),
    ...(lostReason !== null ? { lostReason } : {}),
  };
}

export function toUpdateEnquiryPayload(
  values: EnquiryFormValues,
  existing: EnquiryDto,
  timezone = 'Africa/Lagos'
): UpdateEnquiryPayload | null {
  const payload: UpdateEnquiryPayload = {};
  const isCustomer = values.linkMode === 'customer';

  const nextCustomerId = isCustomer ? values.customerId || null : null;
  if (nextCustomerId !== existing.customerId) {
    payload.customerId = nextCustomerId;
  }

  if (!isCustomer) {
    const nextProspectName = normalizeOptionalText(values.prospectName);
    const nextProspectPhone = normalizeOptionalText(values.prospectPhone);
    const nextProspectEmail = normalizeOptionalEmail(values.prospectEmail);
    const nextProspectCompany = normalizeOptionalText(values.prospectCompany);

    if (nextProspectName !== (existing.prospectName ?? null)) {
      payload.prospectName = nextProspectName;
    }
    if (nextProspectPhone !== (existing.prospectPhone ?? null)) {
      payload.prospectPhone = nextProspectPhone;
    }
    if (
      nextProspectEmail !==
      (existing.prospectEmail ? existing.prospectEmail.trim().toLowerCase() : null)
    ) {
      payload.prospectEmail = nextProspectEmail;
    }
    if (nextProspectCompany !== (existing.prospectCompany ?? null)) {
      payload.prospectCompany = nextProspectCompany;
    }
  } else if (!existing.customerId && nextCustomerId) {
    // Switched from prospect enquiry to an active linked customer: clear stale prospect fields
    if (existing.prospectName !== null) payload.prospectName = null;
    if (existing.prospectPhone !== null) payload.prospectPhone = null;
    if (existing.prospectEmail !== null) payload.prospectEmail = null;
    if (existing.prospectCompany !== null) payload.prospectCompany = null;
  }

  const nextTitle = values.title.trim();
  if (nextTitle !== existing.title) {
    payload.title = nextTitle;
  }

  const nextDescription = normalizeOptionalText(values.description);
  if (nextDescription !== (existing.description ?? null)) {
    payload.description = nextDescription;
  }

  const nextSource = values.source.trim();
  if (nextSource !== existing.source) {
    payload.source = nextSource;
  }

  if (values.status !== existing.status) {
    payload.status = values.status;
  }

  const rawEstimated = values.estimatedValue.trim();
  const nextNormalizedMoney = normalizeDecimalMoneyString(rawEstimated);
  const existingNormalizedMoney = normalizeDecimalMoneyString(existing.estimatedValue);
  if (nextNormalizedMoney !== existingNormalizedMoney) {
    payload.estimatedValue = rawEstimated ? rawEstimated : null;
  }

  if (values.currency !== existing.currency) {
    payload.currency = values.currency;
  }

  const initialLocalReceived = formatDateTimeLocalInput(existing.receivedAt, timezone);
  if (values.receivedAt.trim() !== initialLocalReceived && values.receivedAt.trim() !== '') {
    const parsedIso = parseDateTimeLocalToUtcIso(values.receivedAt, timezone);
    if (parsedIso) {
      payload.receivedAt = parsedIso;
    }
  }

  const nextLostReason = normalizeOptionalText(values.lostReason);
  if (nextLostReason !== (existing.lostReason ?? null)) {
    payload.lostReason = nextLostReason;
  }

  return Object.keys(payload).length > 0 ? payload : null;
}
