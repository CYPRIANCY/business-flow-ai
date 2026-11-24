import { AlertCircle, History, Loader2, ShieldCheck, X } from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  EmptyState,
  ErrorAlert,
  FilterToolbar,
  PageHeader,
  PaginationControls,
} from '../../../components';
import {
  ACTIVITY_ENTITY_TYPE_VALUES,
  type ActivityEntityType,
  type ActivityListParams,
  type SortOrder,
} from '../../../types/domain';
import { useAuth } from '../../auth/AuthContext';
import { useActivityList } from '../activity.hooks';
import {
  ACTIVITY_ACTION_OPTIONS,
  ACTIVITY_ENTITY_TYPE_LABELS,
  ACTIVITY_ENTITY_TYPE_OPTIONS,
  ACTIVITY_PAGE_SIZE_OPTIONS,
  ACTIVITY_SORT_OPTIONS,
  isValidActivityEntityId,
  isValidCalendarDateString,
  toWorkspaceDayEndIso,
  toWorkspaceDayStartIso,
} from '../activity.schemas';
import { ActivityEventRow } from '../components/ActivityEventRow';

function parsePositiveInt(raw: string | null, fallback: number, max = 100_000): number {
  if (!raw) return fallback;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > max) return fallback;
  return parsed;
}

function parseEntityTypeFilter(raw: string | null): ActivityEntityType | '' {
  if (raw && (ACTIVITY_ENTITY_TYPE_VALUES as readonly string[]).includes(raw)) {
    return raw as ActivityEntityType;
  }
  return '';
}

function parseActionFilter(raw: string | null): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 80) return '';
  const known = ACTIVITY_ACTION_OPTIONS.find(
    (option) => option.value.toUpperCase() === trimmed.toUpperCase()
  );
  return known ? known.value : trimmed;
}

function parseDateFilter(raw: string | null): string {
  return isValidCalendarDateString(raw) ? raw.trim() : '';
}

function parseEntityIdFilter(raw: string | null): string {
  return isValidActivityEntityId(raw) ? raw.trim() : '';
}

function parseSortOrder(raw: string | null): SortOrder {
  return raw === 'asc' ? 'asc' : 'desc';
}

function parsePageSize(raw: string | null): number {
  const parsed = parsePositiveInt(raw, 20, 100);
  return ACTIVITY_PAGE_SIZE_OPTIONS.includes(
    parsed as (typeof ACTIVITY_PAGE_SIZE_OPTIONS)[number]
  )
    ? parsed
    : 20;
}

