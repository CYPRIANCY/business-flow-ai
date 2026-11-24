import type {
  ActivityEventDto,
  ActivityListParams,
  PaginatedResult,
} from '../types/domain';
import { apiRequest, buildQueryString } from './client';

export type ActivityListResult = PaginatedResult<ActivityEventDto>;

export function listActivity(params: ActivityListParams = {}): Promise<ActivityListResult> {
  const query = buildQueryString({
    page: params.page,
    pageSize: params.pageSize,
    entityType: params.entityType,
    entityId: params.entityId,
    action: params.action?.trim() || undefined,
    actorId: params.actorId,
    search: params.search?.trim() || undefined,
    from: params.from,
    to: params.to,
    sortOrder: params.sortOrder,
  });

  return apiRequest<ActivityListResult>(`/api/v1/activity${query}`, {
    method: 'GET',
  });
}
