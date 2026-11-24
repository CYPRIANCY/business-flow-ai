import type {
  CreateFollowUpPayload,
  FollowUpDto,
  FollowUpListParams,
  PaginatedResult,
  UpdateFollowUpPayload,
} from '../types/domain';
import { apiRequest, buildQueryString } from './client';

export type FollowUpListResult = PaginatedResult<FollowUpDto>;

export function listFollowUps(params: FollowUpListParams = {}): Promise<FollowUpListResult> {
  const query = buildQueryString({
    page: params.page,
    pageSize: params.pageSize,
    search: params.search?.trim() || undefined,
    status: params.status,
    customerId: params.customerId,
    enquiryId: params.enquiryId,
    taskId: params.taskId,
    dueFrom: params.dueFrom,
    dueTo: params.dueTo,
    overdue: params.overdue,
    sortBy: params.sortBy,
    sortOrder: params.sortOrder,
  });

  return apiRequest<FollowUpListResult>(`/api/v1/follow-ups${query}`, {
    method: 'GET',
  });
}

export function getFollowUpById(id: string): Promise<FollowUpDto> {
  return apiRequest<FollowUpDto>(`/api/v1/follow-ups/${encodeURIComponent(id)}`, {
    method: 'GET',
  });
}

export function createFollowUp(payload: CreateFollowUpPayload): Promise<FollowUpDto> {
  return apiRequest<FollowUpDto>('/api/v1/follow-ups', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateFollowUp(
  id: string,
  payload: UpdateFollowUpPayload
): Promise<FollowUpDto> {
  return apiRequest<FollowUpDto>(`/api/v1/follow-ups/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}
