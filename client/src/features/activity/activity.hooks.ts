import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { listActivity } from '../../api/activity.api';
import { ApiClientError } from '../../api/client';
import { crmKeys } from '../../api/queryKeys';
import type { ActivityListParams } from '../../types/domain';
import { useAuth } from '../auth/AuthContext';

function shouldRetryActivityQuery(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiClientError && error.status >= 400 && error.status < 500) {
    return false;
  }
  return failureCount < 1;
}

export interface UseActivityListOptions {
  enabled?: boolean;
}

export function useActivityList(
  params: ActivityListParams,
  options: UseActivityListOptions = {}
) {
  const { isAuthenticated } = useAuth();
  const isEnabled = isAuthenticated && (options.enabled ?? true);

  return useQuery({
    queryKey: crmKeys.activity.list(params),
    queryFn: () => listActivity(params),
    enabled: isEnabled,
    placeholderData: keepPreviousData,
    retry: shouldRetryActivityQuery,
  });
}
