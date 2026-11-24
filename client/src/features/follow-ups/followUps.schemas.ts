import { z } from 'zod';
import {
  FOLLOW_UP_STATUS_VALUES,
  type CreateFollowUpPayload,
  type FollowUpDto,
  type FollowUpListParams,
  type FollowUpStatus,
  type SortOrder,
  type UpdateFollowUpPayload,
} from '../../types/domain';
import {
  formatDateTimeLocalInput,
  parseDateTimeLocalToUtcIso,
} from '../../utils/formatters';

export const FOLLOW_UP_ENTITY_ID_REGEX = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

export function isValidFollowUpId(id: string | undefined | null): id is string {
  if (!id) return false;
  return FOLLOW_UP_ENTITY_ID_REGEX.test(id.trim());
}

export const FOLLOW_UP_STATUS_OPTIONS: Array<{ value: FollowUpStatus; label: string }> = [
  { value: 'PENDING', label: 'Pending' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

export type FollowUpOverdueFilter = 'all' | 'overdue' | 'onTrack';

export const FOLLOW_UP_OVERDUE_FILTER_OPTIONS: Array<{
  value: FollowUpOverdueFilter;
  label: string;
}> = [
  { value: 'all', label: 'All due states' },
  { value: 'overdue', label: 'Overdue only' },
  { value: 'onTrack', label: 'Not overdue' },
];

export type FollowUpSortBy = NonNullable<FollowUpListParams['sortBy']>;

export interface FollowUpSortPreset {
  value: string;
  label: string;
  sortBy: FollowUpSortBy;
  sortOrder: SortOrder;
}

export const FOLLOW_UP_SORT_PRESETS: FollowUpSortPreset[] = [
  { value: 'dueAt:asc', label: 'Due date (soonest)', sortBy: 'dueAt', sortOrder: 'asc' },
  { value: 'dueAt:desc', label: 'Due date (latest)', sortBy: 'dueAt', sortOrder: 'desc' },
  { value: 'createdAt:desc', label: 'Newest created', sortBy: 'createdAt', sortOrder: 'desc' },
  { value: 'updatedAt:desc', label: 'Recently updated', sortBy: 'updatedAt', sortOrder: 'desc' },
  { value: 'status:asc', label: 'Status (A–Z)', sortBy: 'status', sortOrder: 'asc' },
];

export const FOLLOW_UP_PAGE_SIZE_OPTIONS = [10, 20, 50] as const;

export interface FollowUpEnquiryRelationshipInfo {
  id: string;
  customerId: string | null;
  customerArchived?: boolean;
  isChangedFromExisting?: boolean;
}

export interface FollowUpTaskRelationshipInfo {
  id: string;
  customerId: string | null;
  enquiryId: string | null;
  customerArchived?: boolean;
  enquiryArchived?: boolean;
}

export function createFollowUpFormSchema(
  timezone = 'Africa/Lagos',
  resolveEnquiryInfo?: (enquiryId: string) => FollowUpEnquiryRelationshipInfo | null | undefined,
  resolveTaskInfo?: (taskId: string) => FollowUpTaskRelationshipInfo | null | undefined
) {
  return z
    .object({
      dueAt: z
        .string()
        .trim()
        .min(1, 'Scheduled date and time is required.')
        .superRefine((val, ctx) => {
          if (val === '') return;
          if (!parseDateTimeLocalToUtcIso(val, timezone)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: `Enter a valid date and time in ${timezone}.`,
            });
          }
        }),
      status: z.enum(FOLLOW_UP_STATUS_VALUES),
      notes: z
        .string()
        .trim()
        .max(5000, 'Notes must be 5000 characters or fewer.'),
      outcome: z
        .string()
        .trim()
        .max(5000, 'Outcome must be 5000 characters or fewer.'),
      customerId: z.string().trim(),
      enquiryId: z.string().trim(),
      taskId: z.string().trim(),
    })
    .superRefine((data, ctx) => {
      if (!data.customerId && !data.enquiryId && !data.taskId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['customerId'],
          message: 'A follow-up must be linked to at least one customer, enquiry, or task.',
        });
        return;
      }

      const selectedEnquiry =
        data.enquiryId && resolveEnquiryInfo ? resolveEnquiryInfo(data.enquiryId) : null;
      const selectedTask =
        data.taskId && resolveTaskInfo ? resolveTaskInfo(data.taskId) : null;

      if (selectedEnquiry) {
        if (selectedEnquiry.isChangedFromExisting && selectedEnquiry.customerArchived) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['enquiryId'],
            message:
              'This enquiry belongs to an archived customer and cannot be newly linked to a follow-up.',
          });
          return;
        }

        if (selectedEnquiry.customerId === null && data.customerId !== '') {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['customerId'],
            message:
              'The selected enquiry is a prospect enquiry without a customer, so customer must remain unlinked.',
          });
        } else if (
          selectedEnquiry.customerId !== null &&
          data.customerId !== selectedEnquiry.customerId
        ) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['customerId'],
            message:
              'Customer must match the customer linked to the selected enquiry.',
          });
        }
      }

      if (selectedTask) {
        if (data.enquiryId !== '') {
          if (selectedTask.enquiryId !== null && data.enquiryId !== selectedTask.enquiryId) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['enquiryId'],
              message:
                'The selected enquiry does not match the enquiry linked to the selected task.',
            });
          } else if (
            selectedTask.customerId !== null &&
            selectedEnquiry &&
            selectedEnquiry.customerId !== selectedTask.customerId
          ) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['enquiryId'],
              message:
                'The selected enquiry does not match the customer linked to the selected task.',
            });
          }
        }

        if (data.customerId !== '') {
          if (selectedTask.customerId !== null && data.customerId !== selectedTask.customerId) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['customerId'],
              message:
                'The selected customer does not match the customer linked to the selected task.',
            });
          } else if (selectedTask.customerId === null && selectedTask.enquiryId !== null) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              path: ['customerId'],
              message:
                'The selected task is linked to a prospect enquiry without a customer, so customer must remain unlinked.',
            });
          }
        }
      }
    });
}

