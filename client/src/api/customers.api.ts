import type {
  CreateCustomerPayload,
  CustomerDto,
  CustomerListParams,
  CustomerListResult,
  UpdateCustomerPayload,
} from '../types/domain';
import { apiRequest, buildQueryString } from './client';

export function listCustomers(params: CustomerListParams = {}): Promise<CustomerListResult> {
  const query = buildQueryString({
    page: params.page,
    pageSize: params.pageSize,
    search: params.search?.trim() || undefined,
    archived: params.archived,
    includeArchived: params.includeArchived,
    sortBy: params.sortBy,
    sortOrder: params.sortOrder,
  });

  return apiRequest<CustomerListResult>(`/api/v1/customers${query}`, {
    method: 'GET',
  });
}

export function getCustomerById(id: string): Promise<CustomerDto> {
  return apiRequest<CustomerDto>(`/api/v1/customers/${encodeURIComponent(id)}`, {
    method: 'GET',
  });
}

export function createCustomer(payload: CreateCustomerPayload): Promise<CustomerDto> {
  return apiRequest<CustomerDto>('/api/v1/customers', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateCustomer(
  id: string,
  payload: UpdateCustomerPayload
): Promise<CustomerDto> {
  return apiRequest<CustomerDto>(`/api/v1/customers/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}
