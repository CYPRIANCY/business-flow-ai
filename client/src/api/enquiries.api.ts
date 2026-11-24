import type {
  CreateEnquiryPayload,
  EnquiryDto,
  EnquiryListParams,
  EnquiryListResult,
  UpdateEnquiryPayload,
} from '../types/domain';
import { apiRequest, buildQueryString } from './client';

export function listEnquiries(params: EnquiryListParams = {}): Promise<EnquiryListResult> {
  const query = buildQueryString({
    page: params.page,
    pageSize: params.pageSize,
    search: params.search?.trim() || undefined,
    status: params.status,
    source: params.source?.trim() || undefined,
    currency: params.currency,
    customerId: params.customerId,
    from: params.from,
    to: params.to,
    archived: params.archived,
    includeArchived: params.includeArchived,
    sortBy: params.sortBy,
    sortOrder: params.sortOrder,
  });

  return apiRequest<EnquiryListResult>(`/api/v1/enquiries${query}`, {
    method: 'GET',
  });
}

export function getEnquiryById(id: string): Promise<EnquiryDto> {
  return apiRequest<EnquiryDto>(`/api/v1/enquiries/${encodeURIComponent(id)}`, {
    method: 'GET',
  });
}

export function createEnquiry(payload: CreateEnquiryPayload): Promise<EnquiryDto> {
  return apiRequest<EnquiryDto>('/api/v1/enquiries', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateEnquiry(
  id: string,
  payload: UpdateEnquiryPayload
): Promise<EnquiryDto> {
  return apiRequest<EnquiryDto>(`/api/v1/enquiries/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}
