import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { ApiClientError } from '../../api/client';
import { listCustomers } from '../../api/customers.api';
import { listEnquiries } from '../../api/enquiries.api';
import {
  createFollowUp,
  getFollowUpById,
  listFollowUps,
  updateFollowUp,
  type FollowUpListResult,
} from '../../api/followUps.api';
import { crmKeys } from '../../api/queryKeys';
import { listTasks } from '../../api/tasks.api';
import type {
  CreateFollowUpPayload,
  FollowUpDto,
  FollowUpListParams,
  UpdateFollowUpPayload,
} from '../../types/domain';
import { useAuth } from '../auth/AuthContext';
import { isValidFollowUpId } from './followUps.schemas';

function shouldRetryFollowUpQuery(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiClientError && error.status >= 400 && error.status < 500) {
    return false;
  }
  return failureCount < 1;
}

function findCachedFollowUp(
  queryClient: QueryClient,
  id: string
): FollowUpDto | undefined {
  const detailCached = queryClient.getQueryData<FollowUpDto>(crmKeys.followUps.detail(id));
  if (detailCached) {
    return detailCached;
  }

  const listQueries = queryClient.getQueriesData<FollowUpListResult>({
    queryKey: crmKeys.followUps.lists(),
  });
  for (const [, data] of listQueries) {
    const match = data?.items.find((item) => item.id === id);
    if (match) {
      return match;
    }
  }

  return undefined;
}

function invalidateFollowUpRelatedQueries(
  queryClient: QueryClient,
  saved: FollowUpDto,
  previous?: FollowUpDto
) {
  void queryClient.invalidateQueries({ queryKey: crmKeys.followUps.lists() });

  const affectedEnquiryIds = new Set<string>();
  if (previous?.enquiryId) affectedEnquiryIds.add(previous.enquiryId);
  if (saved.enquiryId) affectedEnquiryIds.add(saved.enquiryId);

  if (affectedEnquiryIds.size > 0) {
    void queryClient.invalidateQueries({ queryKey: crmKeys.enquiries.lists() });
    for (const enquiryId of affectedEnquiryIds) {
      void queryClient.invalidateQueries({ queryKey: crmKeys.enquiries.detail(enquiryId) });
    }
  }

  const affectedCustomerIds = new Set<string>();
  if (previous?.customerId) affectedCustomerIds.add(previous.customerId);
  if (saved.customerId) affectedCustomerIds.add(saved.customerId);

  if (affectedCustomerIds.size > 0) {
    void queryClient.invalidateQueries({ queryKey: crmKeys.customers.lists() });
    for (const customerId of affectedCustomerIds) {
      void queryClient.invalidateQueries({ queryKey: crmKeys.customers.detail(customerId) });
    }
  }

  const affectedTaskIds = new Set<string>();
  if (previous?.taskId) affectedTaskIds.add(previous.taskId);
  if (saved.taskId) affectedTaskIds.add(saved.taskId);

  if (affectedTaskIds.size > 0) {
    void queryClient.invalidateQueries({ queryKey: crmKeys.tasks.lists() });
    for (const taskId of affectedTaskIds) {
      void queryClient.invalidateQueries({ queryKey: crmKeys.tasks.detail(taskId) });
    }
  }

  void queryClient.invalidateQueries({ queryKey: crmKeys.activity.all });
  void queryClient.invalidateQueries({ queryKey: crmKeys.dashboard });
}

export function useFollowUpsList(params: FollowUpListParams) {
  const { isAuthenticated } = useAuth();

  return useQuery({
    queryKey: crmKeys.followUps.list(params),
    queryFn: () => listFollowUps(params),
    enabled: isAuthenticated,
    placeholderData: keepPreviousData,
    retry: shouldRetryFollowUpQuery,
  });
}

export function useFollowUpDetail(id: string | undefined) {
  const { isAuthenticated } = useAuth();
  const validId = isValidFollowUpId(id);

  return useQuery({
    queryKey: crmKeys.followUps.detail(id ?? ''),
    queryFn: () => getFollowUpById(id!),
    enabled: isAuthenticated && validId,
    retry: shouldRetryFollowUpQuery,
  });
}

/**
 * Loads active workspace customers only (never archived) for new follow-up links.
 */
