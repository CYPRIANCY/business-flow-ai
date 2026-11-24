import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiClientError } from '../../api/client';
import { listCustomers } from '../../api/customers.api';
import { listEnquiries } from '../../api/enquiries.api';
import { crmKeys } from '../../api/queryKeys';
import { createTask, getTaskById, listTasks, updateTask } from '../../api/tasks.api';
import type {
  CreateTaskPayload,
  TaskDto,
  TaskListParams,
  UpdateTaskPayload,
} from '../../types/domain';
import { useAuth } from '../auth/AuthContext';
import { isValidTaskId } from './tasks.schemas';

function shouldRetryTaskQuery(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiClientError && error.status >= 400 && error.status < 500) {
    return false;
  }
  return failureCount < 1;
}

export function useTasksList(params: TaskListParams) {
  const { isAuthenticated } = useAuth();

  return useQuery({
    queryKey: crmKeys.tasks.list(params),
    queryFn: () => listTasks(params),
    enabled: isAuthenticated,
    placeholderData: keepPreviousData,
    retry: shouldRetryTaskQuery,
  });
}

export function useTaskDetail(id: string | undefined) {
  const { isAuthenticated } = useAuth();
  const validId = isValidTaskId(id);

  return useQuery({
    queryKey: crmKeys.tasks.detail(id ?? ''),
    queryFn: () => getTaskById(id!),
    enabled: isAuthenticated && validId,
    retry: shouldRetryTaskQuery,
  });
}

/**
 * Loads active workspace customers only (never archived) for new task links.
 */
export function useActiveTaskCustomersOptions(enabled = true) {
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
    retry: shouldRetryTaskQuery,
  });
}

/**
 * Loads active workspace enquiries only (never archived) for new task links.
 */
export function useActiveTaskEnquiriesOptions(enabled = true) {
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
    retry: shouldRetryTaskQuery,
  });
}

/**
 * Loads customers (including archived) for list-page filter selection.
 */
export function useTaskFilterCustomerOptions() {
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
    retry: shouldRetryTaskQuery,
  });
}

/**
 * Loads enquiries (including archived) for list-page filter selection.
 */
export function useTaskFilterEnquiryOptions() {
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
    retry: shouldRetryTaskQuery,
  });
}

export function useCreateTask() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateTaskPayload) => createTask(payload),
    onSuccess: (created: TaskDto) => {
      queryClient.setQueryData(crmKeys.tasks.detail(created.id), created);
      void queryClient.invalidateQueries({ queryKey: crmKeys.tasks.lists() });
      void queryClient.invalidateQueries({ queryKey: crmKeys.activity.all });
      void queryClient.invalidateQueries({ queryKey: crmKeys.dashboard });
    },
  });
}

export function useUpdateTask() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateTaskPayload }) =>
      updateTask(id, payload),
    onSuccess: (updated: TaskDto) => {
      queryClient.setQueryData(crmKeys.tasks.detail(updated.id), updated);
      void queryClient.invalidateQueries({ queryKey: crmKeys.tasks.lists() });
      void queryClient.invalidateQueries({ queryKey: crmKeys.tasks.detail(updated.id) });
      void queryClient.invalidateQueries({ queryKey: crmKeys.activity.all });
      void queryClient.invalidateQueries({ queryKey: crmKeys.dashboard });
    },
  });
}
