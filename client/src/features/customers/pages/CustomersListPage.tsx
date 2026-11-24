import {
  Archive,
  ArchiveRestore,
  Building2,
  CheckCircle2,
  Edit3,
  Eye,
  Loader2,
  Mail,
  Phone,
  Plus,
  Users,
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
import type { CustomerDto, CustomerListParams, SortOrder } from '../../../types/domain';
import { formatDateInTimezone } from '../../../utils/formatters';
import { useAuth } from '../../auth/AuthContext';
import { CustomerArchiveDialog } from '../components/CustomerArchiveDialog';
import { CustomerFormModal } from '../components/CustomerFormModal';
import { useCustomersList } from '../customers.hooks';
import {
  CUSTOMER_ARCHIVE_FILTER_OPTIONS,
  CUSTOMER_PAGE_SIZE_OPTIONS,
  CUSTOMER_SORT_PRESETS,
  type CustomerArchiveFilter,
  type CustomerSortBy,
} from '../customers.schemas';

function parsePositiveInt(raw: string | null, fallback: number, max = 100_000): number {
  if (!raw) return fallback;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > max) return fallback;
  return parsed;
}

function parseArchiveFilter(raw: string | null): CustomerArchiveFilter {
  if (raw === 'all' || raw === 'archived') return raw;
  return 'active';
}

function parseSortBy(raw: string | null): CustomerSortBy {
  if (raw === 'updatedAt' || raw === 'name') return raw;
  return 'createdAt';
}

function parseSortOrder(raw: string | null): SortOrder {
  if (raw === 'asc') return 'asc';
  return 'desc';
}

function parsePageSize(raw: string | null): number {
  const parsed = parsePositiveInt(raw, 20, 100);
  return CUSTOMER_PAGE_SIZE_OPTIONS.includes(parsed as (typeof CUSTOMER_PAGE_SIZE_OPTIONS)[number])
    ? parsed
    : 20;
}

