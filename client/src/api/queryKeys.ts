import type {
  ActivityListParams,
  CustomerListParams,
  EnquiryListParams,
  FollowUpListParams,
  TaskListParams,
} from '../types/domain';

export const CRM_QUERY_ROOT = ['crm'] as const;

export const crmKeys = {
  all: CRM_QUERY_ROOT,
  dashboard: ['crm', 'dashboard'] as const,
  customers: {
    all: ['crm', 'customers'] as const,
    lists: () => ['crm', 'customers', 'list'] as const,
    list: (params: CustomerListParams = {}) => ['crm', 'customers', 'list', params] as const,
    details: () => ['crm', 'customers', 'detail'] as const,
    detail: (id: string) => ['crm', 'customers', 'detail', id] as const,
  },
  enquiries: {
    all: ['crm', 'enquiries'] as const,
    lists: () => ['crm', 'enquiries', 'list'] as const,
    list: (params: EnquiryListParams = {}) => ['crm', 'enquiries', 'list', params] as const,
    details: () => ['crm', 'enquiries', 'detail'] as const,
    detail: (id: string) => ['crm', 'enquiries', 'detail', id] as const,
  },
  tasks: {
    all: ['crm', 'tasks'] as const,
    lists: () => ['crm', 'tasks', 'list'] as const,
    list: (params: TaskListParams = {}) => ['crm', 'tasks', 'list', params] as const,
    details: () => ['crm', 'tasks', 'detail'] as const,
    detail: (id: string) => ['crm', 'tasks', 'detail', id] as const,
  },
  followUps: {
    all: ['crm', 'follow-ups'] as const,
    lists: () => ['crm', 'follow-ups', 'list'] as const,
    list: (params: FollowUpListParams = {}) => ['crm', 'follow-ups', 'list', params] as const,
    details: () => ['crm', 'follow-ups', 'detail'] as const,
    detail: (id: string) => ['crm', 'follow-ups', 'detail', id] as const,
  },
  activity: {
    all: ['crm', 'activity'] as const,
    lists: () => ['crm', 'activity', 'list'] as const,
    list: (params: ActivityListParams = {}) => ['crm', 'activity', 'list', params] as const,
  },
} as const;
