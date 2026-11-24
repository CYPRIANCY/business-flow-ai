import type { StatusBadgeValue } from '../../components';
import type { ActivityEntityType, SortOrder } from '../../types/domain';
import { parseDateTimeLocalToUtcIso } from '../../utils/formatters';

export const ACTIVITY_ENTITY_ID_REGEX = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const CALENDAR_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidActivityEntityId(id: string | undefined | null): id is string {
  if (!id) return false;
  return ACTIVITY_ENTITY_ID_REGEX.test(id.trim());
}

export function isValidCalendarDateString(value: string | undefined | null): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  const match = CALENDAR_DATE_REGEX.exec(trimmed);
  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    !Number.isNaN(probe.getTime()) &&
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

export function toWorkspaceDayStartIso(
  dateStr: string | undefined | null,
  timezone = 'Africa/Lagos'
): string | null {
  if (!isValidCalendarDateString(dateStr)) return null;
  return parseDateTimeLocalToUtcIso(`${dateStr.trim()}T00:00:00`, timezone);
}

export function toWorkspaceDayEndIso(
  dateStr: string | undefined | null,
  timezone = 'Africa/Lagos'
): string | null {
  if (!isValidCalendarDateString(dateStr)) return null;
  const secondIso = parseDateTimeLocalToUtcIso(`${dateStr.trim()}T23:59:59`, timezone);
  if (!secondIso) return null;
  return new Date(new Date(secondIso).getTime() + 999).toISOString();
}

export const ACTIVITY_PAGE_SIZE_OPTIONS = [10, 20, 50] as const;

export const ACTIVITY_SORT_OPTIONS: Array<{ value: SortOrder; label: string }> = [
  { value: 'desc', label: 'Newest first' },
  { value: 'asc', label: 'Oldest first' },
];

export const ACTIVITY_ENTITY_TYPE_LABELS: Record<ActivityEntityType, string> = {
  BUSINESS: 'Workspace',
  CUSTOMER: 'Customer',
  ENQUIRY: 'Enquiry',
  TASK: 'Task',
  FOLLOW_UP: 'Follow-up',
};

export const ACTIVITY_ENTITY_TYPE_OPTIONS: Array<{
  value: ActivityEntityType;
  label: string;
}> = [
  { value: 'BUSINESS', label: 'Workspace' },
  { value: 'CUSTOMER', label: 'Customers' },
  { value: 'ENQUIRY', label: 'Enquiries' },
  { value: 'TASK', label: 'Tasks' },
  { value: 'FOLLOW_UP', label: 'Follow-ups' },
];

export interface ActivityActionMeta {
  value: string;
  label: string;
  entityType: ActivityEntityType;
  tone: StatusBadgeValue;
}

