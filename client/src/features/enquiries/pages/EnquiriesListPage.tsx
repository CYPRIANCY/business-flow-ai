import {
  Archive,
  ArchiveRestore,
  Building2,
  CheckCircle2,
  Edit3,
  Eye,
  Loader2,
  MessageSquareMore,
  Plus,
  User,
} from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  CurrencySummaryStrip,
  EmptyState,
  ErrorAlert,
  FilterToolbar,
  PageHeader,
  PaginationControls,
  StatusBadge,
} from '../../../components';
import {
  ENQUIRY_STATUS_VALUES,
  SUPPORTED_CURRENCIES,
  type CurrencyCode,
  type EnquiryDto,
  type EnquiryListParams,
  type EnquiryStatus,
  type SortOrder,
} from '../../../types/domain';
import { formatDateTimeInTimezone, formatMoney } from '../../../utils/formatters';
import { useAuth } from '../../auth/AuthContext';
import { EnquiryArchiveDialog } from '../components/EnquiryArchiveDialog';
import { EnquiryFormModal } from '../components/EnquiryFormModal';
import { useEnquiriesList } from '../enquiries.hooks';
import {
  ENQUIRY_ARCHIVE_FILTER_OPTIONS,
  ENQUIRY_PAGE_SIZE_OPTIONS,
  ENQUIRY_SORT_PRESETS,
  ENQUIRY_STATUS_OPTIONS,
  type EnquiryArchiveFilter,
  type EnquirySortBy,
} from '../enquiries.schemas';

function parsePositiveInt(raw: string | null, fallback: number, max = 100_000): number {
  if (!raw) return fallback;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > max) return fallback;
  return parsed;
}

function parseArchiveFilter(raw: string | null): EnquiryArchiveFilter {
  if (raw === 'all' || raw === 'archived') return raw;
  return 'active';
}

function parseStatusFilter(raw: string | null): EnquiryStatus | '' {
  if (raw && (ENQUIRY_STATUS_VALUES as readonly string[]).includes(raw)) {
    return raw as EnquiryStatus;
  }
  return '';
}

function parseCurrencyFilter(raw: string | null): CurrencyCode | '' {
  if (raw && (SUPPORTED_CURRENCIES as readonly string[]).includes(raw)) {
    return raw as CurrencyCode;
  }
  return '';
}

function parseSortBy(raw: string | null): EnquirySortBy {
  if (
    raw === 'createdAt' ||
    raw === 'updatedAt' ||
    raw === 'estimatedValue' ||
    raw === 'title' ||
    raw === 'status'
  ) {
    return raw;
  }
  return 'receivedAt';
}

function parseSortOrder(raw: string | null): SortOrder {
  if (raw === 'asc') return 'asc';
  return 'desc';
}

function parsePageSize(raw: string | null): number {
  const parsed = parsePositiveInt(raw, 20, 100);
  return ENQUIRY_PAGE_SIZE_OPTIONS.includes(parsed as (typeof ENQUIRY_PAGE_SIZE_OPTIONS)[number])
    ? parsed
    : 20;
}

