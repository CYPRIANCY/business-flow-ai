import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { ErrorAlert, SlideOverModal } from '../../../components';
import type { TaskDto } from '../../../types/domain';
import { applyServerValidationErrors, mapApiError } from '../../../utils/errorMapping';
import { useAuth } from '../../auth/AuthContext';
import {
  useActiveTaskCustomersOptions,
  useActiveTaskEnquiriesOptions,
  useCreateTask,
  useUpdateTask,
} from '../tasks.hooks';
import {
  TASK_PRIORITY_OPTIONS,
  TASK_STATUS_OPTIONS,
  createTaskFormSchema,
  getDefaultTaskFormValues,
  toCreateTaskPayload,
  toUpdateTaskPayload,
  type TaskEnquiryRelationshipInfo,
  type TaskFormValues,
} from '../tasks.schemas';

export interface TaskFormModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  task?: TaskDto | null;
  onClose: () => void;
  onSuccess: (task: TaskDto) => void;
}

const TASK_FORM_FIELDS: readonly (keyof TaskFormValues)[] = [
  'title',
  'description',
  'status',
  'priority',
  'dueAt',
  'customerId',
  'enquiryId',
  'assigneeId',
];

export function TaskFormModal({
  isOpen,
  mode,
  task,
  onClose,
  onSuccess,
}: TaskFormModalProps) {
  const idPrefix = useId();
  const { session } = useAuth();
  const workspaceTimezone = session?.workspace.timezone ?? 'Africa/Lagos';
  const currentUser = session?.user;

  const customersQuery = useActiveTaskCustomersOptions(isOpen);
  const enquiriesQuery = useActiveTaskEnquiriesOptions(isOpen);
  const createMutation = useCreateTask();
  const updateMutation = useUpdateTask();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [noChangesMessage, setNoChangesMessage] = useState<string | null>(null);

  const isPending = createMutation.isPending || updateMutation.isPending;
  const activeCustomers = useMemo(() => customersQuery.data ?? [], [customersQuery.data]);
  const activeEnquiries = useMemo(() => enquiriesQuery.data ?? [], [enquiriesQuery.data]);

  const preservedArchivedCustomer =
    mode === 'edit' && task?.customer && task.customer.archivedAt !== null
      ? task.customer
      : null;

  const preservedArchivedEnquiry =
    mode === 'edit' && task?.enquiry && task.enquiry.archivedAt !== null
      ? task.enquiry
      : null;

  const preservedOtherAssignee =
    mode === 'edit' &&
    task?.assignee &&
    currentUser &&
    task.assignee.id !== currentUser.id
      ? task.assignee
      : null;

  const resolveEnquiryInfo = useCallback(
    (enquiryId: string): TaskEnquiryRelationshipInfo | null => {
      if (!enquiryId) return null;
      const activeMatch = activeEnquiries.find((item) => item.id === enquiryId);
      if (activeMatch) {
        return { id: activeMatch.id, customerId: activeMatch.customerId };
      }
      if (preservedArchivedEnquiry && preservedArchivedEnquiry.id === enquiryId) {
        return {
          id: preservedArchivedEnquiry.id,
          customerId: preservedArchivedEnquiry.customerId,
        };
      }
      if (mode === 'edit' && task?.enquiry && task.enquiry.id === enquiryId) {
        return { id: task.enquiry.id, customerId: task.enquiry.customerId };
      }
      return null;
    },
    [activeEnquiries, preservedArchivedEnquiry, mode, task]
  );

  const schema = useMemo(
    () => createTaskFormSchema(workspaceTimezone, resolveEnquiryInfo),
    [workspaceTimezone, resolveEnquiryInfo]
  );

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    setError,
    clearErrors,
    formState: { errors },
  } = useForm<TaskFormValues>({
    resolver: zodResolver(schema),
    defaultValues: getDefaultTaskFormValues(
      mode === 'edit' ? task : null,
      workspaceTimezone
    ),
  });

  const selectedEnquiryId = watch('enquiryId');
  const selectedStatus = watch('status');

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    reset(getDefaultTaskFormValues(mode === 'edit' ? task : null, workspaceTimezone));
    setSubmitError(null);
    setNoChangesMessage(null);
    createMutation.reset();
    updateMutation.reset();
    // Reset only when modal opens or edited task updates
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, mode, task?.id, task?.updatedAt, workspaceTimezone, reset]);

  const selectedEnquiryDetails = useMemo(() => {
    if (!selectedEnquiryId) return null;
    const activeMatch = activeEnquiries.find((item) => item.id === selectedEnquiryId);
    if (activeMatch) {
      return {
        title: activeMatch.title,
        customerId: activeMatch.customerId,
        customerName: activeMatch.customer?.name ?? null,
        customerArchived: activeMatch.customer?.archivedAt !== null,
        isProspect: activeMatch.customerId === null,
      };
    }
    if (mode === 'edit' && task?.enquiry && task.enquiry.id === selectedEnquiryId) {
      return {
        title: task.enquiry.title,
        customerId: task.enquiry.customerId,
        customerName: task.customer?.name ?? null,
        customerArchived: task.customer?.archivedAt !== null,
        isProspect: task.enquiry.customerId === null,
      };
    }
    return null;
  }, [selectedEnquiryId, activeEnquiries, mode, task]);

  const handleEnquirySelectionChange = (nextEnquiryId: string) => {
    setValue('enquiryId', nextEnquiryId, { shouldDirty: true });
    clearErrors(['customerId', 'enquiryId']);
    if (noChangesMessage) setNoChangesMessage(null);

    if (!nextEnquiryId) {
      return;
    }

    const info = resolveEnquiryInfo(nextEnquiryId);
    if (!info) {
      return;
    }

    if (info.customerId) {
      const matchedActiveEnquiry = activeEnquiries.find((item) => item.id === nextEnquiryId);
      const isEnquiryChangedFromExisting =
        mode === 'create' || nextEnquiryId !== (task?.enquiryId ?? '');
      if (
        isEnquiryChangedFromExisting &&
        matchedActiveEnquiry?.customer?.archivedAt !== null &&
        matchedActiveEnquiry?.customer
      ) {
        setValue('customerId', '', { shouldDirty: true });
        setError('enquiryId', {
          type: 'manual',
          message:
            'This enquiry belongs to an archived customer and cannot be newly linked to a task.',
        });
        return;
      }

      setValue('customerId', info.customerId, { shouldDirty: true });
    } else {
      setValue('customerId', '', { shouldDirty: true });
    }
  };

  const onSubmit = handleSubmit(async (values) => {
    if (isPending) {
      return;
    }

    setSubmitError(null);
    setNoChangesMessage(null);

    // Prevent newly assigning an enquiry whose linked customer is archived
    if (values.enquiryId) {
      const isNewOrChangedEnquiry =
        mode === 'create' || values.enquiryId !== (task?.enquiryId ?? '');
      const matchedActive = activeEnquiries.find((item) => item.id === values.enquiryId);
      if (
        isNewOrChangedEnquiry &&
        matchedActive?.customerId &&
        matchedActive.customer?.archivedAt !== null
      ) {
        setError('enquiryId', {
          type: 'manual',
          message:
            'This enquiry belongs to an archived customer and cannot be newly linked to a task.',
        });
        return;
      }
    }

    try {
      if (mode === 'create') {
        const created = await createMutation.mutateAsync(
          toCreateTaskPayload(values, workspaceTimezone)
        );
        onSuccess(created);
        return;
      }

      if (!task) {
        return;
      }

      const updatePayload = toUpdateTaskPayload(values, task, workspaceTimezone);
      if (!updatePayload) {
        setNoChangesMessage('No changes were made. Edit at least one field before saving.');
        return;
      }

      const updated = await updateMutation.mutateAsync({
        id: task.id,
        payload: updatePayload,
      });
      onSuccess(updated);
    } catch (error) {
      const mapped = mapApiError(error);
      const unmapped = applyServerValidationErrors<TaskFormValues>(
        error,
        setError,
        TASK_FORM_FIELDS
      );

      if (unmapped.length > 0) {
        setSubmitError(unmapped[0]);
      } else if (Object.keys(mapped.fieldErrors).length === 0) {
        setSubmitError(mapped.message);
      } else {
        setSubmitError('Please review the highlighted fields and correct any invalid values.');
      }
    }
  });

  const inputBaseClass = (hasError: boolean) =>
    `mt-1.5 block h-11 w-full rounded-lg border bg-[#FFFFFF] px-3.5 text-sm text-[#102A43] placeholder:text-[#64748B]/75 transition-colors focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:placeholder:text-[#CBD5E1]/60 ${
      hasError
        ? 'border-red-500 focus:border-red-600 focus:ring-red-500/20 dark:border-red-400 dark:focus:border-red-400 dark:focus:ring-red-400/25'
        : 'border-slate-300 focus:border-[#0D9488] focus:ring-[#0D9488]/20 dark:border-slate-600 dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25'
    }`;

  const enquirySelectRegistration = register('enquiryId');

  return (
    <SlideOverModal
      isOpen={isOpen}
      onClose={onClose}
      closeDisabled={isPending}
      size="xl"
      title={mode === 'create' ? 'Add Task' : 'Edit Task'}
      subtitle={
        mode === 'create'
          ? 'Create an operational task linked to a customer, an enquiry, or as a standalone deliverable.'
          : `Update details for "${task?.title ?? 'this task'}".`
      }
    >
      <form
        onSubmit={onSubmit}
        noValidate
        onChange={() => {
          if (noChangesMessage) setNoChangesMessage(null);
        }}
        className="space-y-5"
      >
        {submitError && (
          <ErrorAlert message={submitError} onDismiss={() => setSubmitError(null)} />
        )}

        {noChangesMessage && (
          <div
            role="status"
            className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/50 dark:text-amber-200 sm:text-sm"
          >
            {noChangesMessage}
          </div>
        )}

        <div>
          <label
            htmlFor={`${idPrefix}-title`}
            className="block text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]"
          >
            Task title <span className="text-red-600 dark:text-red-400">*</span>
          </label>
          <input
            id={`${idPrefix}-title`}
            type="text"
            placeholder="Prepare technical proposal & pricing sheet"
            disabled={isPending}
            aria-required="true"
            aria-invalid={Boolean(errors.title) || undefined}
            aria-describedby={errors.title ? `${idPrefix}-title-error` : undefined}
            {...register('title')}
            className={inputBaseClass(Boolean(errors.title))}
          />
          {errors.title && (
            <p
              id={`${idPrefix}-title-error`}
              className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-300"
            >
              {errors.title.message}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor={`${idPrefix}-status`}
              className="block text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]"
            >
              Status
            </label>
            <select
              id={`${idPrefix}-status`}
              disabled={isPending}
              aria-invalid={Boolean(errors.status) || undefined}
              {...register('status')}
              className={inputBaseClass(Boolean(errors.status))}
            >
              {TASK_STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            {selectedStatus === 'COMPLETED' && (
              <p className="mt-1 text-xs text-[#64748B] dark:text-[#CBD5E1]">
                Completion timestamp is recorded automatically.
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-priority`}
              className="block text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]"
            >
              Priority
            </label>
            <select
              id={`${idPrefix}-priority`}
              disabled={isPending}
              aria-invalid={Boolean(errors.priority) || undefined}
              {...register('priority')}
              className={inputBaseClass(Boolean(errors.priority))}
            >
              {TASK_PRIORITY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <label
                htmlFor={`${idPrefix}-due-at`}
                className="block text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]"
              >
                Due date &amp; time ({workspaceTimezone})
              </label>
              <span className="text-xs text-[#64748B] dark:text-[#CBD5E1]">Optional</span>
            </div>
            <input
              id={`${idPrefix}-due-at`}
              type="datetime-local"
              disabled={isPending}
              aria-invalid={Boolean(errors.dueAt) || undefined}
              aria-describedby={errors.dueAt ? `${idPrefix}-due-at-error` : undefined}
              {...register('dueAt')}
              className={`${inputBaseClass(Boolean(errors.dueAt))} tabular-nums`}
            />
            {errors.dueAt && (
              <p
                id={`${idPrefix}-due-at-error`}
                className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-300"
              >
                {errors.dueAt.message}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-assignee`}
              className="block text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]"
            >
              Assignee
            </label>
            <select
              id={`${idPrefix}-assignee`}
              disabled={isPending}
              aria-invalid={Boolean(errors.assigneeId) || undefined}
              {...register('assigneeId')}
              className={inputBaseClass(Boolean(errors.assigneeId))}
            >
              <option value="">Unassigned</option>
              {currentUser && (
                <option value={currentUser.id}>
                  Assign to me ({currentUser.name})
                </option>
              )}
              {preservedOtherAssignee && (
                <option value={preservedOtherAssignee.id}>
                  {preservedOtherAssignee.name} (preserved)
                </option>
              )}
            </select>
            {errors.assigneeId && (
              <p className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-300">
                {errors.assigneeId.message}
              </p>
            )}
          </div>
        </div>

        {/* CRM Relationships */}
        <fieldset className="rounded-xl border border-slate-200 bg-[#F0FDFA]/50 p-4 dark:border-slate-700/80 dark:bg-[#0B1220]/60">
          <legend className="px-1 text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#CBD5E1]">
            CRM Relationships (Optional)
          </legend>

          <div className="mt-1 space-y-4">
            <div>
              <label
                htmlFor={`${idPrefix}-enquiry`}
                className="block text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]"
              >
                Linked enquiry
              </label>

              {enquiriesQuery.isError ? (
                <div className="mt-2">
                  <ErrorAlert
                    message="Unable to load active enquiries."
                    onRetry={() => void enquiriesQuery.refetch()}
                  />
                </div>
              ) : (
                <select
                  id={`${idPrefix}-enquiry`}
                  disabled={isPending || enquiriesQuery.isPending}
                  aria-invalid={Boolean(errors.enquiryId) || undefined}
                  aria-describedby={errors.enquiryId ? `${idPrefix}-enquiry-error` : undefined}
                  name={enquirySelectRegistration.name}
                  ref={enquirySelectRegistration.ref}
                  onBlur={enquirySelectRegistration.onBlur}
                  value={selectedEnquiryId}
                  onChange={(event) => handleEnquirySelectionChange(event.target.value)}
                  className={inputBaseClass(Boolean(errors.enquiryId))}
                >
                  <option value="">
                    {enquiriesQuery.isPending ? 'Loading active enquiries...' : 'No linked enquiry'}
                  </option>
                  {preservedArchivedEnquiry && (
                    <option value={preservedArchivedEnquiry.id}>
                      {preservedArchivedEnquiry.title} — Archived (preserved link)
                    </option>
                  )}
                  {activeEnquiries.map((enquiry) => (
                    <option key={enquiry.id} value={enquiry.id}>
                      {enquiry.title}
                      {enquiry.customer
                        ? ` (${enquiry.customer.name})`
                        : enquiry.prospectName
                          ? ` (Prospect: ${enquiry.prospectName})`
                          : ''}
                    </option>
                  ))}
                </select>
              )}

              {preservedArchivedEnquiry &&
                selectedEnquiryId === preservedArchivedEnquiry.id && (
                  <p className="mt-1.5 text-xs text-[#64748B] dark:text-[#CBD5E1]">
                    The currently linked enquiry is archived. You can preserve this link during
                    unrelated updates or select an active enquiry.
                  </p>
                )}

              {selectedEnquiryDetails && (
                <p className="mt-1.5 text-xs text-[#64748B] dark:text-[#CBD5E1]">
                  {selectedEnquiryDetails.isProspect
                    ? 'Selected enquiry is a prospect enquiry (customer must remain unlinked).'
                    : selectedEnquiryDetails.customerName
                      ? `Customer synced to enquiry's customer: ${selectedEnquiryDetails.customerName}.`
                      : 'Customer synced to the selected enquiry.'}
                </p>
              )}

              {errors.enquiryId && (
                <p
                  id={`${idPrefix}-enquiry-error`}
                  className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-300"
                >
                  {errors.enquiryId.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor={`${idPrefix}-customer`}
                className="block text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]"
              >
                Linked customer
              </label>

              {customersQuery.isError ? (
                <div className="mt-2">
                  <ErrorAlert
                    message="Unable to load active customers."
                    onRetry={() => void customersQuery.refetch()}
                  />
                </div>
              ) : (
                <select
                  id={`${idPrefix}-customer`}
                  disabled={isPending || customersQuery.isPending}
                  aria-invalid={Boolean(errors.customerId) || undefined}
                  aria-describedby={errors.customerId ? `${idPrefix}-customer-error` : undefined}
                  {...register('customerId')}
                  className={inputBaseClass(Boolean(errors.customerId))}
                >
                  <option value="">
                    {customersQuery.isPending ? 'Loading active customers...' : 'No linked customer'}
                  </option>
                  {preservedArchivedCustomer && (
                    <option value={preservedArchivedCustomer.id}>
                      {preservedArchivedCustomer.name}
                      {preservedArchivedCustomer.companyName
                        ? ` (${preservedArchivedCustomer.companyName})`
                        : ''}{' '}
                      — Archived (preserved link)
                    </option>
                  )}
                  {activeCustomers.map((customer) => (
                    <option key={customer.id} value={customer.id}>
                      {customer.name}
                      {customer.companyName ? ` (${customer.companyName})` : ''}
                    </option>
                  ))}
                </select>
              )}

              {preservedArchivedCustomer && (
                <p className="mt-1.5 text-xs text-[#64748B] dark:text-[#CBD5E1]">
                  The currently linked customer is archived. You can preserve this link during
                  unrelated edits or choose an active relationship.
                </p>
              )}

              {errors.customerId && (
                <p
                  id={`${idPrefix}-customer-error`}
                  className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-300"
                >
                  {errors.customerId.message}
                </p>
              )}
            </div>
          </div>
        </fieldset>

        <div>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <label
              htmlFor={`${idPrefix}-description`}
              className="block text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]"
            >
              Description / checklist notes
            </label>
            <span className="text-xs text-[#64748B] dark:text-[#CBD5E1]">Optional</span>
          </div>
          <textarea
            id={`${idPrefix}-description`}
            rows={3}
            placeholder="Deliverable details, acceptance criteria, or preparation notes..."
            disabled={isPending}
            aria-invalid={Boolean(errors.description) || undefined}
            {...register('description')}
            className={`mt-1.5 block w-full rounded-lg border bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#102A43] placeholder:text-[#64748B]/75 transition-colors focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:placeholder:text-[#CBD5E1]/60 ${
              errors.description
                ? 'border-red-500 focus:border-red-600 focus:ring-red-500/20 dark:border-red-400 dark:focus:border-red-400 dark:focus:ring-red-400/25'
                : 'border-slate-300 focus:border-[#0D9488] focus:ring-[#0D9488]/20 dark:border-slate-600 dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25'
            }`}
          />
          {errors.description && (
            <p className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-300">
              {errors.description.message}
            </p>
          )}
        </div>

        <div className="flex flex-col-reverse gap-2.5 border-t border-slate-200 pt-5 dark:border-slate-700/80 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            className="inline-flex h-11 items-center justify-center rounded-lg border border-slate-300 bg-[#FFFFFF] px-4 text-sm font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap"
          >
            Cancel
          </button>

          <button
            type="submit"
            disabled={isPending}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[#0D9488] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#0F766E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#2DD4BF] dark:text-[#0B1220] dark:hover:bg-[#5EEAD4] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap"
          >
            {isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            <span>
              {isPending
                ? mode === 'create'
                  ? 'Creating...'
                  : 'Saving...'
                : mode === 'create'
                  ? 'Create Task'
                  : 'Save Changes'}
            </span>
          </button>
        </div>
      </form>
    </SlideOverModal>
  );
}
