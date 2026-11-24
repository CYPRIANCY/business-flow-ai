import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiClientError } from '../../api/client';
import { listCustomers } from '../../api/customers.api';
import {
  createEnquiry,
  getEnquiryById,
  listEnquiries,
  updateEnquiry,
} from '../../api/enquiries.api';
import { crmKeys } from '../../api/queryKeys';
import type {
  CreateEnquiryPayload,
  EnquiryDto,
  EnquiryListParams,
  UpdateEnquiryPayload,
} from '../../types/domain';
import { useAuth } from '../auth/AuthContext';
import { isValidEnquiryId } from './enquiries.schemas';

function shouldRetryEnquiryQuery(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiClientError && error.status >= 400 && error.status < 500) {
    return false;
  }
  return failureCount < 1;
}

export function useEnquiriesList(params: EnquiryListParams) {
  const { isAuthenticated } = useAuth();

  return useQuery({
    queryKey: crmKeys.enquiries.list(params),
    queryFn: () => listEnquiries(params),
    enabled: isAuthenticated,
    placeholderData: keepPreviousData,
    retry: shouldRetryEnquiryQuery,
  });
}

export function useEnquiryDetail(id: string | undefined) {
  const { isAuthenticated } = useAuth();
  const validId = isValidEnquiryId(id);

  return useQuery({
    queryKey: crmKeys.enquiries.detail(id ?? ''),
    queryFn: () => getEnquiryById(id!),
    enabled: isAuthenticated && validId,
    retry: shouldRetryEnquiryQuery,
  });
}

/**
 * Loads active workspace customers only (never archived) for enquiry linking.
 */
export function useActiveCustomersOptions(enabled = true) {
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
      // Defensive guard: ensure archived customers are never offered for new links
      return result.items.filter((customer) => customer.archivedAt === null);
    },
    enabled: isAuthenticated && enabled,
    retry: shouldRetryEnquiryQuery,
  });
}

export function useCreateEnquiry() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: CreateEnquiryPayload) => createEnquiry(payload),
    onSuccess: (created: EnquiryDto) => {
      queryClient.setQueryData(crmKeys.enquiries.detail(created.id), created);
      void queryClient.invalidateQueries({ queryKey: crmKeys.enquiries.lists() });
      void queryClient.invalidateQueries({ queryKey: crmKeys.activity.all });
      void queryClient.invalidateQueries({ queryKey: crmKeys.dashboard });
    },
  });
}

export function useUpdateEnquiry() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateEnquiryPayload }) =>
      updateEnquiry(id, payload),
    onSuccess: (updated: EnquiryDto) => {
      queryClient.setQueryData(crmKeys.enquiries.detail(updated.id), updated);
      void queryClient.invalidateQueries({ queryKey: crmKeys.enquiries.lists() });
      void queryClient.invalidateQueries({ queryKey: crmKeys.enquiries.detail(updated.id) });
      void queryClient.invalidateQueries({ queryKey: crmKeys.activity.all });
      void queryClient.invalidateQueries({ queryKey: crmKeys.dashboard });
    },
  });
}
