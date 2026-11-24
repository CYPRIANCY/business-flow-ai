import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiClientError } from '../../api/client';
import {
  createCustomer,
  getCustomerById,
  listCustomers,
  updateCustomer,
} from '../../api/customers.api';
import { crmKeys } from '../../api/queryKeys';
import type {
  CreateCustomerPayload,
  CustomerDto,
  CustomerListParams,
  UpdateCustomerPayload,
} from '../../types/domain';
import { useAuth } from '../auth/AuthContext';
import { isValidCustomerId } from './customers.schemas';

function shouldRetryCustomerQuery(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiClientError && error.status >= 400 && error.status < 500) {
    return false;
  }
  return failureCount < 1;
}

export function useCustomersList(params: CustomerListParams) {
  const { isAuthenticated } = useAuth();

  return useQuery({
    queryKey: crmKeys.customers.list(params),
    queryFn: () => listCustomers(params),
    enabled: isAuthenticated,
    placeholderData: keepPreviousData,
    retry: shouldRetryCustomerQuery,
  });
}

export function useCustomerDetail(id: string | undefined) {
  const { isAuthenticated } = useAuth();
  const validId = isValidCustomerId(id);

  return useQuery({
    queryKey: crmKeys.customers.detail(id ?? ''),
    queryFn: () => getCustomerById(id!),
    enabled: isAuthenticated && validId,
    retry: shouldRetryCustomerQuery,
  });
}

export function useCreateCustomer() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateCustomerPayload) => createCustomer(payload),
    onSuccess: (created: CustomerDto) => {
      queryClient.setQueryData(crmKeys.customers.detail(created.id), created);
      void queryClient.invalidateQueries({ queryKey: crmKeys.customers.lists() });
      void queryClient.invalidateQueries({ queryKey: crmKeys.activity.all });
      void queryClient.invalidateQueries({ queryKey: crmKeys.dashboard });
    },
  });
}

export function useUpdateCustomer() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateCustomerPayload }) =>
      updateCustomer(id, payload),
    onSuccess: (updated: CustomerDto) => {
      queryClient.setQueryData(crmKeys.customers.detail(updated.id), updated);
      void queryClient.invalidateQueries({ queryKey: crmKeys.customers.lists() });
      void queryClient.invalidateQueries({ queryKey: crmKeys.customers.detail(updated.id) });
      void queryClient.invalidateQueries({ queryKey: crmKeys.activity.all });
      void queryClient.invalidateQueries({ queryKey: crmKeys.dashboard });
    },
  });
}