export function ActivityHistoryPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { session } = useAuth();
  const filterIdPrefix = useId();

  const workspaceTimezone = session?.workspace.timezone ?? 'Africa/Lagos';

  const page = parsePositiveInt(searchParams.get('page'), 1);
  const pageSize = parsePageSize(searchParams.get('pageSize'));
  const urlSearch = searchParams.get('search') ?? '';
  const entityTypeFilter = parseEntityTypeFilter(searchParams.get('entityType'));
  const actionFilter = parseActionFilter(searchParams.get('action'));
  const fromDateFilter = parseDateFilter(searchParams.get('from'));
  const toDateFilter = parseDateFilter(searchParams.get('to'));
  const entityIdFilter = parseEntityIdFilter(searchParams.get('entityId'));
  const actorIdFilter = parseEntityIdFilter(searchParams.get('actorId'));
  const sortOrder = parseSortOrder(searchParams.get('sortOrder'));

  const [searchInput, setSearchInput] = useState(urlSearch);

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

  const fromIso = useMemo(
    () => toWorkspaceDayStartIso(fromDateFilter, workspaceTimezone),
    [fromDateFilter, workspaceTimezone]
  );

  const toIso = useMemo(
    () => toWorkspaceDayEndIso(toDateFilter, workspaceTimezone),
    [toDateFilter, workspaceTimezone]
  );

  const hasInvalidDateRange = useMemo(() => {
    if (!fromDateFilter || !toDateFilter) return false;
    if (fromDateFilter > toDateFilter) return true;
    if (fromIso && toIso) {
      return new Date(fromIso).getTime() > new Date(toIso).getTime();
    }
    return false;
  }, [fromDateFilter, toDateFilter, fromIso, toIso]);

  const queryParams = useMemo<ActivityListParams>(
    () => ({
      page,
      pageSize,
      ...(urlSearch.trim() ? { search: urlSearch.trim() } : {}),
      ...(entityTypeFilter ? { entityType: entityTypeFilter } : {}),
      ...(actionFilter ? { action: actionFilter } : {}),
      ...(entityIdFilter ? { entityId: entityIdFilter } : {}),
      ...(actorIdFilter ? { actorId: actorIdFilter } : {}),
      ...(fromIso ? { from: fromIso } : {}),
      ...(toIso ? { to: toIso } : {}),
      sortOrder,
    }),
    [
      page,
      pageSize,
      urlSearch,
      entityTypeFilter,
      actionFilter,
      entityIdFilter,
      actorIdFilter,
      fromIso,
      toIso,
      sortOrder,
    ]
  );

  const activityQuery = useActivityList(queryParams, {
    enabled: !hasInvalidDateRange,
  });

  const hasActiveFilters = Boolean(
    urlSearch.trim() ||
      entityTypeFilter ||
      actionFilter ||
      fromDateFilter ||
      toDateFilter ||
      entityIdFilter ||
      actorIdFilter ||
      sortOrder !== 'desc'
  );

  const updateUrlParams = (
    updater: (next: URLSearchParams) => void,
    options: { resetPage?: boolean } = {}
  ) => {
    const { resetPage = true } = options;
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      updater(next);
      if (resetPage) {
        next.set('page', '1');
      }
      return next;
    });
  };

  const handleResetFilters = () => {
    setSearchInput('');
    setSearchParams((prev) => {
      const next = new URLSearchParams();
      const preservedPageSize = prev.get('pageSize');
      if (preservedPageSize && parsePageSize(preservedPageSize) !== 20) {
        next.set('pageSize', preservedPageSize);
      }
      return next;
    });
  };

  const handleClearDateRange = () => {
    updateUrlParams((next) => {
      next.delete('from');
      next.delete('to');
    });
  };

  const items = activityQuery.data?.items ?? [];
  const meta = activityQuery.data?.meta;

  const hasContextualChips = Boolean(entityIdFilter || actorIdFilter);
  const customActionInUrl =
    actionFilter &&
    !ACTIVITY_ACTION_OPTIONS.some(
      (opt) => opt.value.toUpperCase() === actionFilter.toUpperCase()
    );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Activity History"
        subtitle="Chronological audit trail of workspace changes across customers, enquiries, tasks, and follow-ups."
        breadcrumbs={[
          { label: 'Overview', to: '/workspace' },
          { label: 'Activity History' },
        ]}
        actions={
          <div className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-slate-200 bg-[#F0FDFA] px-3 py-1.5 text-xs font-medium text-[#0D9488] dark:border-[#2DD4BF]/30 dark:bg-[#0D9488]/15 dark:text-[#2DD4BF]">
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Read-only audit log · {workspaceTimezone}</span>
          </div>
        }
      />

      <FilterToolbar
        searchValue={searchInput}
        onSearchChange={setSearchInput}
        searchPlaceholder="Search activity summaries..."
        searchLabel="Search activity summaries"
        hasActiveFilters={hasActiveFilters}
        onReset={handleResetFilters}
        filters={
          <>
            <div className="min-w-[140px]">
              <label htmlFor={`${filterIdPrefix}-entity-type`} className="sr-only">
                Filter by entity type
              </label>
              <select
                id={`${filterIdPrefix}-entity-type`}
                aria-label="Filter by entity type"
                value={entityTypeFilter}
                onChange={(event) =>
                  updateUrlParams((next) => {
                    const value = event.target.value;
                    if (value) {
                      next.set('entityType', value);
                    } else {
                      next.delete('entityType');
                    }
                  })
                }
                className="h-11 w-full rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-sm text-[#102A43] transition-colors focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25"
              >
                <option value="">All entities</option>
                {ACTIVITY_ENTITY_TYPE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-[175px]">
              <label htmlFor={`${filterIdPrefix}-action`} className="sr-only">
                Filter by action
              </label>
              <select
                id={`${filterIdPrefix}-action`}
                aria-label="Filter by action"
                value={actionFilter}
                onChange={(event) =>
                  updateUrlParams((next) => {
                    const value = event.target.value;
                    if (value) {
                      next.set('action', value);
                    } else {
                      next.delete('action');
                    }
                  })
                }
                className="h-11 w-full rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-sm text-[#102A43] transition-colors focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25"
              >
                <option value="">All actions</option>
                {customActionInUrl && (
                  <option value={actionFilter}>{actionFilter}</option>
                )}
                {ACTIVITY_ACTION_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div>
                <label htmlFor={`${filterIdPrefix}-from`} className="sr-only">
                  From date
                </label>
                <input
                  id={`${filterIdPrefix}-from`}
                  type="date"
                  aria-label="From date"
                  value={fromDateFilter}
                  onChange={(event) =>
                    updateUrlParams((next) => {
                      const value = event.target.value;
                      if (value && isValidCalendarDateString(value)) {
                        next.set('from', value);
                      } else {
                        next.delete('from');
                      }
                    })
                  }
                  className={`h-11 rounded-lg border bg-[#FFFFFF] px-3 text-sm text-[#102A43] transition-colors focus:outline-none focus:ring-2 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] ${
                    hasInvalidDateRange
                      ? 'border-red-400 focus:border-red-500 focus:ring-red-500/25 dark:border-red-500/70'
                      : 'border-slate-300 focus:border-[#0D9488] focus:ring-[#0D9488]/25 dark:border-slate-600 dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25'
                  }`}
                />
              </div>

              <span className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]">to</span>

              <div>
                <label htmlFor={`${filterIdPrefix}-to`} className="sr-only">
                  To date
                </label>
                <input
                  id={`${filterIdPrefix}-to`}
                  type="date"
                  aria-label="To date"
                  value={toDateFilter}
                  onChange={(event) =>
                    updateUrlParams((next) => {
                      const value = event.target.value;
                      if (value && isValidCalendarDateString(value)) {
                        next.set('to', value);
                      } else {
                        next.delete('to');
                      }
                    })
                  }
                  className={`h-11 rounded-lg border bg-[#FFFFFF] px-3 text-sm text-[#102A43] transition-colors focus:outline-none focus:ring-2 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] ${
                    hasInvalidDateRange
                      ? 'border-red-400 focus:border-red-500 focus:ring-red-500/25 dark:border-red-500/70'
                      : 'border-slate-300 focus:border-[#0D9488] focus:ring-[#0D9488]/25 dark:border-slate-600 dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25'
                  }`}
                />
              </div>
            </div>
          </>
        }
        sortControl={
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="min-w-[140px]">
              <label htmlFor={`${filterIdPrefix}-sort`} className="sr-only">
                Sort order
              </label>
              <select
                id={`${filterIdPrefix}-sort`}
                aria-label="Sort order"
                value={sortOrder}
                onChange={(event) =>
                  updateUrlParams((next) => {
                    const value = event.target.value;
                    if (value === 'asc') {
                      next.set('sortOrder', 'asc');
                    } else {
                      next.delete('sortOrder');
                    }
                  })
                }
                className="h-11 w-full rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-sm text-[#102A43] transition-colors focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25"
              >
                {ACTIVITY_SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-[115px]">
              <label htmlFor={`${filterIdPrefix}-page-size`} className="sr-only">
                Events per page
              </label>
              <select
                id={`${filterIdPrefix}-page-size`}
                aria-label="Events per page"
                value={String(pageSize)}
                onChange={(event) =>
                  updateUrlParams((next) => {
                    const nextSize = parsePageSize(event.target.value);
                    if (nextSize === 20) {
                      next.delete('pageSize');
                    } else {
                      next.set('pageSize', String(nextSize));
                    }
                  })
                }
                className="h-11 w-full rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-sm text-[#102A43] transition-colors focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25"
              >
                {ACTIVITY_PAGE_SIZE_OPTIONS.map((option) => (
                  <option key={option} value={String(option)}>
                    {option} / page
                  </option>
                ))}
              </select>
            </div>
          </div>
        }
      />

      {hasContextualChips && (
        <div
          aria-label="Contextual filters"
          className="flex flex-wrap items-center gap-2"
        >
          {entityIdFilter && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#0D9488]/30 bg-[#F0FDFA] px-3 py-1.5 text-xs font-semibold text-[#0D9488] dark:border-[#2DD4BF]/35 dark:bg-[#0D9488]/20 dark:text-[#2DD4BF]">
              <span>
                {entityTypeFilter
                  ? `${ACTIVITY_ENTITY_TYPE_LABELS[entityTypeFilter]} ID: ${entityIdFilter}`
                  : `Entity ID: ${entityIdFilter}`}
              </span>
              <button
                type="button"
                aria-label="Remove entity ID filter"
                onClick={() =>
                  updateUrlParams((next) => {
                    next.delete('entityId');
                  })
                }
                className="inline-flex h-5 w-5 items-center justify-center rounded transition-colors hover:bg-[#0D9488]/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:hover:bg-[#2DD4BF]/20 dark:focus-visible:ring-[#2DD4BF]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </span>
          )}

          {actorIdFilter && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#0D9488]/30 bg-[#F0FDFA] px-3 py-1.5 text-xs font-semibold text-[#0D9488] dark:border-[#2DD4BF]/35 dark:bg-[#0D9488]/20 dark:text-[#2DD4BF]">
              <span>Actor ID: {actorIdFilter}</span>
              <button
                type="button"
                aria-label="Remove actor filter"
                onClick={() =>
                  updateUrlParams((next) => {
                    next.delete('actorId');
                  })
                }
                className="inline-flex h-5 w-5 items-center justify-center rounded transition-colors hover:bg-[#0D9488]/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:hover:bg-[#2DD4BF]/20 dark:focus-visible:ring-[#2DD4BF]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </span>
          )}
        </div>
      )}

      {hasInvalidDateRange ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm text-red-900 dark:border-red-400/40 dark:bg-red-950/50 dark:text-red-100 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <AlertCircle
              className="mt-0.5 h-5 w-5 shrink-0 text-red-600 dark:text-red-400"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold">Invalid date range</p>
              <p className="mt-0.5 text-red-800 dark:text-red-200">
                Start date must be on or before end date before querying activity events.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClearDateRange}
            className="inline-flex min-h-[38px] shrink-0 items-center justify-center rounded-lg border border-red-300 bg-white px-3.5 text-xs font-semibold text-red-800 transition-colors hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 dark:border-red-400/50 dark:bg-red-950 dark:text-red-100 dark:hover:bg-red-900/80 dark:focus-visible:ring-red-400"
          >
            Reset date range
          </button>
        </div>
      ) : activityQuery.isLoading ? (
        <div
          role="status"
          aria-live="polite"
          className="flex min-h-[240px] flex-col items-center justify-center rounded-2xl border border-slate-200 bg-[#FFFFFF] p-8 text-center dark:border-slate-700/80 dark:bg-[#172337]"
        >
          <Loader2
            className="h-7 w-7 animate-spin text-[#0D9488] dark:text-[#2DD4BF]"
            aria-hidden="true"
          />
          <p className="mt-3 text-sm font-medium text-[#64748B] dark:text-[#CBD5E1]">
            Loading activity history...
          </p>
        </div>
      ) : activityQuery.isError ? (
        <ErrorAlert
          title="Unable to load activity history"
          error={activityQuery.error}
          onRetry={() => {
            void activityQuery.refetch();
          }}
        />
      ) : items.length === 0 ? (
        hasActiveFilters ? (
          <EmptyState
            icon={<History className="h-6 w-6" aria-hidden="true" />}
            title="No matching activity events"
            description="Try adjusting your search query, entity filter, action filter, or date range to see matching workspace events."
            action={
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex min-h-[42px] items-center justify-center rounded-lg border border-slate-300 bg-[#FFFFFF] px-4 text-sm font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF]"
              >
                Clear filters
              </button>
            }
          />
        ) : (
          <EmptyState
            icon={<History className="h-6 w-6" aria-hidden="true" />}
            title="No activity recorded yet"
            description="Workspace events are automatically logged whenever customers, enquiries, tasks, or follow-ups are created or updated."
          />
        )
      ) : (
        <div className="space-y-4">
          {activityQuery.isFetching && (
            <div className="flex items-center gap-2 text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0D9488] dark:text-[#2DD4BF]" aria-hidden="true" />
              <span>Updating activity feed...</span>
            </div>
          )}

          <ol aria-label="Workspace activity timeline" className="space-y-3">
            {items.map((event) => (
              <li key={event.id}>
                <ActivityEventRow event={event} timezone={workspaceTimezone} />
              </li>
            ))}
          </ol>

          {meta && (
            <PaginationControls
              meta={meta}
              isLoading={activityQuery.isFetching}
              itemLabel="activity events"
              onPageChange={(nextPage) =>
                updateUrlParams(
                  (next) => {
                    next.set('page', String(nextPage));
                  },
                  { resetPage: false }
                )
              }
            />
          )}
        </div>
      )}
    </div>
  );
}