export type FollowUpFormValues = z.infer<ReturnType<typeof createFollowUpFormSchema>>;

export function getDefaultFollowUpFormValues(
  followUp: FollowUpDto | null | undefined,
  timezone = 'Africa/Lagos'
): FollowUpFormValues {
  if (!followUp) {
    return {
      dueAt: '',
      status: 'PENDING',
      notes: '',
      outcome: '',
      customerId: '',
      enquiryId: '',
      taskId: '',
    };
  }

  return {
    dueAt: formatDateTimeLocalInput(followUp.dueAt, timezone),
    status: followUp.status,
    notes: followUp.notes ?? '',
    outcome: followUp.outcome ?? '',
    customerId: followUp.customerId ?? '',
    enquiryId: followUp.enquiryId ?? '',
    taskId: followUp.taskId ?? '',
  };
}

function normalizeOptionalText(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeOptionalId(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function toCreateFollowUpPayload(
  values: FollowUpFormValues,
  timezone = 'Africa/Lagos'
): CreateFollowUpPayload {
  const dueAtIso = parseDateTimeLocalToUtcIso(values.dueAt, timezone);
  if (!dueAtIso) {
    throw new Error(`Invalid due date/time for timezone ${timezone}.`);
  }

  const notes = normalizeOptionalText(values.notes);
  const outcome = normalizeOptionalText(values.outcome);
  const customerId = normalizeOptionalId(values.customerId);
  const enquiryId = normalizeOptionalId(values.enquiryId);
  const taskId = normalizeOptionalId(values.taskId);

  return {
    dueAt: dueAtIso,
    status: values.status,
    ...(notes !== null ? { notes } : {}),
    ...(outcome !== null ? { outcome } : {}),
    ...(customerId !== null ? { customerId } : {}),
    ...(enquiryId !== null ? { enquiryId } : {}),
    ...(taskId !== null ? { taskId } : {}),
  };
}

export function toUpdateFollowUpPayload(
  values: FollowUpFormValues,
  existing: FollowUpDto,
  timezone = 'Africa/Lagos'
): UpdateFollowUpPayload | null {
  const payload: UpdateFollowUpPayload = {};

  const initialLocalDueAt = formatDateTimeLocalInput(existing.dueAt, timezone);
  const nextLocalDueAt = values.dueAt.trim();
  if (nextLocalDueAt !== '' && nextLocalDueAt !== initialLocalDueAt) {
    const parsedIso = parseDateTimeLocalToUtcIso(nextLocalDueAt, timezone);
    if (parsedIso) {
      payload.dueAt = parsedIso;
    }
  }

  if (values.status !== existing.status) {
    payload.status = values.status;
  }

  const nextNotes = normalizeOptionalText(values.notes);
  if (nextNotes !== (existing.notes ?? null)) {
    payload.notes = nextNotes;
  }

  const nextOutcome = normalizeOptionalText(values.outcome);
  if (nextOutcome !== (existing.outcome ?? null)) {
    payload.outcome = nextOutcome;
  }

  const nextTaskId = normalizeOptionalId(values.taskId);
  if (nextTaskId !== (existing.taskId ?? null)) {
    payload.taskId = nextTaskId;
  }

  const nextEnquiryId = normalizeOptionalId(values.enquiryId);
  if (nextEnquiryId !== (existing.enquiryId ?? null)) {
    payload.enquiryId = nextEnquiryId;
  }

  const nextCustomerId = normalizeOptionalId(values.customerId);
  if (nextCustomerId !== (existing.customerId ?? null)) {
    payload.customerId = nextCustomerId;
  }

  return Object.keys(payload).length > 0 ? payload : null;
}

export function isFollowUpOverdue(
  followUp: Pick<FollowUpDto, 'dueAt' | 'status'>
): boolean {
  if (followUp.status !== 'PENDING') {
    return false;
  }
  const dueMs = new Date(followUp.dueAt).getTime();
  return !Number.isNaN(dueMs) && dueMs < Date.now();
}

export function getFollowUpPrimaryLabel(followUp: FollowUpDto): string {
  if (followUp.enquiry) {
    return `Enquiry: ${followUp.enquiry.title}`;
  }
  if (followUp.task) {
    return `Task: ${followUp.task.title}`;
  }
  if (followUp.customer) {
    return `Customer: ${followUp.customer.name}`;
  }
  return 'Follow-up';
}