export function CustomersListPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const { session } = useAuth();
  const filterIdPrefix = useId();

  const workspaceTimezone = session?.workspace.timezone ?? 'Africa/Lagos';

  const page = parsePositiveInt(searchParams.get('page'), 1);
  const pageSize = parsePageSize(searchParams.get('pageSize'));
  const urlSearch = searchParams.get('search') ?? '';
  const archiveFilter = parseArchiveFilter(searchParams.get('status'));
  const sortBy = parseSortBy(searchParams.get('sortBy'));
  const sortOrder = parseSortOrder(searchParams.get('sortOrder'));
  const sortValue = `${sortBy}:${sortOrder}`;

  const [searchInput, setSearchInput] = useState(urlSearch);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerDto | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<CustomerDto | null>(null);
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

  const queryParams = useMemo<CustomerListParams>(() => {
    const params: CustomerListParams = {
      page,
      pageSize,
      sortBy,
      sortOrder,
    };

    const trimmedSearch = urlSearch.trim();
    if (trimmedSearch) {
      params.search = trimmedSearch;
    }

    if (archiveFilter === 'all') {
      params.includeArchived = true;
    } else if (archiveFilter === 'archived') {
      params.archived = true;
    }

    return params;
  }, [page, pageSize, sortBy, sortOrder, urlSearch, archiveFilter]);

  const customersQuery = useCustomersList(queryParams);

  const hasActiveFilters =
    urlSearch.trim().length > 0 ||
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

  const handleArchiveFilterChange = (value: CustomerArchiveFilter) => {
    updateUrlParams((next) => {
      if (value === 'active') {
        next.delete('status');
      } else {
        next.set('status', value);
      }
      next.set('page', '1');
    });
  };

  const handleSortChange = (presetValue: string) => {
    const preset =
      CUSTOMER_SORT_PRESETS.find((item) => item.value === presetValue) ??
      CUSTOMER_SORT_PRESETS[0];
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

  const items = customersQuery.data?.items ?? [];
  const meta = customersQuery.data?.meta;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Customers"
        subtitle="Manage active and archived client contacts across your agency workspace."
        actions={
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#0D9488] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0F766E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:bg-[#2DD4BF] dark:text-[#0B1220] dark:hover:bg-[#5EEAD4] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Add Customer</span>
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
            className="text-xs font-semibold text-[#64748B] hover:text-[#102A43] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:text-[#CBD5E1] dark:hover:text-[#F8FAFC] dark:focus-visible:ring-[#2DD4BF] rounded px-1.5 py-1"
          >
            Dismiss
          </button>
        </div>
      )}

      <FilterToolbar
        searchValue={searchInput}
        onSearchChange={(val) => {
          setSearchInput(val);
        }}
        searchLabel="Search customers by name, phone, email, or company"
        searchPlaceholder="Search name, phone, email, or company..."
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
                aria-label="Customer status filter"
                value={archiveFilter}
                onChange={(event) =>
                  handleArchiveFilterChange(event.target.value as CustomerArchiveFilter)
                }
                className="h-11 rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-xs font-medium text-[#102A43] focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25 sm:text-sm"
              >
                {CUSTOMER_ARCHIVE_FILTER_OPTIONS.map((option) => (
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
                aria-label="Customers per page"
                value={pageSize}
                onChange={(event) => handlePageSizeChange(Number(event.target.value))}
                className="h-11 rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-xs font-medium text-[#102A43] tabular-nums focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25 sm:text-sm"
              >
                {CUSTOMER_PAGE_SIZE_OPTIONS.map((option) => (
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
              aria-label="Sort customers"
              value={sortValue}
              onChange={(event) => handleSortChange(event.target.value)}
              className="h-11 rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-xs font-medium text-[#102A43] focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25 sm:text-sm"
            >
              {CUSTOMER_SORT_PRESETS.map((preset) => (
                <option key={preset.value} value={preset.value}>
                  {preset.label}
                </option>
              ))}
            </select>
          </div>
        }
      />

      {customersQuery.isPending ? (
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
            Loading customers...
          </p>
        </div>
      ) : customersQuery.isError ? (
        <ErrorAlert
          title="Unable to load customers"
          error={customersQuery.error}
          onRetry={() => void customersQuery.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          title={hasActiveFilters ? 'No matching customers found' : 'No customers yet'}
          description={
            hasActiveFilters
              ? 'Try adjusting your search query or archive status filter to see more records.'
              : 'Add your first customer to keep client contact details and workspace history organized.'
          }
          icon={<Users className="h-6 w-6" aria-hidden="true" />}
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
                <span>Add Customer</span>
              </button>
            )
          }
        />
      ) : (
        <>
          {/* Mobile & small-tablet card list */}
          <ul className="space-y-3 md:hidden" aria-label="Customers list">
            {items.map((customer) => {
              const isArchived = customer.archivedAt !== null;
              return (
                <li
                  key={customer.id}
                  className={`rounded-2xl border p-4 transition-colors ${
                    isArchived
                      ? 'border-slate-200/90 bg-slate-50/80 dark:border-slate-700/70 dark:bg-[#131D2E]'
                      : 'border-slate-200 bg-[#FFFFFF] dark:border-slate-700/80 dark:bg-[#172337]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        to={`/workspace/customers/${customer.id}`}
                        state={{ fromSearch: location.search }}
                        className="block truncate text-base font-semibold text-[#102A43] hover:text-[#0D9488] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:text-[#F8FAFC] dark:hover:text-[#2DD4BF] dark:focus-visible:ring-[#2DD4BF] rounded"
                      >
                        {customer.name}
                      </Link>
                      {customer.companyName && (
                        <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]">
                          <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span className="truncate">{customer.companyName}</span>
                        </p>
                      )}
                    </div>
                    <StatusBadge status={isArchived ? 'ARCHIVED' : 'ACTIVE'} />
                  </div>

                  <dl className="mt-3 space-y-1.5 text-xs text-[#64748B] dark:text-[#CBD5E1]">
                    <div className="flex items-center gap-2">
                      <dt className="sr-only">Phone</dt>
                      <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <dd className="font-medium text-[#102A43] dark:text-[#F8FAFC] tabular-nums">
                        {customer.phone}
                      </dd>
                    </div>
                    {customer.email && (
                      <div className="flex items-center gap-2 min-w-0">
                        <dt className="sr-only">Email</dt>
                        <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <dd className="truncate">{customer.email}</dd>
                      </div>
                    )}
                    <div className="pt-1 text-xs tabular-nums">
                      Added {formatDateInTimezone(customer.createdAt, workspaceTimezone)}
                    </div>
                  </dl>

                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3 dark:border-slate-700/80">
                    <Link
                      to={`/workspace/customers/${customer.id}`}
                      state={{ fromSearch: location.search }}
                      className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-xs font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap"
                    >
                      <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>View</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => setEditingCustomer(customer)}
                      aria-label={`Edit ${customer.name}`}
                      className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-xs font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap"
                    >
                      <Edit3 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setArchiveTarget(customer)}
                      aria-label={`${isArchived ? 'Restore' : 'Archive'} ${customer.name}`}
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
                      Customer
                    </th>
                    <th scope="col" className="px-4 py-3.5">
                      Contact
                    </th>
                    <th scope="col" className="px-4 py-3.5">
                      Status
                    </th>
                    <th scope="col" className="px-4 py-3.5">
                      Added
                    </th>
                    <th scope="col" className="px-4 py-3.5 text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700/80">
                  {items.map((customer) => {
                    const isArchived = customer.archivedAt !== null;
                    return (
                      <tr
                        key={customer.id}
                        className={
                          isArchived
                            ? 'bg-slate-50/70 dark:bg-[#131D2E]/80'
                            : 'hover:bg-[#F0FDFA]/40 dark:hover:bg-[#0F1A2B]/40'
                        }
                      >
                        <td className="px-4 py-3.5 align-top">
                          <Link
                            to={`/workspace/customers/${customer.id}`}
                            state={{ fromSearch: location.search }}
                            className="font-semibold text-[#102A43] hover:text-[#0D9488] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:text-[#F8FAFC] dark:hover:text-[#2DD4BF] dark:focus-visible:ring-[#2DD4BF] rounded"
                          >
                            {customer.name}
                          </Link>
                          <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#CBD5E1]">
                            {customer.companyName || 'Individual client'}
                          </p>
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          <p className="font-medium text-[#102A43] dark:text-[#F8FAFC] tabular-nums">
                            {customer.phone}
                          </p>
                          <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#CBD5E1]">
                            {customer.email || 'No email on file'}
                          </p>
                        </td>

                        <td className="px-4 py-3.5 align-top">
                          <StatusBadge status={isArchived ? 'ARCHIVED' : 'ACTIVE'} />
                        </td>

                        <td className="px-4 py-3.5 align-top text-xs text-[#64748B] dark:text-[#CBD5E1] tabular-nums whitespace-nowrap">
                          {formatDateInTimezone(customer.createdAt, workspaceTimezone)}
                        </td>

                        <td className="px-4 py-3.5 align-top text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            <Link
                              to={`/workspace/customers/${customer.id}`}
                              state={{ fromSearch: location.search }}
                              aria-label={`View ${customer.name}`}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-[#FFFFFF] px-2.5 text-xs font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap"
                            >
                              <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>View</span>
                            </Link>

                            <button
                              type="button"
                              onClick={() => setEditingCustomer(customer)}
                              aria-label={`Edit ${customer.name}`}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-[#FFFFFF] px-2.5 text-xs font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap"
                            >
                              <Edit3 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>Edit</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setArchiveTarget(customer)}
                              aria-label={`${isArchived ? 'Restore' : 'Archive'} ${customer.name}`}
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
              itemLabel="customers"
              isLoading={customersQuery.isFetching}
              onPageChange={handlePageChange}
            />
          )}
        </>
      )}

      <CustomerFormModal
        isOpen={isCreateOpen}
        mode="create"
        onClose={() => setIsCreateOpen(false)}
        onSuccess={(created) => {
          setIsCreateOpen(false);
          navigate(`/workspace/customers/${created.id}`, {
            state: {
              notice: `Customer "${created.name}" was created successfully.`,
              fromSearch: location.search,
            },
          });
        }}
      />

      <CustomerFormModal
        isOpen={editingCustomer !== null}
        mode="edit"
        customer={editingCustomer}
        onClose={() => setEditingCustomer(null)}
        onSuccess={(updated) => {
          setEditingCustomer(null);
          setStatusNotice(`Customer "${updated.name}" was updated.`);
        }}
      />

      <CustomerArchiveDialog
        isOpen={archiveTarget !== null}
        customer={archiveTarget}
        onClose={() => setArchiveTarget(null)}
        onSuccess={(updated) => {
          setArchiveTarget(null);
          setStatusNotice(
            updated.archivedAt
              ? `Customer "${updated.name}" has been archived.`
              : `Customer "${updated.name}" has been restored.`
          );
        }}
      />
    </div>
  );
}
