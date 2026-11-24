import {
  Ban,
  Building2,
  CalendarClock,
  CheckCircle2,
  CheckSquare,
  Edit3,
  Eye,
  Loader2,
  MessageSquareMore,
  Plus,
} from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  EmptyState,
  ErrorAlert,
  FilterToolbar,
  PageHeader,
  PaginationControls,
  StatusBadge,
} from '../../../components';
import {
  FOLLOW_UP_STATUS_VALUES,
  type FollowUpDto,
  type FollowUpListParams,
  type FollowUpStatus,
  type SortOrder,
} from '../../../types/domain';
import { formatDateTimeInTimezone } from '../../../utils/formatters';
import { useAuth } from '../../auth/AuthContext';
import {
  FollowUpActionDialog,
  type FollowUpActionMode,
} from '../components/FollowUpActionDialog';
import { FollowUpFormModal } from '../components/FollowUpFormModal';
import {
  useFollowUpFilterCustomerOptions,
  useFollowUpFilterEnquiryOptions,
  useFollowUpFilterTaskOptions,
  useFollowUpsList,
} from '../followUps.hooks';
import {
  FOLLOW_UP_OVERDUE_FILTER_OPTIONS,
  FOLLOW_UP_PAGE_SIZE_OPTIONS,
  FOLLOW_UP_SORT_PRESETS,
  FOLLOW_UP_STATUS_OPTIONS,
  getFollowUpPrimaryLabel,
  isFollowUpOverdue,
  isValidFollowUpId,
  type FollowUpOverdueFilter,
  type FollowUpSortBy,
} from '../followUps.schemas';

function parsePositiveInt(raw: string | null, fallback: number, max = 100_000): number {
  if (!raw) return fallback;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > max) return fallback;
  return parsed;
}

function parseStatusFilter(raw: string | null): FollowUpStatus | '' {
  if (raw && (FOLLOW_UP_STATUS_VALUES as readonly string[]).includes(raw)) {
    return raw as FollowUpStatus;
  }
  return '';
}

function parseOverdueFilter(raw: string | null): FollowUpOverdueFilter {
  if (raw === 'overdue' || raw === 'onTrack') return raw;
  return 'all';
}

function parseEntityFilter(raw: string | null): string {
  return isValidFollowUpId(raw) ? raw.trim() : '';
}

function parseSortBy(raw: string | null): FollowUpSortBy {
  if (raw === 'createdAt' || raw === 'updatedAt' || raw === 'status') {
    return raw;
  }
  return 'dueAt';
}

function parseSortOrder(raw: string | null): SortOrder {
  if (raw === 'desc') return 'desc';
  return 'asc';
}

function parsePageSize(raw: string | null): number {
  const parsed = parsePositiveInt(raw, 20, 100);
  return FOLLOW_UP_PAGE_SIZE_OPTIONS.includes(
    parsed as (typeof FOLLOW_UP_PAGE_SIZE_OPTIONS)[number]
  )
    ? parsed
    : 20;
}