export function useActiveFollowUpCustomersOptions(enabled = true) {
  const { isAuthenticated } = useAuth();
  const params = {
    page: 1,
    pageSize: 100,
    sortBy: 'name' as const,
    sortOrder: 'asc' as const,
  };

  return useQuery({
    queryKey: crmKeys.customers.list(params),
    queryFn: async () => {
      const result = await listCustomers(params);
      return result.items.filter((customer) => customer.archivedAt === null);
    },
    enabled: isAuthenticated && enabled,
    retry: shouldRetryFollowUpQuery,
  });
}

/**
 * Loads active workspace enquiries only (never archived) for new follow-up links.
 */
export function useActiveFollowUpEnquiriesOptions(enabled = true) {
  const { isAuthenticated } = useAuth();
  const params = {
    page: 1,
    pageSize: 100,
    sortBy: 'receivedAt' as const,
    sortOrder: 'desc' as const,
  };

  return useQuery({
    queryKey: crmKeys.enquiries.list(params),
    queryFn: async () => {
      const result = await listEnquiries(params);
      return result.items.filter((enquiry) => enquiry.archivedAt === null);
    },
    enabled: isAuthenticated && enabled,
    retry: shouldRetryFollowUpQuery,
  });
}

/**
 * Loads active workspace tasks only (never archived) for new follow-up links.
 */
export function useActiveFollowUpTasksOptions(enabled = true) {
  const { isAuthenticated } = useAuth();
  const params = {
    page: 1,
    pageSize: 100,
    sortBy: 'createdAt' as const,
    sortOrder: 'desc' as const,
  };

  return useQuery({
    queryKey: crmKeys.tasks.list(params),
    queryFn: async () => {
      const result = await listTasks(params);
      return result.items.filter((task) => task.archivedAt === null);
    },
    enabled: isAuthenticated && enabled,
    retry: shouldRetryFollowUpQuery,
  });
}

/**
 * Loads customers (including archived) for list-page filter selection.
 */
export function useFollowUpFilterCustomerOptions() {
  const { isAuthenticated } = useAuth();
  const params = {
    page: 1,
    pageSize: 100,
    includeArchived: true,
    sortBy: 'name' as const,
    sortOrder: 'asc' as const,
  };

  return useQuery({
    queryKey: crmKeys.customers.list(params),
    queryFn: async () => {
      const result = await listCustomers(params);
      return result.items;
    },
    enabled: isAuthenticated,
    retry: shouldRetryFollowUpQuery,
  });
}

/**
 * Loads enquiries (including archived) for list-page filter selection.
 */
export function useFollowUpFilterEnquiryOptions() {
  const { isAuthenticated } = useAuth();
  const params = {
    page: 1,
    pageSize: 100,
    includeArchived: true,
    sortBy: 'receivedAt' as const,
    sortOrder: 'desc' as const,
  };

  return useQuery({
    queryKey: crmKeys.enquiries.list(params),
    queryFn: async () => {
      const result = await listEnquiries(params);
      return result.items;
    },
    enabled: isAuthenticated,
    retry: shouldRetryFollowUpQuery,
  });
}

/**
 * Loads tasks (including archived) for list-page filter selection.
 */
export function useFollowUpFilterTaskOptions() {
  const { isAuthenticated } = useAuth();
  const params = {
    page: 1,
    pageSize: 100,
    includeArchived: true,
    sortBy: 'createdAt' as const,
    sortOrder: 'desc' as const,
  };

  return useQuery({
    queryKey: crmKeys.tasks.list(params),
    queryFn: async () => {
      const result = await listTasks(params);
      return result.items;
    },
    enabled: isAuthenticated,
    retry: shouldRetryFollowUpQuery,
  });
}

export function useCreateFollowUp() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateFollowUpPayload) => createFollowUp(payload),
    onSuccess: (created: FollowUpDto) => {
      queryClient.setQueryData(crmKeys.followUps.detail(created.id), created);
      invalidateFollowUpRelatedQueries(queryClient, created);
    },
  });
}

export function useUpdateFollowUp() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateFollowUpPayload }) =>
      updateFollowUp(id, payload),
    onMutate: ({ id }) => ({
      previous: findCachedFollowUp(queryClient, id),
    }),
    onSuccess: (updated: FollowUpDto, _variables, context) => {
      queryClient.setQueryData(crmKeys.followUps.detail(updated.id), updated);
      void queryClient.invalidateQueries({ queryKey: crmKeys.followUps.detail(updated.id) });
      invalidateFollowUpRelatedQueries(queryClient, updated, context?.previous);
    },
  });
}