export function EnquiriesListPage() {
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
  const currencyFilter = parseCurrencyFilter(searchParams.get('currency'));
  const archiveFilter = parseArchiveFilter(searchParams.get('archive'));
  const sortBy = parseSortBy(searchParams.get('sortBy'));
  const sortOrder = parseSortOrder(searchParams.get('sortOrder'));
  const sortValue = `${sortBy}:${sortOrder}`;

  const [searchInput, setSearchInput] = useState(urlSearch);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingEnquiry, setEditingEnquiry] = useState<EnquiryDto | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<EnquiryDto | null>(null);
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

  const queryParams = useMemo<EnquiryListParams>(() => {
    const params: EnquiryListParams = {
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
    if (currencyFilter) {
      params.currency = currencyFilter;
    }

    if (archiveFilter === 'all') {
      params.includeArchived = true;
    } else if (archiveFilter === 'archived') {
      params.archived = true;
    }

    return params;
  }, [page, pageSize, sortBy, sortOrder, urlSearch, statusFilter, currencyFilter, archiveFilter]);

  const enquiriesQuery = useEnquiriesList(queryParams);

  const hasActiveFilters =
    urlSearch.trim().length > 0 ||
    statusFilter !== '' ||
    currencyFilter !== '' ||
    archiveFilter !== 'active' ||
    sortBy !== 'receivedAt' ||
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

  const handleStatusFilterChange = (value: EnquiryStatus | '') => {
    updateUrlParams((next) => {
      if (!value) {
        next.delete('status');
      } else {
        next.set('status', value);
      }
      next.set('page', '1');
    });
  };

  const handleCurrencyFilterChange = (value: CurrencyCode | '') => {
    updateUrlParams((next) => {
      if (!value) {
        next.delete('currency');
      } else {
        next.set('currency', value);
      }
      next.set('page', '1');
    });
  };

  const handleArchiveFilterChange = (value: EnquiryArchiveFilter) => {
    updateUrlParams((next) => {
      if (value === 'active') {
        next.delete('archive');
      } else {
        next.set('archive', value);
      }
      next.set('page', '1');
    });
  };

  const handleSortChange = (presetValue: string) => {
    const preset =
      ENQUIRY_SORT_PRESETS.find((item) => item.value === presetValue) ??
      ENQUIRY_SORT_PRESETS[0];
    updateUrlParams((next) => {
      if (preset.sortBy === 'receivedAt' && preset.sortOrder === 'desc') {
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

  const items = enquiriesQuery.data?.items ?? [];
  const meta = enquiriesQuery.data?.meta;
  const currencyTotals = enquiriesQuery.data?.currencyTotals ?? [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Enquiries"
        subtitle="Track incoming leads, prospect quotes, pipeline status, and currency-grouped deal value."
        actions={
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#0D9488] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0F766E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:bg-[#2DD4BF] dark:text-[#0B1220] dark:hover:bg-[#5EEAD4] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Add Enquiry</span>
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

      {!enquiriesQuery.isPending && !enquiriesQuery.isError && (
        <CurrencySummaryStrip
          totals={currencyTotals}
          title="Matching enquiries value by currency"
          emptyLabel="No valued enquiries match the current filters."
        />
      )}

      <FilterToolbar
        searchValue={searchInput}
        onSearchChange={setSearchInput}
        searchLabel="Search enquiries by title, source, customer, or prospect"
        searchPlaceholder="Search title, source, customer, or prospect..."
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
                aria-label="Enquiry status filter"
                value={statusFilter}
                onChange={(event) =>
                  handleStatusFilterChange(event.target.value as EnquiryStatus | '')
                }
                className="h-11 rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-xs font-medium text-[#102A43] focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25 sm:text-sm"
              >
                <option value="">All statuses</option>
                {ENQUIRY_STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <label
                htmlFor={`${filterIdPrefix}-currency`}
                className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1] whitespace-nowrap"
              >
                Currency
              </label>
              <select
                id={`${filterIdPrefix}-currency`}
                aria-label="Enquiry currency filter"
                value={currencyFilter}
                onChange={(event) =>
                  handleCurrencyFilterChange(event.target.value as CurrencyCode | '')
                }
                className="h-11 rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-xs font-medium text-[#102A43] focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25 sm:text-sm"
              >
                <option value="">All currencies</option>
                {SUPPORTED_CURRENCIES.map((code) => (
                  <option key={code} value={code}>
                    {code}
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
                aria-label="Enquiry archive visibility filter"
                value={archiveFilter}
                onChange={(event) =>
                  handleArchiveFilterChange(event.target.value as EnquiryArchiveFilter)
                }
                className="h-11 rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-xs font-medium text-[#102A43] focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25 sm:text-sm"
              >
                {ENQUIRY_ARCHIVE_FILTER_OPTIONS.map((option) => (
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
                aria-label="Enquiries per page"
                value={pageSize}
                onChange={(event) => handlePageSizeChange(Number(event.target.value))}
                className="h-11 rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-xs font-medium text-[#102A43] tabular-nums focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25 sm:text-sm"
              >
                {ENQUIRY_PAGE_SIZE_OPTIONS.map((option) => (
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
              aria-label="Sort enquiries"
              value={sortValue}
              onChange={(event) => handleSortChange(event.target.value)}
              className="h-11 rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-xs font-medium text-[#102A43] focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25 sm:text-sm"
            >
              {ENQUIRY_SORT_PRESETS.map((preset) => (
                <option key={preset.value} value={preset.value}>
                  {preset.label}
                </option>
              ))}
            </select>
          </div>
        }
      />

      {enquiriesQuery.isPending ? (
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
            Loading enquiries...
          </p>
        </div>
      ) : enquiriesQuery.isError ? (
        <ErrorAlert
          title="Unable to load enquiries"
          error={enquiriesQuery.error}
          onRetry={() => void enquiriesQuery.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          title={hasActiveFilters ? 'No matching enquiries found' : 'No enquiries yet'}
          description={
            hasActiveFilters
              ? 'Try adjusting your search query, status, currency, or archive visibility filter.'
              : 'Log your first customer or prospect enquiry to track quotes and pipeline progress.'
          }
          icon={<MessageSquareMore className="h-6 w-6" aria-hidden="true" />}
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
                <span>Add Enquiry</span>
              </button>
            )
          }
        />
      ) : (
        <>
          {/* Mobile & small-tablet card list */}
          <ul className="space-y-3 md:hidden" aria-label="Enquiries list">
            {items.map((enquiry) => {
              const isArchived = enquiry.archivedAt !== null;
              return (
                <li
                  key={enquiry.id}
                  className={`rounded-2xl border p-4 transition-colors ${
                    isArchived
                      ? 'border-slate-200/90 bg-slate-50/80 dark:border-slate-700/70 dark:bg-[#131D2E]'
                      : 'border-slate-200 bg-[#FFFFFF] dark:border-slate-700/80 dark:bg-[#172337]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0">
                      <Link
                        to={`/workspace/enquiries/${enquiry.id}`}
                        state={{ fromSearch: location.search }}
                        className="block break-words text-base font-semibold text-[#102A43] hover:text-[#0D9488] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:text-[#F8FAFC] dark:hover:text-[#2DD4BF] dark:focus-visible:ring-[#2DD4BF] rounded"
                      >
                        {enquiry.title}
                      </Link>
                      <p className="mt-0.5 text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]">
                        Source: {enquiry.source}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                      <StatusBadge status={enquiry.status} />
                      {isArchived && <StatusBadge status="ARCHIVED" />}
                    </div>
                  </div>

                  <dl className="mt-3 space-y-1.5 text-xs text-[#64748B] dark:text-[#CBD5E1]">
                    <div className="flex items-center gap-2 min-w-0">
                      <dt className="sr-only">Contact</dt>
                      {enquiry.customer ? (
                        <>
                          <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <dd className="truncate">
                            <Link
                              to={`/workspace/customers/${enquiry.customer.id}`}
                              className="font-medium text-[#102A43] hover:text-[#0D9488] hover:underline dark:text-[#F8FAFC] dark:hover:text-[#2DD4BF]"
                            >
                              {enquiry.customer.name}
                            </Link>
                            {enquiry.customer.archivedAt && ' (Archived customer)'}
                          </dd>
                        </>
                      ) : (
                        <>
                          <User className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <dd className="truncate font-medium text-[#102A43] dark:text-[#F8FAFC]">
                            Prospect: {enquiry.prospectName ?? 'Unnamed prospect'}
                          </dd>
                        </>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <dt>Estimated value</dt>
                      <dd className="font-semibold text-[#102A43] dark:text-[#F8FAFC] tabular-nums">
                        {enquiry.estimatedValue !== null
                          ? formatMoney(enquiry.estimatedValue, enquiry.currency)
                          : `Not valued (${enquiry.currency})`}
                      </dd>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <dt>Received</dt>
                      <dd className="tabular-nums">
                        {formatDateTimeInTimezone(enquiry.receivedAt, workspaceTimezone)}
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3 dark:border-slate-700/80">
                    <Link
                      to={`/workspace/enquiries/${enquiry.id}`}
                      state={{ fromSearch: location.search }}
                      className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-xs font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap"
                    >
                      <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>View</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => setEditingEnquiry(enquiry)}
                      aria-label={`Edit ${enquiry.title}`}
                      className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-xs font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap"
                    >
                      <Edit3 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setArchiveTarget(enquiry)}
                      aria-label={`${isArchived ? 'Restore' : 'Archive'} ${enquiry.title}`}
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
                      Enquiry
                    </th>
                    <th scope="col" className="px-4 py-3.5">
                      Customer / Prospect
                    </th>
                    <th scope="col" className="px-4 py-3.5">
                      Status
                    </th>
                    <th scope="col" className="px-4 py-3.5">
                      Estimated Value
                    </th>
                    <th scope="col" className="px-4 py-3.5">
                      Received
                    </th>
                    <th scope="col" className="px-4 py-3.5 text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700/80">
                  {items.map((enquiry) => {
                    const isArchived = enquiry.archivedAt !== null;
                    return (
                      <tr
                        key={enquiry.id}
                        className={
                          isArchived
                            ? 'bg-slate-50/70 dark:bg-[#131D2E]/80'
                            : 'hover:bg-[#F0FDFA]/40 dark:hover:bg-[#0F1A2B]/40'
                        }
                      >
                        <td className="px-4 py-3.5 align-top">
                          <Link
                            to={`/workspace/enquiries/${enquiry.id}`}
                            state={{ fromSearch: location.search }}
                            className="font-semibold text-[#102A43] hover:text-[#0D9488] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:text-[#F8FAFC] dark:hover:text-[#2DD4BF] dark:focus-visible:ring-[#2DD4BF] rounded"
                          >
                            {enquiry.title}
                          </Link>
                          <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#CBD5E1]">
                            Source: {enquiry.source}
                          </p>
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          {enquiry.customer ? (
                            <div>
                              <Link
                                to={`/workspace/customers/${enquiry.customer.id}`}
                                className="font-medium text-[#102A43] hover:text-[#0D9488] hover:underline dark:text-[#F8FAFC] dark:hover:text-[#2DD4BF] rounded"
                              >
                                {enquiry.customer.name}
                              </Link>
                              <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#CBD5E1]">
                                {enquiry.customer.companyName || 'Customer'}
                                {enquiry.customer.archivedAt ? ' · Archived' : ''}
                              </p>
                            </div>
                          ) : (
                            <div>
                              <p className="font-medium text-[#102A43] dark:text-[#F8FAFC]">
                                {enquiry.prospectName ?? 'Unnamed prospect'}
                              </p>
                              <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#CBD5E1]">
                                Prospect{enquiry.prospectCompany ? ` · ${enquiry.prospectCompany}` : ''}
                              </p>
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <StatusBadge status={enquiry.status} />
                            {isArchived && <StatusBadge status="ARCHIVED" />}
                          </div>
                        </td>

                        <td className="px-4 py-3.5 align-top font-medium text-[#102A43] dark:text-[#F8FAFC] tabular-nums whitespace-nowrap">
                          {enquiry.estimatedValue !== null ? (
                            formatMoney(enquiry.estimatedValue, enquiry.currency)
                          ) : (
                            <span className="text-xs font-normal text-[#64748B] dark:text-[#CBD5E1]">
                              — ({enquiry.currency})
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3.5 align-top text-xs text-[#64748B] dark:text-[#CBD5E1] tabular-nums whitespace-nowrap">
                          {formatDateTimeInTimezone(enquiry.receivedAt, workspaceTimezone)}
                        </td>

                        <td className="px-4 py-3.5 align-top text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            <Link
                              to={`/workspace/enquiries/${enquiry.id}`}
                              state={{ fromSearch: location.search }}
                              aria-label={`View ${enquiry.title}`}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-[#FFFFFF] px-2.5 text-xs font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap"
                            >
                              <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>View</span>
                            </Link>

                            <button
                              type="button"
                              onClick={() => setEditingEnquiry(enquiry)}
                              aria-label={`Edit ${enquiry.title}`}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-[#FFFFFF] px-2.5 text-xs font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap"
                            >
                              <Edit3 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>Edit</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setArchiveTarget(enquiry)}
                              aria-label={`${isArchived ? 'Restore' : 'Archive'} ${enquiry.title}`}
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
              itemLabel="enquiries"
              isLoading={enquiriesQuery.isFetching}
              onPageChange={handlePageChange}
            />
          )}
        </>
      )}

      <EnquiryFormModal
        isOpen={isCreateOpen}
        mode="create"
        onClose={() => setIsCreateOpen(false)}
        onSuccess={(created) => {
          setIsCreateOpen(false);
          navigate(`/workspace/enquiries/${created.id}`, {
            state: {
              notice: `Enquiry "${created.title}" was created successfully.`,
              fromSearch: location.search,
            },
          });
        }}
      />

      <EnquiryFormModal
        isOpen={editingEnquiry !== null}
        mode="edit"
        enquiry={editingEnquiry}
        onClose={() => setEditingEnquiry(null)}
        onSuccess={(updated) => {
          setEditingEnquiry(null);
          setStatusNotice(`Enquiry "${updated.title}" was updated.`);
        }}
      />

      <EnquiryArchiveDialog
        isOpen={archiveTarget !== null}
        enquiry={archiveTarget}
        onClose={() => setArchiveTarget(null)}
        onSuccess={(updated) => {
          setArchiveTarget(null);
          setStatusNotice(
            updated.archivedAt
              ? `Enquiry "${updated.title}" has been archived.`
              : `Enquiry "${updated.title}" has been restored.`
          );
        }}
      />
    </div>
  );
}
