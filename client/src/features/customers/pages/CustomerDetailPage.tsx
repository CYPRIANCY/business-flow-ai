import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  CheckCircle2,
  Edit3,
  Loader2,
  UserX,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ApiClientError } from '../../../api/client';
import { EmptyState, ErrorAlert, PageHeader, StatusBadge } from '../../../components';
import { formatDateTimeInTimezone } from '../../../utils/formatters';
import { useAuth } from '../../auth/AuthContext';
import { CustomerArchiveDialog } from '../components/CustomerArchiveDialog';
import { CustomerFormModal } from '../components/CustomerFormModal';
import { useCustomerDetail } from '../customers.hooks';
import { isValidCustomerId } from '../customers.schemas';

interface CustomerDetailLocationState {
  notice?: string;
  fromSearch?: string;
}

export function CustomerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const { session } = useAuth();
  const locationState = (location.state as CustomerDetailLocationState | null) ?? null;

  const workspaceTimezone = session?.workspace.timezone ?? 'Africa/Lagos';
  const backToCustomersPath = `/workspace/customers${locationState?.fromSearch ?? ''}`;

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isArchiveOpen, setIsArchiveOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(locationState?.notice ?? null);

  useEffect(() => {
    setNotice(locationState?.notice ?? null);
  }, [id, locationState?.notice]);

  const validId = isValidCustomerId(id);
  const customerQuery = useCustomerDetail(id);

  if (!validId) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Customer Not Found"
          subtitle="The customer identifier in this URL is invalid."
          breadcrumbs={[
            { label: 'Overview', to: '/workspace' },
            { label: 'Customers', to: backToCustomersPath },
            { label: 'Not found' },
          ]}
        />

        <EmptyState
          title="Invalid customer identifier"
          description="Check the link or return to your Customers directory to select an existing client."
          icon={<UserX className="h-6 w-6" aria-hidden="true" />}
          action={
            <Link
              to={backToCustomersPath}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-[#FFFFFF] px-4 text-sm font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF]"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Back to Customers</span>
            </Link>
          }
        />
      </div>
    );
  }

  if (customerQuery.isPending) {
    return (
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
          Loading customer profile...
        </p>
      </div>
    );
  }

  if (customerQuery.isError) {
    const err = customerQuery.error;
    const isNotFound =
      err instanceof ApiClientError &&
      (err.status === 404 || err.code === 'CUSTOMER_NOT_FOUND');

    if (isNotFound) {
      return (
        <div className="space-y-5">
          <PageHeader
            title="Customer Not Found"
            subtitle="This customer record does not exist or is not accessible in your workspace."
            breadcrumbs={[
              { label: 'Overview', to: '/workspace' },
              { label: 'Customers', to: backToCustomersPath },
              { label: 'Not found' },
            ]}
          />

          <EmptyState
            title="Customer could not be found"
            description="The requested customer may have been removed from this link or belongs to another workspace."
            icon={<UserX className="h-6 w-6" aria-hidden="true" />}
            action={
              <Link
                to={backToCustomersPath}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-[#FFFFFF] px-4 text-sm font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF]"
              >
                <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Back to Customers</span>
              </Link>
            }
          />
        </div>
      );
    }

    return (
      <div className="space-y-5">
        <PageHeader
          title="Customer Details"
          breadcrumbs={[
            { label: 'Overview', to: '/workspace' },
            { label: 'Customers', to: backToCustomersPath },
            { label: 'Details' },
          ]}
        />

        <ErrorAlert
          title="Unable to load customer"
          error={err}
          onRetry={() => void customerQuery.refetch()}
        />

        <div>
          <Link
            to={backToCustomersPath}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-[#FFFFFF] px-4 text-sm font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF]"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Back to Customers</span>
          </Link>
        </div>
      </div>
    );
  }

  const customer = customerQuery.data;
  const isArchived = customer.archivedAt !== null;

  return (
    <div className="space-y-5">
      <PageHeader
        title={customer.name}
        subtitle={customer.companyName ?? 'Individual client profile'}
        breadcrumbs={[
          { label: 'Overview', to: '/workspace' },
          { label: 'Customers', to: backToCustomersPath },
          { label: customer.name },
        ]}
        actions={
          <>
            <Link
              to={backToCustomersPath}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-[#FFFFFF] px-3.5 text-sm font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Back to Customers</span>
            </Link>

            <button
              type="button"
              onClick={() => setIsEditOpen(true)}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#0D9488] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0F766E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:bg-[#2DD4BF] dark:text-[#0B1220] dark:hover:bg-[#5EEAD4] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap"
            >
              <Edit3 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Edit Customer</span>
            </button>

            <button
              type="button"
              onClick={() => setIsArchiveOpen(true)}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-[#FFFFFF] px-4 text-sm font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap"
            >
              {isArchived ? (
                <ArchiveRestore className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <Archive className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>{isArchived ? 'Restore Customer' : 'Archive Customer'}</span>
            </button>
          </>
        }
      />

      {notice && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-xl border border-[#0D9488]/30 bg-[#FFFFFF] px-4 py-3 text-sm font-medium text-[#102A43] dark:border-[#2DD4BF]/35 dark:bg-[#172337] dark:text-[#F8FAFC]"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2
              className="h-4 w-4 shrink-0 text-[#0D9488] dark:text-[#2DD4BF]"
              aria-hidden="true"
            />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="rounded px-1.5 py-1 text-xs font-semibold text-[#64748B] hover:text-[#102A43] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:text-[#CBD5E1] dark:hover:text-[#F8FAFC] dark:focus-visible:ring-[#2DD4BF]"
          >
            Dismiss
          </button>
        </div>
      )}

      {isArchived && (
        <div
          role="note"
          className="rounded-xl border border-slate-300 bg-slate-50 px-4 py-3 text-sm text-[#102A43] dark:border-slate-600 dark:bg-[#131D2E] dark:text-[#CBD5E1]"
        >
          This customer was archived on{' '}
          <span className="font-semibold text-[#102A43] dark:text-[#F8FAFC] tabular-nums">
            {formatDateTimeInTimezone(customer.archivedAt, workspaceTimezone)}
          </span>
          . Existing records remain readable, and you can restore the customer at any time.
        </div>
      )}

      <section
        aria-label="Customer profile details"
        className="rounded-2xl border border-slate-200 bg-[#FFFFFF] p-5 dark:border-slate-700/80 dark:bg-[#172337] sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-700/80">
          <h2 className="text-base font-semibold text-[#102A43] dark:text-[#F8FAFC]">
            Contact &amp; Profile Details
          </h2>
          <StatusBadge status={isArchived ? 'ARCHIVED' : 'ACTIVE'} size="md" />
        </div>

        <dl className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <div className="min-w-0">
            <dt className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]">Full Name</dt>
            <dd className="mt-1 break-words text-sm font-semibold text-[#102A43] dark:text-[#F8FAFC]">
              {customer.name}
            </dd>
          </div>

          <div className="min-w-0">
            <dt className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]">Phone Number</dt>
            <dd className="mt-1 text-sm font-medium text-[#102A43] dark:text-[#F8FAFC] tabular-nums">
              {customer.phone}
            </dd>
          </div>

          <div className="min-w-0">
            <dt className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]">
              Email Address
            </dt>
            <dd className="mt-1 break-all text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]">
              {customer.email ?? '—'}
            </dd>
          </div>

          <div className="min-w-0">
            <dt className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]">Company</dt>
            <dd className="mt-1 break-words text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]">
              {customer.companyName ?? '—'}
            </dd>
          </div>

          <div className="min-w-0">
            <dt className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]">Created</dt>
            <dd className="mt-1 text-sm font-medium text-[#102A43] dark:text-[#F8FAFC] tabular-nums">
              {formatDateTimeInTimezone(customer.createdAt, workspaceTimezone)}
            </dd>
          </div>

          <div className="min-w-0">
            <dt className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]">Last Updated</dt>
            <dd className="mt-1 text-sm font-medium text-[#102A43] dark:text-[#F8FAFC] tabular-nums">
              {formatDateTimeInTimezone(customer.updatedAt, workspaceTimezone)}
            </dd>
          </div>
        </dl>

        <div className="mt-6 border-t border-slate-200 pt-5 dark:border-slate-700/80">
          <h3 className="text-xs font-medium uppercase tracking-wider text-[#64748B] dark:text-[#CBD5E1]">
            Notes
          </h3>
          <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-[#102A43] dark:text-[#F8FAFC]">
            {customer.notes ?? 'No notes recorded for this customer.'}
          </p>
        </div>
      </section>

      <CustomerFormModal
        isOpen={isEditOpen}
        mode="edit"
        customer={customer}
        onClose={() => setIsEditOpen(false)}
        onSuccess={(updated) => {
          setIsEditOpen(false);
          setNotice(`Customer "${updated.name}" was updated.`);
        }}
      />

      <CustomerArchiveDialog
        isOpen={isArchiveOpen}
        customer={customer}
        onClose={() => setIsArchiveOpen(false)}
        onSuccess={(updated) => {
          setIsArchiveOpen(false);
          setNotice(
            updated.archivedAt
              ? `Customer "${updated.name}" has been archived.`
              : `Customer "${updated.name}" has been restored.`
          );
        }}
      />
    </div>
  );
}
