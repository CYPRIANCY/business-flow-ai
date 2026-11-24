import {
  Archive,
  ArchiveRestore,
  Building2,
  CheckCircle2,
  CheckSquare,
  Edit3,
  Eye,
  Loader2,
  MessageSquareMore,
  Plus,
  UserCheck,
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
  TASK_PRIORITY_VALUES,
  TASK_STATUS_VALUES,
  type SortOrder,
  type TaskDto,
  type TaskListParams,
  type TaskPriority,
  type TaskStatus,
} from '../../../types/domain';
import { formatDateTimeInTimezone } from '../../../utils/formatters';
import { useAuth } from '../../auth/AuthContext';
import { TaskArchiveDialog } from '../components/TaskArchiveDialog';
import { TaskFormModal } from '../components/TaskFormModal';
import {
  useTaskFilterCustomerOptions,
  useTaskFilterEnquiryOptions,
  useTasksList,
} from '../tasks.hooks';
import {
  TASK_ARCHIVE_FILTER_OPTIONS,
  TASK_OVERDUE_FILTER_OPTIONS,
  TASK_PAGE_SIZE_OPTIONS,
  TASK_PRIORITY_OPTIONS,
  TASK_SORT_PRESETS,
  TASK_STATUS_OPTIONS,
  isTaskOverdue,
  isValidTaskId,
  type TaskArchiveFilter,
  type TaskOverdueFilter,
  type TaskSortBy,
} from '../tasks.schemas';

function parsePositiveInt(raw: string | null, fallback: number, max = 100_000): number {
  if (!raw) return fallback;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > max) return fallback;
  return parsed;
}

function parseArchiveFilter(raw: string | null): TaskArchiveFilter {
  if (raw === 'all' || raw === 'archived') return raw;
  return 'active';
}

function parseOverdueFilter(raw: string | null): TaskOverdueFilter {
  if (raw === 'overdue' || raw === 'onTrack') return raw;
  return 'all';
}

function parseStatusFilter(raw: string | null): TaskStatus | '' {
  if (raw && (TASK_STATUS_VALUES as readonly string[]).includes(raw)) {
    return raw as TaskStatus;
  }
  return '';
}

function parsePriorityFilter(raw: string | null): TaskPriority | '' {
  if (raw && (TASK_PRIORITY_VALUES as readonly string[]).includes(raw)) {
    return raw as TaskPriority;
  }
  return '';
}

function parseEntityFilter(raw: string | null): string {
  return isValidTaskId(raw) ? raw.trim() : '';
}

function parseSortBy(raw: string | null): TaskSortBy {
  if (
    raw === 'updatedAt' ||
    raw === 'dueAt' ||
    raw === 'priority' ||
    raw === 'status' ||
    raw === 'title'
  ) {
    return raw;
  }
  return 'createdAt';
}

function parseSortOrder(raw: string | null): SortOrder {
  if (raw === 'asc') return 'asc';
  return 'desc';
}

function parsePageSize(raw: string | null): number {
  const parsed = parsePositiveInt(raw, 20, 100);
  return TASK_PAGE_SIZE_OPTIONS.includes(parsed as (typeof TASK_PAGE_SIZE_OPTIONS)[number])
    ? parsed
    : 20;
}