export function FollowUpsListPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { session } = useAuth();
  const filterIdPrefix = useId();

  const workspaceTimezone = session?.workspace.timezone ?? 'Africa/Lagos';

  const page = parsePositiveInt(searchParams.get('page'), 1);
  const pageSize = parsePageSize(searchParams.get('pageSize'));
  const urlSearch = searchParams.get('search') ?? '';
  const statusFilter = parseStatusFilter(searchParams.get('status'));
  const overdueFilter = parseOverdueFilter(searchParams.get('overdue'));
  const customerIdFilter = parseEntityFilter(searchParams.get('customerId'));
  const enquiryIdFilter = parseEntityFilter(searchParams.get('enquiryId'));
  const taskIdFilter = parseEntityFilter(searchParams.get('taskId'));
  const sortBy = parseSortBy(searchParams.get('sortBy'));
  const sortOrder = parseSortOrder(searchParams.get('sortOrder'));
  const sortValue = `${sortBy}:${sortOrder}`;

  const [searchInput, setSearchInput] = useState(urlSearch);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingFollowUp, setEditingFollowUp] = useState<FollowUpDto | null>(null);
  const [actionDialogState, setActionDialogState] = useState<{
    followUp: FollowUpDto;
    action: FollowUpActionMode;
  } | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  useEffect(() => {
    setSearchInput(urlSearch);
  }, [urlSearch]);

  useEffect(() => {
    const trimmedInput = searchInput.trim();
    const trimmedUrl = urlSearch.trim();
    if (trimmedInput === trimmedUrl) {
      return undefined;
    }

    const delayMs = trimmedInput === '' ? 0 : 200;
    const timer = window.setTimeout(() => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (trimmedInput) {
            next.set('search', trimmedInput);
          } else {
            next.delete('search');
          }
          next.set('page', '1');
          return next;
        },
        { replace: true }
      );
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [searchInput, urlSearch, setSearchParams]);

  const queryParams = useMemo<FollowUpListParams>(() => {
    const params: FollowUpListParams = {
      page,
      pageSize,
      sortBy,
      sortOrder,
    };

    const trimmedSearch = urlSearch.trim();
    if (trimmedSearch) {
      params.search = trimmedSearch;
    }
    if (statusFilter) {
      params.status = statusFilter;
    }
    if (overdueFilter === 'overdue') {
      params.overdue = true;
    } else if (overdueFilter === 'onTrack') {
      params.overdue = false;
    }
    if (customerIdFilter) {
      params.customerId = customerIdFilter;
    }
    if (enquiryIdFilter) {
      params.enquiryId = enquiryIdFilter;
    }
    if (taskIdFilter) {
      params.taskId = taskIdFilter;
    }

    return params;
  }, [
    page,
    pageSize,
    sortBy,
    sortOrder,
    urlSearch,
    statusFilter,
    overdueFilter,
    customerIdFilter,
    enquiryIdFilter,
    taskIdFilter,
  ]);

  const followUpsQuery = useFollowUpsList(queryParams);
  const customerFilterOptionsQuery = useFollowUpFilterCustomerOptions();
  const enquiryFilterOptionsQuery = useFollowUpFilterEnquiryOptions();
  const taskFilterOptionsQuery = useFollowUpFilterTaskOptions();

  const customerFilterOptions = customerFilterOptionsQuery.data ?? [];
  const enquiryFilterOptions = enquiryFilterOptionsQuery.data ?? [];
  const taskFilterOptions = taskFilterOptionsQuery.data ?? [];

  const hasActiveFilters =
    urlSearch.trim().length > 0 ||
    statusFilter !== '' ||
    overdueFilter !== 'all' ||
    customerIdFilter !== '' ||
    enquiryIdFilter !== '' ||
    taskIdFilter !== '' ||
    sortBy !== 'dueAt' ||
    sortOrder !== 'asc' ||
    pageSize !== 20;

  const updateUrlParams = (updater: (next: URLSearchParams) => void) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      updater(next);
      return next;
    });
  };

  const handleResetFilters = () => {
    setSearchInput('');
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  const handleParamChange = (key: string, value: string, defaultValue = '') => {
    updateUrlParams((next) => {
      if (!value || value === defaultValue) {
        next.delete(key);
      } else {
        next.set(key, value);
      }
      next.set('page', '1');
    });
  };

  const handleSortChange = (presetValue: string) => {
    const preset =
      FOLLOW_UP_SORT_PRESETS.find((item) => item.value === presetValue) ??
      FOLLOW_UP_SORT_PRESETS[0];
    updateUrlParams((next) => {
      if (preset.sortBy === 'dueAt' && preset.sortOrder === 'asc') {
        next.delete('sortBy');
        next.delete('sortOrder');
      } else {
        next.set('sortBy', preset.sortBy);
        next.set('sortOrder', preset.sortOrder);
      }
      next.set('page', '1');
    });
  };

  const handlePageSizeChange = (nextSize: number) => {
    updateUrlParams((next) => {
      if (nextSize === 20) {
        next.delete('pageSize');
      } else {
        next.set('pageSize', String(nextSize));
      }
      next.set('page', '1');
    });
  };

  const handlePageChange = (nextPage: number) => {
    updateUrlParams((next) => {
      if (nextPage <= 1) {
        next.delete('page');
      } else {
        next.set('page', String(nextPage));
      }
    });
  };

  const items = followUpsQuery.data?.items ?? [];
  const meta = followUpsQuery.data?.meta;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Follow-ups"
        subtitle="Track scheduled client check-ins, overdue callbacks, outcomes, and linked enquiry reminders."
        actions={
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#0D9488] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0F766E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:bg-[#2DD4BF] dark:text-[#0B1220] dark:hover:bg-[#5EEAD4] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Schedule Follow-up</span>
          </button>
        }
      />

      {statusNotice && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-[#0D9488]/30 bg-[#FFFFFF] px-4 py-3 text-sm font-medium text-[#102A43] dark:border-[#2DD4BF]/35 dark:bg-[#172337] dark:text-[#F8FAFC]"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2
              className="h-4 w-4 shrink-0 text-[#0D9488] dark:text-[#2DD4BF]"
              aria-hidden="true"
            />
            <span>{statusNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="rounded px-1.5 py-1 text-xs font-semibold text-[#64748B] hover:text-[#102A43] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:text-[#CBD5E1] dark:hover:text-[#F8FAFC] dark:focus-visible:ring-[#2DD4BF]"
          >
            Dismiss
          </button>
        </div>
      )}

      <FilterToolbar
        searchValue={searchInput}
        onSearchChange={setSearchInput}
        searchLabel="Search follow-ups by notes, outcome, customer, enquiry, or task"
        searchPlaceholder="Search notes, outcome, customer, enquiry, or task..."
        hasActiveFilters={hasActiveFilters}
        onReset={handleResetFilters}
        filters={
          <>
            <div className="flex items-center gap-2">
              <label
                htmlFor={`${filterIdPrefix}-status`}
                className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1] whitespace-nowrap"
              >
                Status
              </label>
              <select
                id={`${filterIdPrefix}-status`}
                aria-label="Follow-up status filter"
                value={statusFilter}
                onChange={(event) => handleParamChange('status', event.target.value)}
                className="h-11 rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-xs font-medium text-[#102A43] focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25 sm:text-sm"
              >
                <option value="">All statuses</option>
                {FOLLOW_UP_STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor={`${filterIdPrefix}-overdue`}
                className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1] whitespace-nowrap"
              >
                Schedule
              </label>
              <select
                id={`${filterIdPrefix}-overdue`}
                aria-label="Follow-up due schedule filter"
                value={overdueFilter}
                onChange={(event) => handleParamChange('overdue', event.target.value, 'all')}
                className="h-11 rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-xs font-medium text-[#102A43] focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25 sm:text-sm"
              >
                {FOLLOW_UP_OVERDUE_FILTER_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor={`${filterIdPrefix}-customer`}
                className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1] whitespace-nowrap"
              >
                Customer
              </label>
              <select
                id={`${filterIdPrefix}-customer`}
                aria-label="Follow-up customer filter"
                value={customerIdFilter}
                onChange={(event) => handleParamChange('customerId', event.target.value)}
                className="h-11 max-w-[200px] rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-xs font-medium text-[#102A43] focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25 sm:text-sm"
              >
                <option value="">All customers</option>
                {customerIdFilter &&
                  !customerFilterOptions.some((c) => c.id === customerIdFilter) && (
                    <option value={customerIdFilter}>{customerIdFilter}</option>
                  )}
                {customerFilterOptions.map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    {customer.name}
                    {customer.archivedAt ? ' (Archived)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor={`${filterIdPrefix}-enquiry`}
                className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1] whitespace-nowrap"
              >
                Enquiry
              </label>
              <select
                id={`${filterIdPrefix}-enquiry`}
                aria-label="Follow-up enquiry filter"
                value={enquiryIdFilter}
                onChange={(event) => handleParamChange('enquiryId', event.target.value)}
                className="h-11 max-w-[220px] rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-xs font-medium text-[#102A43] focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25 sm:text-sm"
              >
                <option value="">All enquiries</option>
                {enquiryIdFilter &&
                  !enquiryFilterOptions.some((e) => e.id === enquiryIdFilter) && (
                    <option value={enquiryIdFilter}>{enquiryIdFilter}</option>
                  )}
                {enquiryFilterOptions.map((enquiry) => (
                  <option key={enquiry.id} value={enquiry.id}>
                    {enquiry.title}
                    {enquiry.archivedAt ? ' (Archived)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor={`${filterIdPrefix}-task`}
                className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1] whitespace-nowrap"
              >
                Task
              </label>
              <select
                id={`${filterIdPrefix}-task`}
                aria-label="Follow-up task filter"
                value={taskIdFilter}
                onChange={(event) => handleParamChange('taskId', event.target.value)}
                className="h-11 max-w-[220px] rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-xs font-medium text-[#102A43] focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25 sm:text-sm"
              >
                <option value="">All tasks</option>
                {taskIdFilter &&
                  !taskFilterOptions.some((t) => t.id === taskIdFilter) && (
                    <option value={taskIdFilter}>{taskIdFilter}</option>
                  )}
                {taskFilterOptions.map((task) => (
                  <option key={task.id} value={task.id}>
                    {task.title}
                    {task.archivedAt ? ' (Archived)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor={`${filterIdPrefix}-page-size`}
                className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1] whitespace-nowrap"
              >
                Per page
              </label>
              <select
                id={`${filterIdPrefix}-page-size`}
                aria-label="Follow-ups per page"
                value={pageSize}
                onChange={(event) => handlePageSizeChange(Number(event.target.value))}
                className="h-11 rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-xs font-medium text-[#102A43] tabular-nums focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25 sm:text-sm"
              >
                {FOLLOW_UP_PAGE_SIZE_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>
          </>
        }
        sortControl={
          <div className="flex items-center gap-2">
            <label
              htmlFor={`${filterIdPrefix}-sort`}
              className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1] whitespace-nowrap"
            >
              Sort
            </label>
            <select
              id={`${filterIdPrefix}-sort`}
              aria-label="Sort follow-ups"
              value={sortValue}
              onChange={(event) => handleSortChange(event.target.value)}
              className="h-11 rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-xs font-medium text-[#102A43] focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25 sm:text-sm"
            >
              {FOLLOW_UP_SORT_PRESETS.map((preset) => (
                <option key={preset.value} value={preset.value}>
                  {preset.label}
                </option>
              ))}
            </select>
          </div>
        }
      />

      {followUpsQuery.isPending ? (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-[#FFFFFF] px-6 py-12 text-center dark:border-slate-700/80 dark:bg-[#172337]"
        >
          <Loader2
            className="h-6 w-6 animate-spin text-[#0D9488] dark:text-[#2DD4BF]"
            aria-hidden="true"
          />
          <p className="text-sm font-medium text-[#64748B] dark:text-[#CBD5E1]">
            Loading follow-ups...
          </p>
        </div>
      ) : followUpsQuery.isError ? (
        <ErrorAlert
          title="Unable to load follow-ups"
          error={followUpsQuery.error}
          onRetry={() => void followUpsQuery.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          title={hasActiveFilters ? 'No matching follow-ups found' : 'No follow-ups scheduled yet'}
          description={
            hasActiveFilters
              ? 'Try adjusting your search query, status, overdue filter, or linked customer, enquiry, and task filters.'
              : 'Schedule your first follow-up to stay on top of customer callbacks, quotes, and task check-ins.'
          }
          icon={<CalendarClock className="h-6 w-6" aria-hidden="true" />}
          action={
            hasActiveFilters ? (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-300 bg-[#FFFFFF] px-4 text-sm font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF]"
              >
                Clear filters
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setIsCreateOpen(true)}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#0D9488] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0F766E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:bg-[#2DD4BF] dark:text-[#0B1220] dark:hover:bg-[#5EEAD4] dark:focus-visible:ring-[#2DD4BF]"
              >
                <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Schedule Follow-up</span>
              </button>
            )
          }
        />
      ) : (
        <>
          {/* Mobile & small-tablet card list */}
          <ul className="space-y-3 md:hidden" aria-label="Follow-ups list">
            {items.map((followUp) => {
              const primaryLabel = getFollowUpPrimaryLabel(followUp);
              const overdue = isFollowUpOverdue(followUp);
              const isPending = followUp.status === 'PENDING';

              return (
                <li
                  key={followUp.id}
                  className="rounded-2xl border border-slate-200 bg-[#FFFFFF] p-4 transition-colors dark:border-slate-700/80 dark:bg-[#172337]"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0">
                      <Link
                        to={`/workspace/follow-ups/${followUp.id}`}
                        state={{ fromSearch: location.search }}
                        className="block break-words text-base font-semibold text-[#102A43] hover:text-[#0D9488] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:text-[#F8FAFC] dark:hover:text-[#2DD4BF] dark:focus-visible:ring-[#2DD4BF] rounded"
                      >
                        {primaryLabel}
                      </Link>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                      <StatusBadge status={followUp.status} />
                      {overdue && <StatusBadge status="OVERDUE" />}
                    </div>
                  </div>

                  <dl className="mt-3 space-y-1.5 text-xs text-[#64748B] dark:text-[#CBD5E1]">
                    <div className="flex items-center justify-between gap-2">
                      <dt>Due ({workspaceTimezone})</dt>
                      <dd className="font-semibold text-[#102A43] dark:text-[#F8FAFC] tabular-nums">
                        {formatDateTimeInTimezone(followUp.dueAt, workspaceTimezone)}
                      </dd>
                    </div>

                    {followUp.completedAt && (
                      <div className="flex items-center justify-between gap-2">
                        <dt>Completed</dt>
                        <dd className="tabular-nums">
                          {formatDateTimeInTimezone(followUp.completedAt, workspaceTimezone)}
                        </dd>
                      </div>
                    )}

                    {followUp.customer && (
                      <div className="flex items-center gap-2 min-w-0 pt-1">
                        <dt className="sr-only">Customer</dt>
                        <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <dd className="truncate">
                          <Link
                            to={`/workspace/customers/${followUp.customer.id}`}
                            className="font-medium text-[#102A43] hover:text-[#0D9488] hover:underline dark:text-[#F8FAFC] dark:hover:text-[#2DD4BF]"
                          >
                            {followUp.customer.name}
                          </Link>
                          {followUp.customer.archivedAt && ' (Archived)'}
                        </dd>
                      </div>
                    )}

                    {followUp.enquiry && (
                      <div className="flex items-center gap-2 min-w-0">
                        <dt className="sr-only">Enquiry</dt>
                        <MessageSquareMore className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <dd className="truncate">
                          <Link
                            to={`/workspace/enquiries/${followUp.enquiry.id}`}
                            className="font-medium text-[#102A43] hover:text-[#0D9488] hover:underline dark:text-[#F8FAFC] dark:hover:text-[#2DD4BF]"
                          >
                            {followUp.enquiry.title}
                          </Link>
                          {followUp.enquiry.archivedAt && ' (Archived)'}
                        </dd>
                      </div>
                    )}

                    {followUp.task && (
                      <div className="flex items-center gap-2 min-w-0">
                        <dt className="sr-only">Task</dt>
                        <CheckSquare className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <dd className="truncate">
                          <Link
                            to={`/workspace/tasks/${followUp.task.id}`}
                            className="font-medium text-[#102A43] hover:text-[#0D9488] hover:underline dark:text-[#F8FAFC] dark:hover:text-[#2DD4BF]"
                          >
                            {followUp.task.title}
                          </Link>
                          {followUp.task.archivedAt && ' (Archived)'}
                        </dd>
                      </div>
                    )}
                  </dl>

                  {(followUp.notes || followUp.outcome) && (
                    <p className="mt-2.5 line-clamp-2 text-xs text-[#64748B] dark:text-[#CBD5E1]">
                      {followUp.outcome ? `Outcome: ${followUp.outcome}` : followUp.notes}
                    </p>
                  )}

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3 dark:border-slate-700/80">
                    <Link
                      to={`/workspace/follow-ups/${followUp.id}`}
                      state={{ fromSearch: location.search }}
                      className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-xs font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap"
                    >
                      <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>View</span>
                    </Link>

                    <button
                      type="button"
                      onClick={() => setEditingFollowUp(followUp)}
                      aria-label={`Edit ${primaryLabel}`}
                      className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-xs font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap"
                    >
                      <Edit3 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{isPending ? 'Reschedule' : 'Edit'}</span>
                    </button>

                    {isPending && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            setActionDialogState({ followUp, action: 'complete' })
                          }
                          aria-label={`Complete ${primaryLabel}`}
                          className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#0D9488] px-3 text-xs font-semibold text-white transition-colors hover:bg-[#0F766E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:bg-[#2DD4BF] dark:text-[#0B1220] dark:hover:bg-[#5EEAD4] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>Complete</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setActionDialogState({ followUp, action: 'cancel' })
                          }
                          aria-label={`Cancel ${primaryLabel}`}
                          className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-xs font-semibold text-[#102A43] transition-colors hover:border-amber-500/70 hover:bg-amber-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-amber-400/70 dark:hover:bg-amber-950/40 dark:focus-visible:ring-amber-400 whitespace-nowrap"
                        >
                          <Ban className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>Cancel</span>
                        </button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Desktop table */}
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-[#FFFFFF] dark:border-slate-700/80 dark:bg-[#172337] md:block">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm dark:divide-slate-700/80">
                <thead className="bg-[#F0FDFA]/80 text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:bg-[#0B1220]/70 dark:text-[#CBD5E1]">
                  <tr>
                    <th scope="col" className="px-4 py-3.5">
                      Due Date ({workspaceTimezone})
                    </th>
                    <th scope="col" className="px-4 py-3.5">
                      Linked CRM Records
                    </th>
                    <th scope="col" className="px-4 py-3.5">
                      Notes &amp; Outcome
                    </th>
                    <th scope="col" className="px-4 py-3.5">
                      Status
                    </th>
                    <th scope="col" className="px-4 py-3.5 text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700/80">
                  {items.map((followUp) => {
                    const primaryLabel = getFollowUpPrimaryLabel(followUp);
                    const overdue = isFollowUpOverdue(followUp);
                    const isPending = followUp.status === 'PENDING';

                    return (
                      <tr
                        key={followUp.id}
                        className="hover:bg-[#F0FDFA]/40 dark:hover:bg-[#0F1A2B]/40"
                      >
                        <td className="px-4 py-3.5 align-top whitespace-nowrap">
                          <Link
                            to={`/workspace/follow-ups/${followUp.id}`}
                            state={{ fromSearch: location.search }}
                            className="font-semibold text-[#102A43] hover:text-[#0D9488] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:text-[#F8FAFC] dark:hover:text-[#2DD4BF] dark:focus-visible:ring-[#2DD4BF] tabular-nums rounded"
                          >
                            {formatDateTimeInTimezone(followUp.dueAt, workspaceTimezone)}
                          </Link>
                          {followUp.completedAt && (
                            <p className="mt-1 text-xs text-[#64748B] dark:text-[#CBD5E1] tabular-nums">
                              Completed:{' '}
                              {formatDateTimeInTimezone(
                                followUp.completedAt,
                                workspaceTimezone
                              )}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-3.5 align-top text-xs">
                          <div className="space-y-1">
                            {followUp.customer && (
                              <div>
                                Customer:{' '}
                                <Link
                                  to={`/workspace/customers/${followUp.customer.id}`}
                                  className="font-medium text-[#102A43] hover:text-[#0D9488] hover:underline dark:text-[#F8FAFC] dark:hover:text-[#2DD4BF] rounded"
                                >
                                  {followUp.customer.name}
                                </Link>
                                {followUp.customer.archivedAt && (
                                  <span className="text-[#64748B] dark:text-[#CBD5E1]">
                                    {' '}
                                    · Archived
                                  </span>
                                )}
                              </div>
                            )}
                            {followUp.enquiry && (
                              <div className="text-[#64748B] dark:text-[#CBD5E1]">
                                Enquiry:{' '}
                                <Link
                                  to={`/workspace/enquiries/${followUp.enquiry.id}`}
                                  className="font-medium text-[#0D9488] hover:underline dark:text-[#2DD4BF] rounded"
                                >
                                  {followUp.enquiry.title}
                                </Link>
                                {followUp.enquiry.archivedAt && ' · Archived'}
                              </div>
                            )}
                            {followUp.task && (
                              <div className="text-[#64748B] dark:text-[#CBD5E1]">
                                Task:{' '}
                                <Link
                                  to={`/workspace/tasks/${followUp.task.id}`}
                                  className="font-medium text-[#102A43] hover:text-[#0D9488] hover:underline dark:text-[#F8FAFC] dark:hover:text-[#2DD4BF] rounded"
                                >
                                  {followUp.task.title}
                                </Link>
                                {followUp.task.archivedAt && ' · Archived'}
                              </div>
                            )}
                          </div>
                        </td>

                        <td className="px-4 py-3.5 align-top text-xs text-[#64748B] dark:text-[#CBD5E1]">
                          {followUp.notes || followUp.outcome ? (
                            <div className="max-w-xs space-y-1">
                              {followUp.notes && (
                                <p className="line-clamp-2 text-[#102A43] dark:text-[#F8FAFC]">
                                  {followUp.notes}
                                </p>
                              )}
                              {followUp.outcome && (
                                <p className="line-clamp-2">
                                  Outcome: {followUp.outcome}
                                </p>
                              )}
                            </div>
                          ) : (
                            <span>—</span>
                          )}
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <StatusBadge status={followUp.status} />
                            {overdue && <StatusBadge status="OVERDUE" />}
                          </div>
                        </td>

                        <td className="px-4 py-3.5 align-top text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            <Link
                              to={`/workspace/follow-ups/${followUp.id}`}
                              state={{ fromSearch: location.search }}
                              aria-label={`View ${primaryLabel}`}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-[#FFFFFF] px-2.5 text-xs font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap"
                            >
                              <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>View</span>
                            </Link>

                            <button
                              type="button"
                              onClick={() => setEditingFollowUp(followUp)}
                              aria-label={`Edit ${primaryLabel}`}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-[#FFFFFF] px-2.5 text-xs font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap"
                            >
                              <Edit3 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>{isPending ? 'Reschedule' : 'Edit'}</span>
                            </button>

                            {isPending && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setActionDialogState({ followUp, action: 'complete' })
                                  }
                                  aria-label={`Complete ${primaryLabel}`}
                                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#0D9488] px-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#0F766E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:bg-[#2DD4BF] dark:text-[#0B1220] dark:hover:bg-[#5EEAD4] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap"
                                >
                                  <CheckCircle2
                                    className="h-3.5 w-3.5 shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span>Complete</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() =>
                                    setActionDialogState({ followUp, action: 'cancel' })
                                  }
                                  aria-label={`Cancel ${primaryLabel}`}
                                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-[#FFFFFF] px-2.5 text-xs font-semibold text-[#102A43] transition-colors hover:border-amber-500/70 hover:bg-amber-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-amber-400/70 dark:hover:bg-amber-950/40 dark:focus-visible:ring-amber-400 whitespace-nowrap"
                                >
                                  <Ban className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                  <span>Cancel</span>
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {meta && (
            <PaginationControls
              meta={meta}
              itemLabel="follow-ups"
              isLoading={followUpsQuery.isFetching}
              onPageChange={handlePageChange}
            />
          )}
        </>
      )}

      <FollowUpFormModal
        isOpen={isCreateOpen}
        mode="create"
        onClose={() => setIsCreateOpen(false)}
        onSuccess={(created) => {
          setIsCreateOpen(false);
          navigate(`/workspace/follow-ups/${created.id}`, {
            state: {
              notice: 'Follow-up scheduled successfully.',
              fromSearch: location.search,
            },
          });
        }}
      />

      <FollowUpFormModal
        isOpen={editingFollowUp !== null}
        mode="edit"
        followUp={editingFollowUp}
        onClose={() => setEditingFollowUp(null)}
        onSuccess={(updated) => {
          setEditingFollowUp(null);
          setStatusNotice(
            `Follow-up due ${formatDateTimeInTimezone(updated.dueAt, workspaceTimezone)} was updated.`
          );
        }}
      />

      <FollowUpActionDialog
        isOpen={actionDialogState !== null}
        followUp={actionDialogState?.followUp ?? null}
        action={actionDialogState?.action ?? null}
        onClose={() => setActionDialogState(null)}
        onSuccess={(updated, action) => {
          setActionDialogState(null);
          setStatusNotice(
            action === 'complete'
              ? `Follow-up due ${formatDateTimeInTimezone(updated.dueAt, workspaceTimezone)} was marked completed.`
              : `Follow-up due ${formatDateTimeInTimezone(updated.dueAt, workspaceTimezone)} was cancelled.`
          );
        }}
      />
    </div>
  );
}
