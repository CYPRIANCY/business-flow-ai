import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  Edit3,
  FileWarning,
  Loader2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ApiClientError } from '../../../api/client';
import { EmptyState, ErrorAlert, PageHeader, StatusBadge } from '../../../components';
import { formatDateTimeInTimezone } from '../../../utils/formatters';
import { useAuth } from '../../auth/AuthContext';
import {
  FollowUpActionDialog,
  type FollowUpActionMode,
} from '../components/FollowUpActionDialog';
import { FollowUpFormModal } from '../components/FollowUpFormModal';
import { useFollowUpDetail } from '../followUps.hooks';
import {
  getFollowUpPrimaryLabel,
  isFollowUpOverdue,
  isValidFollowUpId,
} from '../followUps.schemas';

interface FollowUpDetailLocationState {
  notice?: string;
  fromSearch?: string;
}

export function FollowUpDetailPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const { session } = useAuth();
  const locationState = (location.state as FollowUpDetailLocationState | null) ?? null;

  const workspaceTimezone = session?.workspace.timezone ?? 'Africa/Lagos';
  const backToFollowUpsPath = `/workspace/follow-ups${locationState?.fromSearch ?? ''}`;

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [actionMode, setActionMode] = useState<FollowUpActionMode | null>(null);
  const [notice, setNotice] = useState<string | null>(locationState?.notice ?? null);

  const validId = isValidFollowUpId(id);
  const followUpQuery = useFollowUpDetail(id);

  useEffect(() => {
    setNotice(locationState?.notice ?? null);
  }, [id, locationState?.notice]);

  if (!validId) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Follow-up Not Found"
          subtitle="The follow-up identifier in this URL is invalid."
          breadcrumbs={[
            { label: 'Overview', to: '/workspace' },
            { label: 'Follow-ups', to: backToFollowUpsPath },
            { label: 'Not found' },
          ]}
        />

        <EmptyState
          title="Invalid follow-up identifier"
          description="Check the link or return to your Follow-ups list to select an existing record."
          icon={<FileWarning className="h-6 w-6" aria-hidden="true" />}
          action={
            <Link
              to={backToFollowUpsPath}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-[#FFFFFF] px-4 text-sm font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF]"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Back to Follow-ups</span>
            </Link>
          }
        />
      </div>
    );
  }

  if (followUpQuery.isPending) {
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
          Loading follow-up details...
        </p>
      </div>
    );
  }

  if (followUpQuery.isError) {
    const err = followUpQuery.error;
    const isNotFound =
      err instanceof ApiClientError &&
      (err.status === 404 || err.code === 'FOLLOW_UP_NOT_FOUND');

    if (isNotFound) {
      return (
        <div className="space-y-5">
          <PageHeader
            title="Follow-up Not Found"
            subtitle="This follow-up does not exist or is not accessible in your workspace."
            breadcrumbs={[
              { label: 'Overview', to: '/workspace' },
              { label: 'Follow-ups', to: backToFollowUpsPath },
              { label: 'Not found' },
            ]}
          />

          <EmptyState
            title="Follow-up could not be found"
            description="The requested follow-up may belong to another workspace or have an outdated link."
            icon={<FileWarning className="h-6 w-6" aria-hidden="true" />}
            action={
              <Link
                to={backToFollowUpsPath}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-[#FFFFFF] px-4 text-sm font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF]"
              >
                <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Back to Follow-ups</span>
              </Link>
            }
          />
        </div>
      );
    }

    return (
      <div className="space-y-5">
        <PageHeader
          title="Follow-up Details"
          breadcrumbs={[
            { label: 'Overview', to: '/workspace' },
            { label: 'Follow-ups', to: backToFollowUpsPath },
            { label: 'Details' },
          ]}
        />

        <ErrorAlert
          title="Unable to load follow-up"
          error={err}
          onRetry={() => void followUpQuery.refetch()}
        />

        <div>
          <Link
            to={backToFollowUpsPath}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-[#FFFFFF] px-4 text-sm font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF]"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Back to Follow-ups</span>
          </Link>
        </div>
      </div>
    );
  }

  const followUp = followUpQuery.data;
  const primaryLabel = getFollowUpPrimaryLabel(followUp);
  const overdue = isFollowUpOverdue(followUp);
  const isPending = followUp.status === 'PENDING';

  return (
    <div className="space-y-5">
      <PageHeader
        title={primaryLabel}
        subtitle={`Scheduled due: ${formatDateTimeInTimezone(followUp.dueAt, workspaceTimezone)} (${workspaceTimezone})`}
        breadcrumbs={[
          { label: 'Overview', to: '/workspace' },
          { label: 'Follow-ups', to: backToFollowUpsPath },
          { label: primaryLabel },
        ]}
        actions={
          <>
            <Link
              to={backToFollowUpsPath}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-[#FFFFFF] px-3.5 text-sm font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Back to Follow-ups</span>
            </Link>

            <button
              type="button"
              onClick={() => setIsEditOpen(true)}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-[#FFFFFF] px-4 text-sm font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap"
            >
              <Edit3 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{isPending ? 'Edit & Reschedule' : 'Edit Follow-up'}</span>
            </button>

            {isPending && (
              <>
                <button
                  type="button"
                  onClick={() => setActionMode('complete')}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#0D9488] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0F766E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:bg-[#2DD4BF] dark:text-[#0B1220] dark:hover:bg-[#5EEAD4] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Complete Follow-up</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActionMode('cancel')}
                  className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-[#FFFFFF] px-4 text-sm font-semibold text-[#102A43] transition-colors hover:border-amber-500/70 hover:bg-amber-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-amber-400/70 dark:hover:bg-amber-950/40 dark:focus-visible:ring-amber-400 whitespace-nowrap"
                >
                  <Ban className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Cancel Follow-up</span>
                </button>
              </>
            )}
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

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <section
          aria-label="Follow-up schedule and outcome details"
          className="rounded-2xl border border-slate-200 bg-[#FFFFFF] p-5 dark:border-slate-700/80 dark:bg-[#172337] sm:p-6 lg:col-span-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-700/80">
            <div>
              <h2 className="text-base font-semibold text-[#102A43] dark:text-[#F8FAFC]">
                Follow-up Details
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#CBD5E1]">
                Scheduled callback timing, status, agenda notes, and resolution outcome.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={followUp.status} size="md" />
              {overdue && <StatusBadge status="OVERDUE" size="md" />}
            </div>
          </div>

          <dl className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div className="min-w-0">
              <dt className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]">
                Due Date ({workspaceTimezone})
              </dt>
              <dd className="mt-1 text-sm font-medium text-[#102A43] dark:text-[#F8FAFC] tabular-nums">
                {formatDateTimeInTimezone(followUp.dueAt, workspaceTimezone)}
              </dd>
            </div>

            <div className="min-w-0">
              <dt className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]">
                Completed At
              </dt>
              <dd className="mt-1 text-sm font-medium text-[#102A43] dark:text-[#F8FAFC] tabular-nums">
                {followUp.completedAt
                  ? formatDateTimeInTimezone(followUp.completedAt, workspaceTimezone)
                  : 'Not completed'}
              </dd>
            </div>

            <div className="min-w-0">
              <dt className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]">
                Created
              </dt>
              <dd className="mt-1 text-sm font-medium text-[#102A43] dark:text-[#F8FAFC] tabular-nums">
                {formatDateTimeInTimezone(followUp.createdAt, workspaceTimezone)}
              </dd>
            </div>

            <div className="min-w-0">
              <dt className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]">
                Last Updated
              </dt>
              <dd className="mt-1 text-sm font-medium text-[#102A43] dark:text-[#F8FAFC] tabular-nums">
                {formatDateTimeInTimezone(followUp.updatedAt, workspaceTimezone)}
              </dd>
            </div>
          </dl>

          <div className="mt-6 border-t border-slate-200 pt-5 dark:border-slate-700/80">
            <h3 className="text-xs font-medium uppercase tracking-wider text-[#64748B] dark:text-[#CBD5E1]">
              Notes
            </h3>
            <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-[#102A43] dark:text-[#F8FAFC]">
              {followUp.notes ?? 'No notes recorded for this follow-up.'}
            </p>
          </div>

          <div className="mt-5 border-t border-slate-200 pt-5 dark:border-slate-700/80">
            <h3 className="text-xs font-medium uppercase tracking-wider text-[#64748B] dark:text-[#CBD5E1]">
              Outcome Summary
            </h3>
            <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-[#102A43] dark:text-[#F8FAFC]">
              {followUp.outcome ?? 'No outcome recorded yet.'}
            </p>
          </div>
        </section>

        <section
          aria-label="Linked CRM relationships"
          className="rounded-2xl border border-slate-200 bg-[#FFFFFF] p-5 dark:border-slate-700/80 dark:bg-[#172337] sm:p-6"
        >
          <h2 className="border-b border-slate-200 pb-4 text-base font-semibold text-[#102A43] dark:border-slate-700/80 dark:text-[#F8FAFC]">
            Linked CRM Records
          </h2>

          <dl className="mt-5 space-y-4">
            <div className="min-w-0">
              <dt className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]">
                Linked Customer
              </dt>
              <dd className="mt-1 flex flex-wrap items-center gap-2">
                {followUp.customer ? (
                  <>
                    <Link
                      to={`/workspace/customers/${followUp.customer.id}`}
                      className="text-sm font-semibold text-[#0D9488] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:text-[#2DD4BF] dark:focus-visible:ring-[#2DD4BF] rounded"
                    >
                      {followUp.customer.name}
                    </Link>
                    {followUp.customer.archivedAt && <StatusBadge status="ARCHIVED" />}
                  </>
                ) : (
                  <span className="text-sm text-[#64748B] dark:text-[#CBD5E1]">
                    No linked customer
                  </span>
                )}
              </dd>
            </div>

            <div className="min-w-0">
              <dt className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]">
                Linked Enquiry
              </dt>
              <dd className="mt-1 space-y-1.5">
                {followUp.enquiry ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/workspace/enquiries/${followUp.enquiry.id}`}
                        className="text-sm font-semibold text-[#0D9488] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:text-[#2DD4BF] dark:focus-visible:ring-[#2DD4BF] rounded"
                      >
                        {followUp.enquiry.title}
                      </Link>
                      <StatusBadge status={followUp.enquiry.status} />
                      {followUp.enquiry.archivedAt && <StatusBadge status="ARCHIVED" />}
                    </div>
                    <p className="text-xs text-[#64748B] dark:text-[#CBD5E1] tabular-nums">
                      Enquiry next follow-up:{' '}
                      <span className="font-medium text-[#102A43] dark:text-[#F8FAFC]">
                        {followUp.enquiry.nextFollowUpAt
                          ? formatDateTimeInTimezone(
                              followUp.enquiry.nextFollowUpAt,
                              workspaceTimezone
                            )
                          : 'None scheduled'}
                      </span>
                    </p>
                  </>
                ) : (
                  <span className="text-sm text-[#64748B] dark:text-[#CBD5E1]">
                    No linked enquiry
                  </span>
                )}
              </dd>
            </div>

            <div className="min-w-0">
              <dt className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]">
                Linked Task
              </dt>
              <dd className="mt-1 flex flex-wrap items-center gap-2">
                {followUp.task ? (
                  <>
                    <Link
                      to={`/workspace/tasks/${followUp.task.id}`}
                      className="text-sm font-semibold text-[#0D9488] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:text-[#2DD4BF] dark:focus-visible:ring-[#2DD4BF] rounded"
                    >
                      {followUp.task.title}
                    </Link>
                    <StatusBadge status={followUp.task.status} />
                    <StatusBadge status={followUp.task.priority} />
                    {followUp.task.archivedAt && <StatusBadge status="ARCHIVED" />}
                  </>
                ) : (
                  <span className="text-sm text-[#64748B] dark:text-[#CBD5E1]">
                    No linked task
                  </span>
                )}
              </dd>
            </div>
          </dl>
        </section>
      </div>

      <FollowUpFormModal
        isOpen={isEditOpen}
        mode="edit"
        followUp={followUp}
        onClose={() => setIsEditOpen(false)}
        onSuccess={(updated) => {
          setIsEditOpen(false);
          setNotice(
            `Follow-up due ${formatDateTimeInTimezone(updated.dueAt, workspaceTimezone)} was updated.`
          );
        }}
      />

      <FollowUpActionDialog
        isOpen={actionMode !== null}
        followUp={followUp}
        action={actionMode}
        onClose={() => setActionMode(null)}
        onSuccess={(updated, action) => {
          setActionMode(null);
          setNotice(
            action === 'complete'
              ? `Follow-up due ${formatDateTimeInTimezone(updated.dueAt, workspaceTimezone)} was marked completed.`
              : `Follow-up due ${formatDateTimeInTimezone(updated.dueAt, workspaceTimezone)} was cancelled.`
          );
        }}
      />
    </div>
  );
}