export function TasksListPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { session } = useAuth();
  const filterIdPrefix = useId();

  const workspaceTimezone = session?.workspace.timezone ?? 'Africa/Lagos';
  const currentUserId = session?.user.id ?? '';

  const page = parsePositiveInt(searchParams.get('page'), 1);
  const pageSize = parsePageSize(searchParams.get('pageSize'));
  const urlSearch = searchParams.get('search') ?? '';
  const statusFilter = parseStatusFilter(searchParams.get('status'));
  const priorityFilter = parsePriorityFilter(searchParams.get('priority'));
  const customerIdFilter = parseEntityFilter(searchParams.get('customerId'));
  const enquiryIdFilter = parseEntityFilter(searchParams.get('enquiryId'));
  const assigneeFilter = searchParams.get('assignee') === 'me' ? 'me' : '';
  const overdueFilter = parseOverdueFilter(searchParams.get('overdue'));
  const archiveFilter = parseArchiveFilter(searchParams.get('archive'));
  const sortBy = parseSortBy(searchParams.get('sortBy'));
  const sortOrder = parseSortOrder(searchParams.get('sortOrder'));
  const sortValue = `${sortBy}:${sortOrder}`;

  const [searchInput, setSearchInput] = useState(urlSearch);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskDto | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<TaskDto | null>(null);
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

  const queryParams = useMemo<TaskListParams>(() => {
    const params: TaskListParams = {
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
    if (priorityFilter) {
      params.priority = priorityFilter;
    }
    if (customerIdFilter) {
      params.customerId = customerIdFilter;
    }
    if (enquiryIdFilter) {
      params.enquiryId = enquiryIdFilter;
    }
    if (assigneeFilter === 'me' && currentUserId) {
      params.assigneeId = currentUserId;
    }
    if (overdueFilter === 'overdue') {
      params.overdue = true;
    } else if (overdueFilter === 'onTrack') {
      params.overdue = false;
    }

    if (archiveFilter === 'all') {
      params.includeArchived = true;
    } else if (archiveFilter === 'archived') {
      params.archived = true;
    }

    return params;
  }, [
    page,
    pageSize,
    sortBy,
    sortOrder,
    urlSearch,
    statusFilter,
    priorityFilter,
    customerIdFilter,
    enquiryIdFilter,
    assigneeFilter,
    currentUserId,
    overdueFilter,
    archiveFilter,
  ]);

  const tasksQuery = useTasksList(queryParams);
  const customerFilterOptionsQuery = useTaskFilterCustomerOptions();
  const enquiryFilterOptionsQuery = useTaskFilterEnquiryOptions();

  const customerFilterOptions = customerFilterOptionsQuery.data ?? [];
  const enquiryFilterOptions = enquiryFilterOptionsQuery.data ?? [];

  const hasActiveFilters =
    urlSearch.trim().length > 0 ||
    statusFilter !== '' ||
    priorityFilter !== '' ||
    customerIdFilter !== '' ||
    enquiryIdFilter !== '' ||
    assigneeFilter !== '' ||
    overdueFilter !== 'all' ||
    archiveFilter !== 'active' ||
    sortBy !== 'createdAt' ||
    sortOrder !== 'desc' ||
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
      TASK_SORT_PRESETS.find((item) => item.value === presetValue) ?? TASK_SORT_PRESETS[0];
    updateUrlParams((next) => {
      if (preset.sortBy === 'createdAt' && preset.sortOrder === 'desc') {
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

  const items = tasksQuery.data?.items ?? [];
  const meta = tasksQuery.data?.meta;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Tasks"
        subtitle="Manage operational deliverables, priorities, due dates, and linked client work."
        actions={
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#0D9488] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0F766E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:bg-[#2DD4BF] dark:text-[#0B1220] dark:hover:bg-[#5EEAD4] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Add Task</span>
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
        searchLabel="Search tasks by title, description, customer, or enquiry"
        searchPlaceholder="Search title, description, customer, or enquiry..."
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
                aria-label="Task status filter"
                value={statusFilter}
                onChange={(event) => handleParamChange('status', event.target.value)}
                className="h-11 rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-xs font-medium text-[#102A43] focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25 sm:text-sm"
              >
                <option value="">All statuses</option>
                {TASK_STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor={`${filterIdPrefix}-priority`}
                className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1] whitespace-nowrap"
              >
                Priority
              </label>
              <select
                id={`${filterIdPrefix}-priority`}
                aria-label="Task priority filter"
                value={priorityFilter}
                onChange={(event) => handleParamChange('priority', event.target.value)}
                className="h-11 rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-xs font-medium text-[#102A43] focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25 sm:text-sm"
              >
                <option value="">All priorities</option>
                {TASK_PRIORITY_OPTIONS.map((option) => (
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
                aria-label="Task customer filter"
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
                aria-label="Task enquiry filter"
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
                htmlFor={`${filterIdPrefix}-assignee`}
                className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1] whitespace-nowrap"
              >
                Assignee
              </label>
              <select
                id={`${filterIdPrefix}-assignee`}
                aria-label="Task assignee filter"
                value={assigneeFilter}
                onChange={(event) => handleParamChange('assignee', event.target.value)}
                className="h-11 rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-xs font-medium text-[#102A43] focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25 sm:text-sm"
              >
                <option value="">All assignees</option>
                <option value="me">Assigned to me</option>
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
                aria-label="Task due schedule filter"
                value={overdueFilter}
                onChange={(event) => handleParamChange('overdue', event.target.value, 'all')}
                className="h-11 rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-xs font-medium text-[#102A43] focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25 sm:text-sm"
              >
                {TASK_OVERDUE_FILTER_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor={`${filterIdPrefix}-archive`}
                className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1] whitespace-nowrap"
              >
                Visibility
              </label>
              <select
                id={`${filterIdPrefix}-archive`}
                aria-label="Task archive visibility filter"
                value={archiveFilter}
                onChange={(event) => handleParamChange('archive', event.target.value, 'active')}
                className="h-11 rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-xs font-medium text-[#102A43] focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25 sm:text-sm"
              >
                {TASK_ARCHIVE_FILTER_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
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
                aria-label="Tasks per page"
                value={pageSize}
                onChange={(event) => handlePageSizeChange(Number(event.target.value))}
                className="h-11 rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-xs font-medium text-[#102A43] tabular-nums focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25 sm:text-sm"
              >
                {TASK_PAGE_SIZE_OPTIONS.map((option) => (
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
              aria-label="Sort tasks"
              value={sortValue}
              onChange={(event) => handleSortChange(event.target.value)}
              className="h-11 rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-xs font-medium text-[#102A43] focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25 sm:text-sm"
            >
              {TASK_SORT_PRESETS.map((preset) => (
                <option key={preset.value} value={preset.value}>
                  {preset.label}
                </option>
              ))}
            </select>
          </div>
        }
      />

      {tasksQuery.isPending ? (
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
            Loading tasks...
          </p>
        </div>
      ) : tasksQuery.isError ? (
        <ErrorAlert
          title="Unable to load tasks"
          error={tasksQuery.error}
          onRetry={() => void tasksQuery.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          title={hasActiveFilters ? 'No matching tasks found' : 'No tasks yet'}
          description={
            hasActiveFilters
              ? 'Try adjusting your search query, status, priority, customer, enquiry, or archive visibility filter.'
              : 'Create your first operational task to track deliverables, deadlines, and client actions.'
          }
          icon={<CheckSquare className="h-6 w-6" aria-hidden="true" />}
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
                <span>Add Task</span>
              </button>
            )
          }
        />
      ) : (
        <>
          {/* Mobile & small-tablet card list */}
          <ul className="space-y-3 md:hidden" aria-label="Tasks list">
            {items.map((task) => {
              const isArchived = task.archivedAt !== null;
              const overdue = isTaskOverdue(task);
              return (
                <li
                  key={task.id}
                  className={`rounded-2xl border p-4 transition-colors ${
                    isArchived
                      ? 'border-slate-200/90 bg-slate-50/80 dark:border-slate-700/70 dark:bg-[#131D2E]'
                      : 'border-slate-200 bg-[#FFFFFF] dark:border-slate-700/80 dark:bg-[#172337]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0">
                      <Link
                        to={`/workspace/tasks/${task.id}`}
                        state={{ fromSearch: location.search }}
                        className="block break-words text-base font-semibold text-[#102A43] hover:text-[#0D9488] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:text-[#F8FAFC] dark:hover:text-[#2DD4BF] dark:focus-visible:ring-[#2DD4BF] rounded"
                      >
                        {task.title}
                      </Link>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                      <StatusBadge status={task.status} />
                      <StatusBadge status={task.priority} />
                      {overdue && <StatusBadge status="OVERDUE" />}
                      {isArchived && <StatusBadge status="ARCHIVED" />}
                    </div>
                  </div>

                  <dl className="mt-3 space-y-1.5 text-xs text-[#64748B] dark:text-[#CBD5E1]">
                    {task.customer && (
                      <div className="flex items-center gap-2 min-w-0">
                        <dt className="sr-only">Customer</dt>
                        <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <dd className="truncate">
                          <Link
                            to={`/workspace/customers/${task.customer.id}`}
                            className="font-medium text-[#102A43] hover:text-[#0D9488] hover:underline dark:text-[#F8FAFC] dark:hover:text-[#2DD4BF]"
                          >
                            {task.customer.name}
                          </Link>
                          {task.customer.archivedAt && ' (Archived)'}
                        </dd>
                      </div>
                    )}

                    {task.enquiry && (
                      <div className="flex items-center gap-2 min-w-0">
                        <dt className="sr-only">Enquiry</dt>
                        <MessageSquareMore className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <dd className="truncate">
                          <Link
                            to={`/workspace/enquiries/${task.enquiry.id}`}
                            className="font-medium text-[#102A43] hover:text-[#0D9488] hover:underline dark:text-[#F8FAFC] dark:hover:text-[#2DD4BF]"
                          >
                            {task.enquiry.title}
                          </Link>
                          {task.enquiry.archivedAt && ' (Archived)'}
                        </dd>
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <dt>Assignee</dt>
                      <dd className="inline-flex items-center gap-1 font-medium text-[#102A43] dark:text-[#F8FAFC]">
                        <UserCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{task.assignee ? task.assignee.name : 'Unassigned'}</span>
                      </dd>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <dt>Due date</dt>
                      <dd className="tabular-nums">
                        {task.dueAt
                          ? formatDateTimeInTimezone(task.dueAt, workspaceTimezone)
                          : 'No due date'}
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3 dark:border-slate-700/80">
                    <Link
                      to={`/workspace/tasks/${task.id}`}
                      state={{ fromSearch: location.search }}
                      className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-xs font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap"
                    >
                      <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>View</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => setEditingTask(task)}
                      aria-label={`Edit ${task.title}`}
                      className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-xs font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap"
                    >
                      <Edit3 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setArchiveTarget(task)}
                      aria-label={`${isArchived ? 'Restore' : 'Archive'} ${task.title}`}
                      className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-xs font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap"
                    >
                      {isArchived ? (
                        <ArchiveRestore className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <Archive className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      )}
                      <span>{isArchived ? 'Restore' : 'Archive'}</span>
                    </button>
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
                      Task
                    </th>
                    <th scope="col" className="px-4 py-3.5">
                      Linked CRM Records
                    </th>
                    <th scope="col" className="px-4 py-3.5">
                      Status &amp; Priority
                    </th>
                    <th scope="col" className="px-4 py-3.5">
                      Assignee
                    </th>
                    <th scope="col" className="px-4 py-3.5">
                      Due Date
                    </th>
                    <th scope="col" className="px-4 py-3.5 text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700/80">
                  {items.map((task) => {
                    const isArchived = task.archivedAt !== null;
                    const overdue = isTaskOverdue(task);
                    return (
                      <tr
                        key={task.id}
                        className={
                          isArchived
                            ? 'bg-slate-50/70 dark:bg-[#131D2E]/80'
                            : 'hover:bg-[#F0FDFA]/40 dark:hover:bg-[#0F1A2B]/40'
                        }
                      >
                        <td className="px-4 py-3.5 align-top">
                          <Link
                            to={`/workspace/tasks/${task.id}`}
                            state={{ fromSearch: location.search }}
                            className="font-semibold text-[#102A43] hover:text-[#0D9488] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:text-[#F8FAFC] dark:hover:text-[#2DD4BF] dark:focus-visible:ring-[#2DD4BF] rounded"
                          >
                            {task.title}
                          </Link>
                          {task.description && (
                            <p className="mt-0.5 line-clamp-1 max-w-xs text-xs text-[#64748B] dark:text-[#CBD5E1]">
                              {task.description}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-3.5 align-top text-xs">
                          {task.customer || task.enquiry ? (
                            <div className="space-y-1">
                              {task.customer && (
                                <div>
                                  <Link
                                    to={`/workspace/customers/${task.customer.id}`}
                                    className="font-medium text-[#102A43] hover:text-[#0D9488] hover:underline dark:text-[#F8FAFC] dark:hover:text-[#2DD4BF] rounded"
                                  >
                                    {task.customer.name}
                                  </Link>
                                  {task.customer.archivedAt && (
                                    <span className="text-[#64748B] dark:text-[#CBD5E1]">
                                      {' '}
                                      · Archived
                                    </span>
                                  )}
                                </div>
                              )}
                              {task.enquiry && (
                                <div className="text-[#64748B] dark:text-[#CBD5E1]">
                                  Enquiry:{' '}
                                  <Link
                                    to={`/workspace/enquiries/${task.enquiry.id}`}
                                    className="font-medium text-[#0D9488] hover:underline dark:text-[#2DD4BF] rounded"
                                  >
                                    {task.enquiry.title}
                                  </Link>
                                  {task.enquiry.archivedAt && ' · Archived'}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-[#64748B] dark:text-[#CBD5E1]">Standalone</span>
                          )}
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <StatusBadge status={task.status} />
                            <StatusBadge status={task.priority} />
                            {overdue && <StatusBadge status="OVERDUE" />}
                            {isArchived && <StatusBadge status="ARCHIVED" />}
                          </div>
                        </td>

                        <td className="px-4 py-3.5 align-top text-xs font-medium text-[#102A43] dark:text-[#F8FAFC] whitespace-nowrap">
                          {task.assignee ? (
                            task.assignee.name
                          ) : (
                            <span className="font-normal text-[#64748B] dark:text-[#CBD5E1]">
                              Unassigned
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3.5 align-top text-xs text-[#64748B] dark:text-[#CBD5E1] tabular-nums whitespace-nowrap">
                          {task.dueAt ? (
                            formatDateTimeInTimezone(task.dueAt, workspaceTimezone)
                          ) : (
                            <span>—</span>
                          )}
                        </td>

                        <td className="px-4 py-3.5 align-top text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            <Link
                              to={`/workspace/tasks/${task.id}`}
                              state={{ fromSearch: location.search }}
                              aria-label={`View ${task.title}`}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-[#FFFFFF] px-2.5 text-xs font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap"
                            >
                              <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>View</span>
                            </Link>

                            <button
                              type="button"
                              onClick={() => setEditingTask(task)}
                              aria-label={`Edit ${task.title}`}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-[#FFFFFF] px-2.5 text-xs font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap"
                            >
                              <Edit3 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>Edit</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setArchiveTarget(task)}
                              aria-label={`${isArchived ? 'Restore' : 'Archive'} ${task.title}`}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-[#FFFFFF] px-2.5 text-xs font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap"
                            >
                              {isArchived ? (
                                <ArchiveRestore
                                  className="h-3.5 w-3.5 shrink-0"
                                  aria-hidden="true"
                                />
                              ) : (
                                <Archive className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              )}
                              <span>{isArchived ? 'Restore' : 'Archive'}</span>
                            </button>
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
              itemLabel="tasks"
              isLoading={tasksQuery.isFetching}
              onPageChange={handlePageChange}
            />
          )}
        </>
      )}

      <TaskFormModal
        isOpen={isCreateOpen}
        mode="create"
        onClose={() => setIsCreateOpen(false)}
        onSuccess={(created) => {
          setIsCreateOpen(false);
          navigate(`/workspace/tasks/${created.id}`, {
            state: {
              notice: `Task "${created.title}" was created successfully.`,
              fromSearch: location.search,
            },
          });
        }}
      />

      <TaskFormModal
        isOpen={editingTask !== null}
        mode="edit"
        task={editingTask}
        onClose={() => setEditingTask(null)}
        onSuccess={(updated) => {
          setEditingTask(null);
          setStatusNotice(`Task "${updated.title}" was updated.`);
        }}
      />

      <TaskArchiveDialog
        isOpen={archiveTarget !== null}
        task={archiveTarget}
        onClose={() => setArchiveTarget(null)}
        onSuccess={(updated) => {
          setArchiveTarget(null);
          setStatusNotice(
            updated.archivedAt
              ? `Task "${updated.title}" has been archived.`
              : `Task "${updated.title}" has been restored.`
          );
        }}
      />
    </div>
  );
}