export const ACTIVITY_ACTION_OPTIONS: ActivityActionMeta[] = [
  {
    value: 'WORKSPACE_CREATED',
    label: 'Workspace created',
    entityType: 'BUSINESS',
    tone: 'ACTIVE',
  },
  {
    value: 'CUSTOMER_CREATED',
    label: 'Customer added',
    entityType: 'CUSTOMER',
    tone: 'SUCCESS',
  },
  {
    value: 'CUSTOMER_UPDATED',
    label: 'Customer updated',
    entityType: 'CUSTOMER',
    tone: 'INFO',
  },
  {
    value: 'CUSTOMER_ARCHIVED',
    label: 'Customer archived',
    entityType: 'CUSTOMER',
    tone: 'ARCHIVED',
  },
  {
    value: 'CUSTOMER_UNARCHIVED',
    label: 'Customer restored',
    entityType: 'CUSTOMER',
    tone: 'SUCCESS',
  },
  {
    value: 'ENQUIRY_CREATED',
    label: 'Enquiry logged',
    entityType: 'ENQUIRY',
    tone: 'SUCCESS',
  },
  {
    value: 'ENQUIRY_UPDATED',
    label: 'Enquiry updated',
    entityType: 'ENQUIRY',
    tone: 'INFO',
  },
  {
    value: 'ENQUIRY_ARCHIVED',
    label: 'Enquiry archived',
    entityType: 'ENQUIRY',
    tone: 'ARCHIVED',
  },
  {
    value: 'ENQUIRY_UNARCHIVED',
    label: 'Enquiry restored',
    entityType: 'ENQUIRY',
    tone: 'SUCCESS',
  },
  {
    value: 'TASK_CREATED',
    label: 'Task created',
    entityType: 'TASK',
    tone: 'SUCCESS',
  },
  {
    value: 'TASK_UPDATED',
    label: 'Task updated',
    entityType: 'TASK',
    tone: 'INFO',
  },
  {
    value: 'TASK_ARCHIVED',
    label: 'Task archived',
    entityType: 'TASK',
    tone: 'ARCHIVED',
  },
  {
    value: 'TASK_UNARCHIVED',
    label: 'Task restored',
    entityType: 'TASK',
    tone: 'SUCCESS',
  },
  {
    value: 'FOLLOW_UP_CREATED',
    label: 'Follow-up scheduled',
    entityType: 'FOLLOW_UP',
    tone: 'SUCCESS',
  },
  {
    value: 'FOLLOW_UP_UPDATED',
    label: 'Follow-up updated',
    entityType: 'FOLLOW_UP',
    tone: 'INFO',
  },
  {
    value: 'FOLLOW_UP_COMPLETED',
    label: 'Follow-up completed',
    entityType: 'FOLLOW_UP',
    tone: 'COMPLETED',
  },
  {
    value: 'FOLLOW_UP_CANCELLED',
    label: 'Follow-up cancelled',
    entityType: 'FOLLOW_UP',
    tone: 'CANCELLED',
  },
];

const ACTION_LOOKUP = new Map<string, ActivityActionMeta>(
  ACTIVITY_ACTION_OPTIONS.map((item) => [item.value.toUpperCase(), item])
);

export function formatActivityActionLabel(action: string): string {
  const normalized = action.trim().toUpperCase();
  const known = ACTION_LOOKUP.get(normalized);
  if (known) {
    return known.label;
  }

  return action
    .trim()
    .toLowerCase()
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function getActivityActionTone(action: string): StatusBadgeValue {
  const normalized = action.trim().toUpperCase();
  const known = ACTION_LOOKUP.get(normalized);
  if (known) {
    return known.tone;
  }

  if (normalized.endsWith('_ARCHIVED')) return 'ARCHIVED';
  if (normalized.endsWith('_CANCELLED')) return 'CANCELLED';
  if (normalized.endsWith('_COMPLETED') || normalized.endsWith('_CREATED') || normalized.endsWith('_UNARCHIVED')) {
    return 'SUCCESS';
  }
  return 'INFO';
}

export interface ActivityEntityLink {
  to: string;
  label: string;
}

/**
 * Resolves a validated navigation destination strictly from entityType + entityId.
 * Never constructs URLs from untrusted metadata fields.
 */
export function resolveActivityEntityRoute(
  entityType: ActivityEntityType,
  entityId: string | null | undefined
): ActivityEntityLink | null {
  if (entityType === 'BUSINESS') {
    return null;
  }

  if (!isValidActivityEntityId(entityId)) {
    return null;
  }

  const safeId = encodeURIComponent(entityId.trim());

  switch (entityType) {
    case 'CUSTOMER':
      return { to: `/workspace/customers/${safeId}`, label: 'View customer' };
    case 'ENQUIRY':
      return { to: `/workspace/enquiries/${safeId}`, label: 'View enquiry' };
    case 'TASK':
      return { to: `/workspace/tasks/${safeId}`, label: 'View task' };
    case 'FOLLOW_UP':
      return { to: `/workspace/follow-ups/${safeId}`, label: 'View follow-up' };
    default:
      return null;
  }
}
