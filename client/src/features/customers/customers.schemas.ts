import { z } from 'zod';
import type {
  CreateCustomerPayload,
  CustomerDto,
  CustomerListParams,
  SortOrder,
  UpdateCustomerPayload,
} from '../../types/domain';

export const CUSTOMER_ENTITY_ID_REGEX = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

export function isValidCustomerId(id: string | undefined | null): id is string {
  if (!id) return false;
  return CUSTOMER_ENTITY_ID_REGEX.test(id.trim());
}

export type CustomerArchiveFilter = 'active' | 'all' | 'archived';

export const CUSTOMER_ARCHIVE_FILTER_OPTIONS: Array<{
  value: CustomerArchiveFilter;
  label: string;
}> = [
  { value: 'active', label: 'Active only' },
  { value: 'all', label: 'Include archived' },
  { value: 'archived', label: 'Archived only' },
];

export type CustomerSortBy = NonNullable<CustomerListParams['sortBy']>;

export interface CustomerSortPreset {
  value: string;
  label: string;
  sortBy: CustomerSortBy;
  sortOrder: SortOrder;
}

export const CUSTOMER_SORT_PRESETS: CustomerSortPreset[] = [
  { value: 'createdAt:desc', label: 'Newest first', sortBy: 'createdAt', sortOrder: 'desc' },
  { value: 'createdAt:asc', label: 'Oldest first', sortBy: 'createdAt', sortOrder: 'asc' },
  { value: 'updatedAt:desc', label: 'Recently updated', sortBy: 'updatedAt', sortOrder: 'desc' },
  { value: 'name:asc', label: 'Name (A–Z)', sortBy: 'name', sortOrder: 'asc' },
  { value: 'name:desc', label: 'Name (Z–A)', sortBy: 'name', sortOrder: 'desc' },
];

export const CUSTOMER_PAGE_SIZE_OPTIONS = [10, 20, 50] as const;

export const customerFormSchema = z.object({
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
  email: z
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
      const emailCheck = z.string().email().safeParse(val);
      if (!emailCheck.success) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Please provide a valid email address.',
        });
      }
    }),
  companyName: z
    .string()
    .trim()
    .max(160, 'Company name must be 160 characters or fewer.'),
  notes: z
    .string()
    .trim()
    .max(5000, 'Notes must be 5000 characters or fewer.'),
});

export type CustomerFormValues = z.infer<typeof customerFormSchema>;

export function getDefaultCustomerFormValues(customer?: CustomerDto | null): CustomerFormValues {
  if (!customer) {
    return {
      name: '',
      phone: '',
      email: '',
      companyName: '',
      notes: '',
    };
  }

  return {
    name: customer.name,
    phone: customer.phone,
    email: customer.email ?? '',
    companyName: customer.companyName ?? '',
    notes: customer.notes ?? '',
  };
}

function normalizeOptionalEmailInput(value: string): string | null {
  const trimmed = value.trim().toLowerCase();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeOptionalTextInput(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function toCreateCustomerPayload(values: CustomerFormValues): CreateCustomerPayload {
  const email = normalizeOptionalEmailInput(values.email);
  const companyName = normalizeOptionalTextInput(values.companyName);
  const notes = normalizeOptionalTextInput(values.notes);

  return {
    name: values.name.trim(),
    phone: values.phone.trim(),
    ...(email !== null ? { email } : {}),
    ...(companyName !== null ? { companyName } : {}),
    ...(notes !== null ? { notes } : {}),
  };
}

export function toUpdateCustomerPayload(
  values: CustomerFormValues,
  existing: CustomerDto
): UpdateCustomerPayload | null {
  const nextName = values.name.trim();
  const nextPhone = values.phone.trim();
  const nextEmail = normalizeOptionalEmailInput(values.email);
  const nextCompanyName = normalizeOptionalTextInput(values.companyName);
  const nextNotes = normalizeOptionalTextInput(values.notes);

  const payload: UpdateCustomerPayload = {};

  if (nextName !== existing.name) {
    payload.name = nextName;
  }
  if (nextPhone !== existing.phone) {
    payload.phone = nextPhone;
  }
  if (nextEmail !== (existing.email ? existing.email.trim().toLowerCase() : null)) {
    payload.email = nextEmail;
  }
  if (nextCompanyName !== (existing.companyName ?? null)) {
    payload.companyName = nextCompanyName;
  }
  if (nextNotes !== (existing.notes ?? null)) {
    payload.notes = nextNotes;
  }

  return Object.keys(payload).length > 0 ? payload : null;
}
