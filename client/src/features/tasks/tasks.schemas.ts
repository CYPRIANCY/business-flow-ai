import { z } from 'zod';
import {
  TASK_PRIORITY_VALUES,
  TASK_STATUS_VALUES,
  type CreateTaskPayload,
  type SortOrder,
  type TaskDto,
  type TaskListParams,
  type TaskPriority,
  type TaskStatus,
  type UpdateTaskPayload,
} from '../../types/domain';
import {
  formatDateTimeLocalInput,
  parseDateTimeLocalToUtcIso,
} from '../../utils/formatters';

export const TASK_ENTITY_ID_REGEX = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

export function isValidTaskId(id: string | undefined | null): id is string {
  if (!id) return false;
  return TASK_ENTITY_ID_REGEX.test(id.trim());
}

export const TASK_STATUS_OPTIONS: Array<{ value: TaskStatus; label: string }> = [
  { value: 'OPEN', label: 'Open' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

export const TASK_PRIORITY_OPTIONS: Array<{ value: TaskPriority; label: string }> = [
  { value: 'LOW', label: 'Low' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HIGH', label: 'High' },
  { value: 'URGENT', label: 'Urgent' },
];

export type TaskArchiveFilter = 'active' | 'all' | 'archived';

export const TASK_ARCHIVE_FILTER_OPTIONS: Array<{
  value: TaskArchiveFilter;
  label: string;
}> = [
  { value: 'active', label: 'Active only' },
  { value: 'all', label: 'Include archived' },
  { value: 'archived', label: 'Archived only' },
];

export type TaskOverdueFilter = 'all' | 'overdue' | 'onTrack';

export const TASK_OVERDUE_FILTER_OPTIONS: Array<{
  value: TaskOverdueFilter;
  label: string;
}> = [
  { value: 'all', label: 'All due states' },
  { value: 'overdue', label: 'Overdue only' },
  { value: 'onTrack', label: 'Not overdue' },
];

export type TaskSortBy = NonNullable<TaskListParams['sortBy']>;

export interface TaskSortPreset {
  value: string;
  label: string;
  sortBy: TaskSortBy;
  sortOrder: SortOrder;
}

export const TASK_SORT_PRESETS: TaskSortPreset[] = [
  { value: 'createdAt:desc', label: 'Newest created', sortBy: 'createdAt', sortOrder: 'desc' },
  { value: 'dueAt:asc', label: 'Due date (soonest)', sortBy: 'dueAt', sortOrder: 'asc' },
  { value: 'dueAt:desc', label: 'Due date (latest)', sortBy: 'dueAt', sortOrder: 'desc' },
  { value: 'priority:desc', label: 'Priority (high–low)', sortBy: 'priority', sortOrder: 'desc' },
  { value: 'priority:asc', label: 'Priority (low–high)', sortBy: 'priority', sortOrder: 'asc' },
  { value: 'updatedAt:desc', label: 'Recently updated', sortBy: 'updatedAt', sortOrder: 'desc' },
  { value: 'status:asc', label: 'Status (A–Z)', sortBy: 'status', sortOrder: 'asc' },
  { value: 'title:asc', label: 'Title (A–Z)', sortBy: 'title', sortOrder: 'asc' },
];

export const TASK_PAGE_SIZE_OPTIONS = [10, 20, 50] as const;

export interface TaskEnquiryRelationshipInfo {
  id: string;
  customerId: string | null;
}

export function createTaskFormSchema(
  timezone = 'Africa/Lagos',
  resolveEnquiryInfo?: (enquiryId: string) => TaskEnquiryRelationshipInfo | null | undefined
) {
  return z
    .object({
      title: z
        .string()
        .trim()
        .min(2, 'Task title must be at least 2 characters.')
        .max(200, 'Task title must be 200 characters or fewer.'),
      description: z
        .string()
        .trim()
        .max(5000, 'Description must be 5000 characters or fewer.'),
      status: z.enum(TASK_STATUS_VALUES),
      priority: z.enum(TASK_PRIORITY_VALUES),
      dueAt: z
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
      customerId: z.string().trim(),
      enquiryId: z.string().trim(),
      assigneeId: z.string().trim(),
    })
    .superRefine((data, ctx) => {
      if (!data.enquiryId || !resolveEnquiryInfo) {
        return;
      }

      const selectedEnquiry = resolveEnquiryInfo(data.enquiryId);
      if (!selectedEnquiry) {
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
    });
}

export type TaskFormValues = z.infer<ReturnType<typeof createTaskFormSchema>>;

export function getDefaultTaskFormValues(
  task: TaskDto | null | undefined,
  timezone = 'Africa/Lagos'
): TaskFormValues {
  if (!task) {
    return {
      title: '',
      description: '',
      status: 'OPEN',
      priority: 'MEDIUM',
      dueAt: '',
      customerId: '',
      enquiryId: '',
      assigneeId: '',
    };
  }

  return {
    title: task.title,
    description: task.description ?? '',
    status: task.status,
    priority: task.priority,
    dueAt: formatDateTimeLocalInput(task.dueAt, timezone),
    customerId: task.customerId ?? '',
    enquiryId: task.enquiryId ?? '',
    assigneeId: task.assigneeId ?? '',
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

export function toCreateTaskPayload(
  values: TaskFormValues,
  timezone = 'Africa/Lagos'
): CreateTaskPayload {
  const description = normalizeOptionalText(values.description);
  const customerId = normalizeOptionalId(values.customerId);
  const enquiryId = normalizeOptionalId(values.enquiryId);
  const assigneeId = normalizeOptionalId(values.assigneeId);
  const dueAtIso = values.dueAt.trim()
    ? parseDateTimeLocalToUtcIso(values.dueAt, timezone)
    : null;

  return {
    title: values.title.trim(),
    ...(description !== null ? { description } : {}),
    status: values.status,
    priority: values.priority,
    ...(dueAtIso ? { dueAt: dueAtIso } : {}),
    ...(customerId !== null ? { customerId } : {}),
    ...(enquiryId !== null ? { enquiryId } : {}),
    ...(assigneeId !== null ? { assigneeId } : {}),
  };
}

export function toUpdateTaskPayload(
  values: TaskFormValues,
  existing: TaskDto,
  timezone = 'Africa/Lagos'
): UpdateTaskPayload | null {
  const payload: UpdateTaskPayload = {};

  const nextTitle = values.title.trim();
  if (nextTitle !== existing.title) {
    payload.title = nextTitle;
  }

  const nextDescription = normalizeOptionalText(values.description);
  if (nextDescription !== (existing.description ?? null)) {
    payload.description = nextDescription;
  }

  if (values.status !== existing.status) {
    payload.status = values.status;
  }

  if (values.priority !== existing.priority) {
    payload.priority = values.priority;
  }

  const initialLocalDueAt = formatDateTimeLocalInput(existing.dueAt, timezone);
  const nextLocalDueAt = values.dueAt.trim();
  if (nextLocalDueAt === '') {
    if (existing.dueAt !== null) {
      payload.dueAt = null;
    }
  } else if (nextLocalDueAt !== initialLocalDueAt) {
    const parsedIso = parseDateTimeLocalToUtcIso(nextLocalDueAt, timezone);
    if (parsedIso) {
      payload.dueAt = parsedIso;
    }
  }

  const nextEnquiryId = normalizeOptionalId(values.enquiryId);
  if (nextEnquiryId !== (existing.enquiryId ?? null)) {
    payload.enquiryId = nextEnquiryId;
  }

  const nextCustomerId = normalizeOptionalId(values.customerId);
  if (nextCustomerId !== (existing.customerId ?? null)) {
    payload.customerId = nextCustomerId;
  }

  const nextAssigneeId = normalizeOptionalId(values.assigneeId);
  if (nextAssigneeId !== (existing.assigneeId ?? null)) {
    payload.assigneeId = nextAssigneeId;
  }

  return Object.keys(payload).length > 0 ? payload : null;
}

export function isTaskOverdue(task: Pick<TaskDto, 'dueAt' | 'status' | 'archivedAt'>): boolean {
  if (!task.dueAt || task.archivedAt !== null) {
    return false;
  }
  if (task.status === 'COMPLETED' || task.status === 'CANCELLED') {
    return false;
  }
  const dueMs = new Date(task.dueAt).getTime();
  return !Number.isNaN(dueMs) && dueMs < Date.now();
}
