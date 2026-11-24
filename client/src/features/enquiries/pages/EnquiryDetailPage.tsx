import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  CheckCircle2,
  Edit3,
  FileWarning,
  Loader2,
} from 'lucide-react';
import { useEffect, useId, useState, type FormEvent } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ApiClientError } from '../../../api/client';
import { EmptyState, ErrorAlert, PageHeader, StatusBadge } from '../../../components';
import type { EnquiryStatus, UpdateEnquiryPayload } from '../../../types/domain';
import { mapApiError } from '../../../utils/errorMapping';
import { formatDateTimeInTimezone, formatMoney } from '../../../utils/formatters';
import { useAuth } from '../../auth/AuthContext';
import { EnquiryArchiveDialog } from '../components/EnquiryArchiveDialog';
import { EnquiryFormModal } from '../components/EnquiryFormModal';
import { useEnquiryDetail, useUpdateEnquiry } from '../enquiries.hooks';
import {
  ENQUIRY_STATUS_OPTIONS,
  MIN_LOST_REASON_LENGTH,
  isValidEnquiryId,
} from '../enquiries.schemas';

interface EnquiryDetailLocationState {
  notice?: string;
  fromSearch?: string;
}

export function EnquiryDetailPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const statusIdPrefix = useId();
  const { session } = useAuth();
  const locationState = (location.state as EnquiryDetailLocationState | null) ?? null;

  const workspaceTimezone = session?.workspace.timezone ?? 'Africa/Lagos';
  const backToEnquiriesPath = `/workspace/enquiries${locationState?.fromSearch ?? ''}`;

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isArchiveOpen, setIsArchiveOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(locationState?.notice ?? null);

  const validId = isValidEnquiryId(id);
  const enquiryQuery = useEnquiryDetail(id);
  const statusMutation = useUpdateEnquiry();

  const [selectedStatus, setSelectedStatus] = useState<EnquiryStatus>('NEW');
  const [statusLostReason, setStatusLostReason] = useState('');
  const [statusError, setStatusError] = useState<string | null>(null);

  useEffect(() => {
    setNotice(locationState?.notice ?? null);
  }, [id, locationState?.notice]);

  useEffect(() => {
    if (!enquiryQuery.data) return;
    setSelectedStatus(enquiryQuery.data.status);
    setStatusLostReason(enquiryQuery.data.lostReason ?? '');
    setStatusError(null);
  }, [enquiryQuery.data]);

  if (!validId) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Enquiry Not Found"
          subtitle="The enquiry identifier in this URL is invalid."
          breadcrumbs={[
            { label: 'Overview', to: '/workspace' },
            { label: 'Enquiries', to: backToEnquiriesPath },
            { label: 'Not found' },
          ]}
        />

        <EmptyState
          title="Invalid enquiry identifier"
          description="Check the link or return to your Enquiries pipeline to select an existing enquiry."
          icon={<FileWarning className="h-6 w-6" aria-hidden="true" />}
          action={
            <Link
              to={backToEnquiriesPath}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-[#FFFFFF] px-4 text-sm font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF]"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Back to Enquiries</span>
            </Link>
          }
        />
      </div>
    );
  }

  if (enquiryQuery.isPending) {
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
          Loading enquiry details...
        </p>
      </div>
    );
  }

  if (enquiryQuery.isError) {
    const err = enquiryQuery.error;
    const isNotFound =
      err instanceof ApiClientError &&
      (err.status === 404 || err.code === 'ENQUIRY_NOT_FOUND');

    if (isNotFound) {
      return (
        <div className="space-y-5">
          <PageHeader
            title="Enquiry Not Found"
            subtitle="This enquiry does not exist or is not accessible in your workspace."
            breadcrumbs={[
              { label: 'Overview', to: '/workspace' },
              { label: 'Enquiries', to: backToEnquiriesPath },
              { label: 'Not found' },
            ]}
          />

          <EmptyState
            title="Enquiry could not be found"
            description="The requested enquiry may belong to another workspace or have an outdated link."
            icon={<FileWarning className="h-6 w-6" aria-hidden="true" />}
            action={
              <Link
                to={backToEnquiriesPath}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-[#FFFFFF] px-4 text-sm font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF]"
              >
                <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Back to Enquiries</span>
              </Link>
            }
          />
        </div>
      );
    }

    return (
      <div className="space-y-5">
        <PageHeader
          title="Enquiry Details"
          breadcrumbs={[
            { label: 'Overview', to: '/workspace' },
            { label: 'Enquiries', to: backToEnquiriesPath },
            { label: 'Details' },
          ]}
        />

        <ErrorAlert
          title="Unable to load enquiry"
          error={err}
          onRetry={() => void enquiryQuery.refetch()}
        />

        <div>
          <Link
            to={backToEnquiriesPath}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-[#FFFFFF] px-4 text-sm font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF]"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Back to Enquiries</span>
          </Link>
        </div>
      </div>
    );
  }

  const enquiry = enquiryQuery.data;
  const isArchived = enquiry.archivedAt !== null;

  const handleStatusSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (statusMutation.isPending) return;

    setStatusError(null);
    const trimmedReason = statusLostReason.trim();

    if (selectedStatus === 'LOST' && trimmedReason.length < MIN_LOST_REASON_LENGTH) {
      setStatusError(
        `A meaningful lost reason (at least ${MIN_LOST_REASON_LENGTH} characters) is required when status is LOST.`
      );
      return;
    }

    const payload: UpdateEnquiryPayload = {
      status: selectedStatus,
    };

    if (selectedStatus === 'LOST' && trimmedReason !== (enquiry.lostReason ?? '')) {
      payload.lostReason = trimmedReason;
    }

    try {
      const updated = await statusMutation.mutateAsync({
        id: enquiry.id,
        payload,
      });
      setNotice(`Enquiry status updated to ${updated.status.replace(/_/g, ' ')}.`);
    } catch (error) {
      const mapped = mapApiError(error);
      const reasonErr = mapped.fieldErrors.lostReason?.[0];
      setStatusError(reasonErr ?? mapped.message);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={enquiry.title}
        subtitle={`Source: ${enquiry.source} · Currency: ${enquiry.currency}`}
        breadcrumbs={[
          { label: 'Overview', to: '/workspace' },
          { label: 'Enquiries', to: backToEnquiriesPath },
          { label: enquiry.title },
        ]}
        actions={
          <>
            <Link
              to={backToEnquiriesPath}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-[#FFFFFF] px-3.5 text-sm font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Back to Enquiries</span>
            </Link>

            <button
              type="button"
              onClick={() => setIsEditOpen(true)}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#0D9488] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0F766E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:bg-[#2DD4BF] dark:text-[#0B1220] dark:hover:bg-[#5EEAD4] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap"
            >
              <Edit3 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Edit Enquiry</span>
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
              <span>{isArchived ? 'Restore Enquiry' : 'Archive Enquiry'}</span>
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
          This enquiry was archived on{' '}
          <span className="font-semibold text-[#102A43] dark:text-[#F8FAFC] tabular-nums">
            {formatDateTimeInTimezone(enquiry.archivedAt, workspaceTimezone)}
          </span>
          . Linked records remain readable, and you can restore it at any time.
        </div>
      )}

      {/* Quick Status Management */}
      <section
        aria-label="Enquiry status management"
        className="rounded-2xl border border-slate-200 bg-[#FFFFFF] p-5 dark:border-slate-700/80 dark:bg-[#172337] sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-700/80">
          <div>
            <h2 className="text-base font-semibold text-[#102A43] dark:text-[#F8FAFC]">
              Pipeline Status
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#CBD5E1]">
              Update enquiry progression or mark as Lost with a reason.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <StatusBadge status={enquiry.status} size="md" />
            {isArchived && <StatusBadge status="ARCHIVED" size="md" />}
          </div>
        </div>

        <form onSubmit={(e) => void handleStatusSubmit(e)} noValidate className="mt-4 space-y-3">
          {statusError && (
            <ErrorAlert message={statusError} onDismiss={() => setStatusError(null)} />
          )}

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1 sm:max-w-xs">
              <label
                htmlFor={`${statusIdPrefix}-quick-status`}
                className="block text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]"
              >
                Pipeline stage
              </label>
              <select
                id={`${statusIdPrefix}-quick-status`}
                value={selectedStatus}
                disabled={statusMutation.isPending}
                onChange={(event) => {
                  setSelectedStatus(event.target.value as EnquiryStatus);
                  setStatusError(null);
                }}
                className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-sm font-medium text-[#102A43] focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25"
              >
                {ENQUIRY_STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={statusMutation.isPending}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-[#0D9488] bg-[#F0FDFA] px-4 text-sm font-semibold text-[#0D9488] transition-colors hover:bg-[#0D9488] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] disabled:cursor-not-allowed disabled:opacity-60 dark:border-[#2DD4BF] dark:bg-[#0D9488]/20 dark:text-[#2DD4BF] dark:hover:bg-[#2DD4BF] dark:hover:text-[#0B1220] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap"
            >
              {statusMutation.isPending && (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              )}
              <span>{statusMutation.isPending ? 'Updating...' : 'Update Status'}</span>
            </button>
          </div>

          {selectedStatus === 'LOST' && (
            <div>
              <label
                htmlFor={`${statusIdPrefix}-quick-lost-reason`}
                className="block text-xs font-medium text-[#102A43] dark:text-[#F8FAFC]"
              >
                Lost reason <span className="text-red-600 dark:text-red-400">*</span>
              </label>
              <textarea
                id={`${statusIdPrefix}-quick-lost-reason`}
                rows={2}
                value={statusLostReason}
                disabled={statusMutation.isPending}
                onChange={(event) => {
                  setStatusLostReason(event.target.value);
                  setStatusError(null);
                }}
                placeholder="Provide a meaningful reason (at least 3 characters)..."
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#102A43] placeholder:text-[#64748B]/75 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:placeholder:text-[#CBD5E1]/60 dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25"
              />
            </div>
          )}
        </form>
      </section>

      {/* Main Details & Client/Prospect Card */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <section
          aria-label="Enquiry overview details"
          className="rounded-2xl border border-slate-200 bg-[#FFFFFF] p-5 dark:border-slate-700/80 dark:bg-[#172337] sm:p-6 lg:col-span-2"
        >
          <h2 className="border-b border-slate-200 pb-4 text-base font-semibold text-[#102A43] dark:border-slate-700/80 dark:text-[#F8FAFC]">
            Enquiry Details
          </h2>

          <dl className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div className="min-w-0">
              <dt className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]">
                Estimated Value
              </dt>
              <dd className="mt-1 text-base font-semibold text-[#102A43] dark:text-[#F8FAFC] tabular-nums">
                {enquiry.estimatedValue !== null
                  ? formatMoney(enquiry.estimatedValue, enquiry.currency)
                  : `Not specified (${enquiry.currency})`}
              </dd>
            </div>

            <div className="min-w-0">
              <dt className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]">Source</dt>
              <dd className="mt-1 text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]">
                {enquiry.source}
              </dd>
            </div>

            <div className="min-w-0">
              <dt className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]">Received</dt>
              <dd className="mt-1 text-sm font-medium text-[#102A43] dark:text-[#F8FAFC] tabular-nums">
                {formatDateTimeInTimezone(enquiry.receivedAt, workspaceTimezone)}
              </dd>
            </div>

            <div className="min-w-0">
              <dt className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]">
                Next Follow-up
              </dt>
              <dd className="mt-1 text-sm font-medium text-[#102A43] dark:text-[#F8FAFC] tabular-nums">
                {enquiry.nextFollowUpAt
                  ? formatDateTimeInTimezone(enquiry.nextFollowUpAt, workspaceTimezone)
                  : 'Not scheduled'}
              </dd>
            </div>

            <div className="min-w-0">
              <dt className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]">Created</dt>
              <dd className="mt-1 text-sm font-medium text-[#102A43] dark:text-[#F8FAFC] tabular-nums">
                {formatDateTimeInTimezone(enquiry.createdAt, workspaceTimezone)}
              </dd>
            </div>

            <div className="min-w-0">
              <dt className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]">
                Last Updated
              </dt>
              <dd className="mt-1 text-sm font-medium text-[#102A43] dark:text-[#F8FAFC] tabular-nums">
                {formatDateTimeInTimezone(enquiry.updatedAt, workspaceTimezone)}
              </dd>
            </div>
          </dl>

          <div className="mt-6 border-t border-slate-200 pt-5 dark:border-slate-700/80">
            <h3 className="text-xs font-medium uppercase tracking-wider text-[#64748B] dark:text-[#CBD5E1]">
              Description
            </h3>
            <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-[#102A43] dark:text-[#F8FAFC]">
              {enquiry.description ?? 'No description provided for this enquiry.'}
            </p>
          </div>

          {enquiry.lostReason && (
            <div className="mt-5 border-t border-slate-200 pt-5 dark:border-slate-700/80">
              <h3 className="text-xs font-medium uppercase tracking-wider text-[#64748B] dark:text-[#CBD5E1]">
                Lost Reason
              </h3>
              <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-[#102A43] dark:text-[#F8FAFC]">
                {enquiry.lostReason}
              </p>
            </div>
          )}
        </section>

        <section
          aria-label="Customer or prospect contact"
          className="rounded-2xl border border-slate-200 bg-[#FFFFFF] p-5 dark:border-slate-700/80 dark:bg-[#172337] sm:p-6"
        >
          <h2 className="border-b border-slate-200 pb-4 text-base font-semibold text-[#102A43] dark:border-slate-700/80 dark:text-[#F8FAFC]">
            {enquiry.customer ? 'Linked Customer' : 'Prospect Contact'}
          </h2>

          {enquiry.customer ? (
            <dl className="mt-5 space-y-4">
              <div className="min-w-0">
                <dt className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]">
                  Customer Name
                </dt>
                <dd className="mt-1 flex flex-wrap items-center gap-2">
                  <Link
                    to={`/workspace/customers/${enquiry.customer.id}`}
                    className="text-sm font-semibold text-[#0D9488] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:text-[#2DD4BF] dark:focus-visible:ring-[#2DD4BF] rounded"
                  >
                    {enquiry.customer.name}
                  </Link>
                  {enquiry.customer.archivedAt && <StatusBadge status="ARCHIVED" />}
                </dd>
              </div>

              <div className="min-w-0">
                <dt className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]">Company</dt>
                <dd className="mt-1 break-words text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]">
                  {enquiry.customer.companyName ?? 'Individual client'}
                </dd>
              </div>
            </dl>
          ) : (
            <dl className="mt-5 space-y-4">
              <div className="min-w-0">
                <dt className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]">
                  Prospect Name
                </dt>
                <dd className="mt-1 break-words text-sm font-semibold text-[#102A43] dark:text-[#F8FAFC]">
                  {enquiry.prospectName ?? '—'}
                </dd>
              </div>

              <div className="min-w-0">
                <dt className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]">
                  Prospect Phone
                </dt>
                <dd className="mt-1 text-sm font-medium text-[#102A43] dark:text-[#F8FAFC] tabular-nums">
                  {enquiry.prospectPhone ?? '—'}
                </dd>
              </div>

              <div className="min-w-0">
                <dt className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]">
                  Prospect Email
                </dt>
                <dd className="mt-1 break-all text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]">
                  {enquiry.prospectEmail ?? '—'}
                </dd>
              </div>

              <div className="min-w-0">
                <dt className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]">
                  Prospect Company
                </dt>
                <dd className="mt-1 break-words text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]">
                  {enquiry.prospectCompany ?? '—'}
                </dd>
              </div>
            </dl>
          )}
        </section>
      </div>

      <EnquiryFormModal
        isOpen={isEditOpen}
        mode="edit"
        enquiry={enquiry}
        onClose={() => setIsEditOpen(false)}
        onSuccess={(updated) => {
          setIsEditOpen(false);
          setNotice(`Enquiry "${updated.title}" was updated.`);
        }}
      />

      <EnquiryArchiveDialog
        isOpen={isArchiveOpen}
        enquiry={enquiry}
        onClose={() => setIsArchiveOpen(false)}
        onSuccess={(updated) => {
          setIsArchiveOpen(false);
          setNotice(
            updated.archivedAt
              ? `Enquiry "${updated.title}" has been archived.`
              : `Enquiry "${updated.title}" has been restored.`
          );
        }}
      />
    </div>
  );
}
