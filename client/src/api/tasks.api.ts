import type {
  CreateTaskPayload,
  PaginatedResult,
  TaskDto,
  TaskListParams,
  UpdateTaskPayload,
} from '../types/domain';
import { apiRequest, buildQueryString } from './client';

export type TaskListResult = PaginatedResult<TaskDto>;

export function listTasks(params: TaskListParams = {}): Promise<TaskListResult> {
  const query = buildQueryString({
    page: params.page,
    pageSize: params.pageSize,
    search: params.search?.trim() || undefined,
    status: params.status,
    priority: params.priority,
    customerId: params.customerId,
    enquiryId: params.enquiryId,
    assigneeId: params.assigneeId,
    dueFrom: params.dueFrom,
    dueTo: params.dueTo,
    overdue: params.overdue,
    archived: params.archived,
    includeArchived: params.includeArchived,
    sortBy: params.sortBy,
    sortOrder: params.sortOrder,
  });

  return apiRequest<TaskListResult>(`/api/v1/tasks${query}`, {
    method: 'GET',
  });
}

export function getTaskById(id: string): Promise<TaskDto> {
  return apiRequest<TaskDto>(`/api/v1/tasks/${encodeURIComponent(id)}`, {
    method: 'GET',
  });
}

export function createTask(payload: CreateTaskPayload): Promise<TaskDto> {
  return apiRequest<TaskDto>('/api/v1/tasks', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateTask(id: string, payload: UpdateTaskPayload): Promise<TaskDto> {
  return apiRequest<TaskDto>(`/api/v1/tasks/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}
