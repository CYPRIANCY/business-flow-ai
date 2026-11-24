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
import type { TaskPriority, TaskStatus, UpdateTaskPayload } from '../../../types/domain';
import { mapApiError } from '../../../utils/errorMapping';
import { formatDateTimeInTimezone } from '../../../utils/formatters';
import { useAuth } from '../../auth/AuthContext';
import { TaskArchiveDialog } from '../components/TaskArchiveDialog';
import { TaskFormModal } from '../components/TaskFormModal';
import { useTaskDetail, useUpdateTask } from '../tasks.hooks';
import {
  TASK_PRIORITY_OPTIONS,
  TASK_STATUS_OPTIONS,
  isTaskOverdue,
  isValidTaskId,
} from '../tasks.schemas';

interface TaskDetailLocationState {
  notice?: string;
  fromSearch?: string;
}

export function TaskDetailPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const statusIdPrefix = useId();
  const { session } = useAuth();
  const locationState = (location.state as TaskDetailLocationState | null) ?? null;

  const workspaceTimezone = session?.workspace.timezone ?? 'Africa/Lagos';
  const backToTasksPath = `/workspace/tasks${locationState?.fromSearch ?? ''}`;

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isArchiveOpen, setIsArchiveOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(locationState?.notice ?? null);

  const validId = isValidTaskId(id);
  const taskQuery = useTaskDetail(id);
  const workflowMutation = useUpdateTask();

  const [selectedStatus, setSelectedStatus] = useState<TaskStatus>('OPEN');
  const [selectedPriority, setSelectedPriority] = useState<TaskPriority>('MEDIUM');
  const [workflowError, setWorkflowError] = useState<string | null>(null);

  useEffect(() => {
    setNotice(locationState?.notice ?? null);
  }, [id, locationState?.notice]);

  useEffect(() => {
    if (!taskQuery.data) return;
    setSelectedStatus(taskQuery.data.status);
    setSelectedPriority(taskQuery.data.priority);
    setWorkflowError(null);
  }, [taskQuery.data]);

  if (!validId) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Task Not Found"
          subtitle="The task identifier in this URL is invalid."
          breadcrumbs={[
            { label: 'Overview', to: '/workspace' },
            { label: 'Tasks', to: backToTasksPath },
            { label: 'Not found' },
          ]}
        />

        <EmptyState
          title="Invalid task identifier"
          description="Check the link or return to your Tasks list to select an existing task."
          icon={<FileWarning className="h-6 w-6" aria-hidden="true" />}
          action={
            <Link
              to={backToTasksPath}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-[#FFFFFF] px-4 text-sm font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF]"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Back to Tasks</span>
            </Link>
          }
        />
      </div>
    );
  }

  if (taskQuery.isPending) {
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
          Loading task details...
        </p>
      </div>
    );
  }

  if (taskQuery.isError) {
    const err = taskQuery.error;
    const isNotFound =
      err instanceof ApiClientError &&
      (err.status === 404 || err.code === 'TASK_NOT_FOUND');

    if (isNotFound) {
      return (
        <div className="space-y-5">
          <PageHeader
            title="Task Not Found"
            subtitle="This task does not exist or is not accessible in your workspace."
            breadcrumbs={[
              { label: 'Overview', to: '/workspace' },
              { label: 'Tasks', to: backToTasksPath },
              { label: 'Not found' },
            ]}
          />

          <EmptyState
            title="Task could not be found"
            description="The requested task may belong to another workspace or have an outdated link."
            icon={<FileWarning className="h-6 w-6" aria-hidden="true" />}
            action={
              <Link
                to={backToTasksPath}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-[#FFFFFF] px-4 text-sm font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF]"
              >
                <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Back to Tasks</span>
              </Link>
            }
          />
        </div>
      );
    }

    return (
      <div className="space-y-5">
        <PageHeader
          title="Task Details"
          breadcrumbs={[
            { label: 'Overview', to: '/workspace' },
            { label: 'Tasks', to: backToTasksPath },
            { label: 'Details' },
          ]}
        />

        <ErrorAlert
          title="Unable to load task"
          error={err}
          onRetry={() => void taskQuery.refetch()}
        />

        <div>
          <Link
            to={backToTasksPath}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-[#FFFFFF] px-4 text-sm font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF]"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Back to Tasks</span>
          </Link>
        </div>
      </div>
    );
  }

  const task = taskQuery.data;
  const isArchived = task.archivedAt !== null;
  const overdue = isTaskOverdue(task);
  const workflowUnchanged =
    selectedStatus === task.status && selectedPriority === task.priority;

  const handleWorkflowSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (workflowMutation.isPending) return;

    setWorkflowError(null);

    const payload: UpdateTaskPayload = {};
    if (selectedStatus !== task.status) {
      payload.status = selectedStatus;
    }
    if (selectedPriority !== task.priority) {
      payload.priority = selectedPriority;
    }

    if (Object.keys(payload).length === 0) {
      setWorkflowError('Select a different status or priority before updating.');
      return;
    }

    try {
      const updated = await workflowMutation.mutateAsync({
        id: task.id,
        payload,
      });
      setNotice(
        `Task updated (${updated.status.replace(/_/g, ' ')} · ${updated.priority}).`
      );
    } catch (error) {
      setWorkflowError(mapApiError(error).message);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={task.title}
        subtitle={`Priority: ${task.priority} · Assignee: ${task.assignee ? task.assignee.name : 'Unassigned'}`}
        breadcrumbs={[
          { label: 'Overview', to: '/workspace' },
          { label: 'Tasks', to: backToTasksPath },
          { label: task.title },
        ]}
        actions={
          <>
            <Link
              to={backToTasksPath}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-[#FFFFFF] px-3.5 text-sm font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap"
            >
              <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Back to Tasks</span>
            </Link>

            <button
              type="button"
              onClick={() => setIsEditOpen(true)}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#0D9488] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#0F766E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:bg-[#2DD4BF] dark:text-[#0B1220] dark:hover:bg-[#5EEAD4] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap"
            >
              <Edit3 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Edit Task</span>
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
              <span>{isArchived ? 'Restore Task' : 'Archive Task'}</span>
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
          This task was archived on{' '}
          <span className="font-semibold text-[#102A43] dark:text-[#F8FAFC] tabular-nums">
            {formatDateTimeInTimezone(task.archivedAt, workspaceTimezone)}
          </span>
          . Linked records remain readable, and you can restore it at any time.
        </div>
      )}

      {/* Quick Status & Priority Update */}
      <section
        aria-label="Task status and priority management"
        className="rounded-2xl border border-slate-200 bg-[#FFFFFF] p-5 dark:border-slate-700/80 dark:bg-[#172337] sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-700/80">
          <div>
            <h2 className="text-base font-semibold text-[#102A43] dark:text-[#F8FAFC]">
              Status &amp; Priority
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#CBD5E1]">
              Update task progress or urgency. Completing a task sets completed time; reopening clears it.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={task.status} size="md" />
            <StatusBadge status={task.priority} size="md" />
            {overdue && <StatusBadge status="OVERDUE" size="md" />}
            {isArchived && <StatusBadge status="ARCHIVED" size="md" />}
          </div>
        </div>

        <form onSubmit={(e) => void handleWorkflowSubmit(e)} noValidate className="mt-4 space-y-3">
          {workflowError && (
            <ErrorAlert message={workflowError} onDismiss={() => setWorkflowError(null)} />
          )}

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1 sm:max-w-xs">
              <label
                htmlFor={`${statusIdPrefix}-quick-status`}
                className="block text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]"
              >
                Task status
              </label>
              <select
                id={`${statusIdPrefix}-quick-status`}
                value={selectedStatus}
                disabled={workflowMutation.isPending}
                onChange={(event) => {
                  setSelectedStatus(event.target.value as TaskStatus);
                  setWorkflowError(null);
                }}
                className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-sm font-medium text-[#102A43] focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25"
              >
                {TASK_STATUS_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0 flex-1 sm:max-w-xs">
              <label
                htmlFor={`${statusIdPrefix}-quick-priority`}
                className="block text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]"
              >
                Task priority
              </label>
              <select
                id={`${statusIdPrefix}-quick-priority`}
                value={selectedPriority}
                disabled={workflowMutation.isPending}
                onChange={(event) => {
                  setSelectedPriority(event.target.value as TaskPriority);
                  setWorkflowError(null);
                }}
                className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-sm font-medium text-[#102A43] focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25"
              >
                {TASK_PRIORITY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={workflowMutation.isPending || workflowUnchanged}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-[#0D9488] bg-[#F0FDFA] px-4 text-sm font-semibold text-[#0D9488] transition-colors hover:bg-[#0D9488] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] disabled:cursor-not-allowed disabled:opacity-60 dark:border-[#2DD4BF] dark:bg-[#0D9488]/20 dark:text-[#2DD4BF] dark:hover:bg-[#2DD4BF] dark:hover:text-[#0B1220] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap"
            >
              {workflowMutation.isPending && (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              )}
              <span>{workflowMutation.isPending ? 'Updating...' : 'Update Task'}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Main Details & Relationships */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <section
          aria-label="Task overview details"
          className="rounded-2xl border border-slate-200 bg-[#FFFFFF] p-5 dark:border-slate-700/80 dark:bg-[#172337] sm:p-6 lg:col-span-2"
        >
          <h2 className="border-b border-slate-200 pb-4 text-base font-semibold text-[#102A43] dark:border-slate-700/80 dark:text-[#F8FAFC]">
            Task Details
          </h2>

          <dl className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2">
            <div className="min-w-0">
              <dt className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]">
                Due Date ({workspaceTimezone})
              </dt>
              <dd className="mt-1 text-sm font-medium text-[#102A43] dark:text-[#F8FAFC] tabular-nums">
                {task.dueAt
                  ? formatDateTimeInTimezone(task.dueAt, workspaceTimezone)
                  : 'No due date'}
              </dd>
            </div>

            <div className="min-w-0">
              <dt className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]">
                Completed At
              </dt>
              <dd className="mt-1 text-sm font-medium text-[#102A43] dark:text-[#F8FAFC] tabular-nums">
                {task.completedAt
                  ? formatDateTimeInTimezone(task.completedAt, workspaceTimezone)
                  : 'Not completed'}
              </dd>
            </div>

            <div className="min-w-0">
              <dt className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]">Created</dt>
              <dd className="mt-1 text-sm font-medium text-[#102A43] dark:text-[#F8FAFC] tabular-nums">
                {formatDateTimeInTimezone(task.createdAt, workspaceTimezone)}
              </dd>
            </div>

            <div className="min-w-0">
              <dt className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]">
                Last Updated
              </dt>
              <dd className="mt-1 text-sm font-medium text-[#102A43] dark:text-[#F8FAFC] tabular-nums">
                {formatDateTimeInTimezone(task.updatedAt, workspaceTimezone)}
              </dd>
            </div>
          </dl>

          <div className="mt-6 border-t border-slate-200 pt-5 dark:border-slate-700/80">
            <h3 className="text-xs font-medium uppercase tracking-wider text-[#64748B] dark:text-[#CBD5E1]">
              Description
            </h3>
            <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-[#102A43] dark:text-[#F8FAFC]">
              {task.description ?? 'No description provided for this task.'}
            </p>
          </div>
        </section>

        <section
          aria-label="Task relationships and assignee"
          className="rounded-2xl border border-slate-200 bg-[#FFFFFF] p-5 dark:border-slate-700/80 dark:bg-[#172337] sm:p-6"
        >
          <h2 className="border-b border-slate-200 pb-4 text-base font-semibold text-[#102A43] dark:border-slate-700/80 dark:text-[#F8FAFC]">
            Relationships &amp; Assignee
          </h2>

          <dl className="mt-5 space-y-4">
            <div className="min-w-0">
              <dt className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]">Assignee</dt>
              <dd className="mt-1 break-words text-sm font-semibold text-[#102A43] dark:text-[#F8FAFC]">
                {task.assignee ? (
                  <div>
                    <p>{task.assignee.name}</p>
                    <p className="mt-0.5 text-xs font-normal text-[#64748B] dark:text-[#CBD5E1]">
                      {task.assignee.email}
                    </p>
                  </div>
                ) : (
                  <span className="font-normal text-[#64748B] dark:text-[#CBD5E1]">Unassigned</span>
                )}
              </dd>
            </div>

            <div className="min-w-0">
              <dt className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]">
                Linked Customer
              </dt>
              <dd className="mt-1 flex flex-wrap items-center gap-2">
                {task.customer ? (
                  <>
                    <Link
                      to={`/workspace/customers/${task.customer.id}`}
                      className="text-sm font-semibold text-[#0D9488] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:text-[#2DD4BF] dark:focus-visible:ring-[#2DD4BF] rounded"
                    >
                      {task.customer.name}
                    </Link>
                    {task.customer.archivedAt && <StatusBadge status="ARCHIVED" />}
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
              <dd className="mt-1 flex flex-wrap items-center gap-2">
                {task.enquiry ? (
                  <>
                    <Link
                      to={`/workspace/enquiries/${task.enquiry.id}`}
                      className="text-sm font-semibold text-[#0D9488] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:text-[#2DD4BF] dark:focus-visible:ring-[#2DD4BF] rounded"
                    >
                      {task.enquiry.title}
                    </Link>
                    <StatusBadge status={task.enquiry.status} />
                    {task.enquiry.archivedAt && <StatusBadge status="ARCHIVED" />}
                  </>
                ) : (
                  <span className="text-sm text-[#64748B] dark:text-[#CBD5E1]">
                    No linked enquiry
                  </span>
                )}
              </dd>
            </div>
          </dl>
        </section>
      </div>

      <TaskFormModal
        isOpen={isEditOpen}
        mode="edit"
        task={task}
        onClose={() => setIsEditOpen(false)}
        onSuccess={(updated) => {
          setIsEditOpen(false);
          setNotice(`Task "${updated.title}" was updated.`);
        }}
      />

      <TaskArchiveDialog
        isOpen={isArchiveOpen}
        task={task}
        onClose={() => setIsArchiveOpen(false)}
        onSuccess={(updated) => {
          setIsArchiveOpen(false);
          setNotice(
            updated.archivedAt
              ? `Task "${updated.title}" has been archived.`
              : `Task "${updated.title}" has been restored.`
          );
        }}
      />
    </div>
  );
}
