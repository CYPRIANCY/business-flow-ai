export const SUPPORTED_CURRENCIES = [
  'NGN',
  'USD',
  'GBP',
  'EUR',
  'GHS',
  'KES',
  'ZAR',
  'AED',
] as const;

export type CurrencyCode = (typeof SUPPORTED_CURRENCIES)[number];

export const ENQUIRY_STATUS_VALUES = [
  'NEW',
  'CONTACTED',
  'QUOTATION_SENT',
  'WON',
  'LOST',
  'ON_HOLD',
] as const;

export type EnquiryStatus = (typeof ENQUIRY_STATUS_VALUES)[number];

export const TASK_STATUS_VALUES = ['OPEN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const;
export type TaskStatus = (typeof TASK_STATUS_VALUES)[number];

export const TASK_PRIORITY_VALUES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const;
export type TaskPriority = (typeof TASK_PRIORITY_VALUES)[number];

export const FOLLOW_UP_STATUS_VALUES = ['PENDING', 'COMPLETED', 'CANCELLED'] as const;
export type FollowUpStatus = (typeof FOLLOW_UP_STATUS_VALUES)[number];

export const ACTIVITY_ENTITY_TYPE_VALUES = [
  'BUSINESS',
  'CUSTOMER',
  'ENQUIRY',
  'TASK',
  'FOLLOW_UP',
] as const;

export type ActivityEntityType = (typeof ACTIVITY_ENTITY_TYPE_VALUES)[number];

export type SortOrder = 'asc' | 'desc';

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface PaginatedResult<T> {
  items: T[];
  meta: PaginationMeta;
}

export interface CurrencySummary {
  currency: CurrencyCode;
  totalAmount: string;
  count: number;
}

export type CurrencyTotal = CurrencySummary;

export interface CustomerDto {
  id: string;
  businessId: string;
  name: string;
  phone: string;
  email: string | null;
  companyName: string | null;
  notes: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export type CustomerListResult = PaginatedResult<CustomerDto>;

export interface CustomerListParams {
  page?: number;
  pageSize?: number;
  search?: string;
  archived?: boolean;
  includeArchived?: boolean;
  sortBy?: 'createdAt' | 'updatedAt' | 'name';
  sortOrder?: SortOrder;
}

export interface CreateCustomerPayload {
  name: string;
  phone: string;
  email?: string | null;
  companyName?: string | null;
  notes?: string | null;
}

export interface UpdateCustomerPayload {
  name?: string;
  phone?: string;
  email?: string | null;
  companyName?: string | null;
  notes?: string | null;
  archived?: boolean;
}

export interface EnquiryCustomerSummaryDto {
  id: string;
  name: string;
  companyName: string | null;
  archivedAt: string | null;
}

export interface EnquiryDto {
  id: string;
  businessId: string;
  customerId: string | null;
  customer: EnquiryCustomerSummaryDto | null;
  prospectName: string | null;
  prospectPhone: string | null;
  prospectEmail: string | null;
  prospectCompany: string | null;
  title: string;
  description: string | null;
  source: string;
  status: EnquiryStatus;
  estimatedValue: string | null;
  currency: CurrencyCode;
  receivedAt: string;
  nextFollowUpAt: string | null;
  lostReason: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EnquiryListResult extends PaginatedResult<EnquiryDto> {
  currencyTotals: CurrencySummary[];
}

export interface EnquiryListParams {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: EnquiryStatus;
  source?: string;
  currency?: CurrencyCode;
  customerId?: string;
  from?: string;
  to?: string;
  archived?: boolean;
  includeArchived?: boolean;
  sortBy?: 'receivedAt' | 'createdAt' | 'updatedAt' | 'estimatedValue' | 'title' | 'status';
  sortOrder?: SortOrder;
}

export interface CreateEnquiryPayload {
  customerId?: string | null;
  prospectName?: string | null;
  prospectPhone?: string | null;
  prospectEmail?: string | null;
  prospectCompany?: string | null;
  title: string;
  description?: string | null;
  source: string;
  status?: EnquiryStatus;
  estimatedValue?: string | number | null;
  currency?: CurrencyCode;
  receivedAt?: string;
  lostReason?: string | null;
}

export interface UpdateEnquiryPayload {
  customerId?: string | null;
  prospectName?: string | null;
  prospectPhone?: string | null;
  prospectEmail?: string | null;
  prospectCompany?: string | null;
  title?: string;
  description?: string | null;
  source?: string;
  status?: EnquiryStatus;
  estimatedValue?: string | number | null;
  currency?: CurrencyCode;
  receivedAt?: string;
  lostReason?: string | null;
  archived?: boolean;
}

export interface TaskCustomerSummaryDto {
  id: string;
  name: string;
  companyName: string | null;
  archivedAt: string | null;
}

export interface TaskEnquirySummaryDto {
  id: string;
  title: string;
  status: EnquiryStatus | string;
  customerId: string | null;
  archivedAt: string | null;
}

export interface TaskAssigneeSummaryDto {
  id: string;
  name: string;
  email: string;
}

export interface TaskDto {
  id: string;
  businessId: string;
  customerId: string | null;
  enquiryId: string | null;
  assigneeId: string | null;
  customer: TaskCustomerSummaryDto | null;
  enquiry: TaskEnquirySummaryDto | null;
  assignee: TaskAssigneeSummaryDto | null;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  dueAt: string | null;
  completedAt: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TaskListParams {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  customerId?: string;
  enquiryId?: string;
  assigneeId?: string;
  dueFrom?: string;
  dueTo?: string;
  overdue?: boolean;
  archived?: boolean;
  includeArchived?: boolean;
  sortBy?: 'createdAt' | 'updatedAt' | 'dueAt' | 'priority' | 'status' | 'title';
  sortOrder?: SortOrder;
}

export interface CreateTaskPayload {
  customerId?: string | null;
  enquiryId?: string | null;
  assigneeId?: string | null;
  title: string;
  description?: string | null;
  status?: TaskStatus;
  priority?: TaskPriority;
  dueAt?: string | null;
}

export interface UpdateTaskPayload {
  customerId?: string | null;
  enquiryId?: string | null;
  assigneeId?: string | null;
  title?: string;
  description?: string | null;
  status?: TaskStatus;
  priority?: TaskPriority;
  dueAt?: string | null;
  archived?: boolean;
}

export interface FollowUpCustomerSummaryDto {
  id: string;
  name: string;
  companyName: string | null;
  archivedAt: string | null;
}

export interface FollowUpEnquirySummaryDto {
  id: string;
  title: string;
  status: EnquiryStatus | string;
  customerId: string | null;
  nextFollowUpAt: string | null;
  archivedAt: string | null;
}

export interface FollowUpTaskSummaryDto {
  id: string;
  title: string;
  status: TaskStatus | string;
  priority: TaskPriority | string;
  customerId: string | null;
  enquiryId: string | null;
  archivedAt: string | null;
}

export interface FollowUpDto {
  id: string;
  businessId: string;
  customerId: string | null;
  enquiryId: string | null;
  taskId: string | null;
  customer: FollowUpCustomerSummaryDto | null;
  enquiry: FollowUpEnquirySummaryDto | null;
  task: FollowUpTaskSummaryDto | null;
  dueAt: string;
  status: FollowUpStatus;
  notes: string | null;
  outcome: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FollowUpListParams {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: FollowUpStatus;
  customerId?: string;
  enquiryId?: string;
  taskId?: string;
  dueFrom?: string;
  dueTo?: string;
  overdue?: boolean;
  sortBy?: 'dueAt' | 'createdAt' | 'updatedAt' | 'status';
  sortOrder?: SortOrder;
}

export interface CreateFollowUpPayload {
  customerId?: string | null;
  enquiryId?: string | null;
  taskId?: string | null;
  dueAt: string;
  status?: FollowUpStatus;
  notes?: string | null;
  outcome?: string | null;
}

export interface UpdateFollowUpPayload {
  customerId?: string | null;
  enquiryId?: string | null;
  taskId?: string | null;
  dueAt?: string;
  status?: FollowUpStatus;
  notes?: string | null;
  outcome?: string | null;
}

export interface ActivityActorSummaryDto {
  id: string;
  name: string;
  email: string;
}

export interface ActivityEventDto {
  id: string;
  businessId: string;
  actorId: string | null;
  entityType: ActivityEntityType;
  entityId: string;
  action: string;
  summary: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  actor: ActivityActorSummaryDto | null;
}

export interface ActivityListParams {
  page?: number;
  pageSize?: number;
  entityType?: ActivityEntityType;
  entityId?: string;
  action?: string;
  actorId?: string;
  search?: string;
  from?: string;
  to?: string;
  sortOrder?: SortOrder;
}
