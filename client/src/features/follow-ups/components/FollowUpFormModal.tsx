import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { ErrorAlert, SlideOverModal } from '../../../components';
import type { FollowUpDto } from '../../../types/domain';
import { applyServerValidationErrors, mapApiError } from '../../../utils/errorMapping';
import { useAuth } from '../../auth/AuthContext';
import {
  useActiveFollowUpCustomersOptions,
  useActiveFollowUpEnquiriesOptions,
  useActiveFollowUpTasksOptions,
  useCreateFollowUp,
  useUpdateFollowUp,
} from '../followUps.hooks';
import {
  FOLLOW_UP_STATUS_OPTIONS,
  createFollowUpFormSchema,
  getDefaultFollowUpFormValues,
  toCreateFollowUpPayload,
  toUpdateFollowUpPayload,
  type FollowUpEnquiryRelationshipInfo,
  type FollowUpFormValues,
  type FollowUpTaskRelationshipInfo,
} from '../followUps.schemas';

export interface FollowUpFormModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  followUp?: FollowUpDto | null;
  onClose: () => void;
  onSuccess: (followUp: FollowUpDto) => void;
}

const FOLLOW_UP_FORM_FIELDS: readonly (keyof FollowUpFormValues)[] = [
  'dueAt',
  'status',
  'notes',
  'outcome',
  'customerId',
  'enquiryId',
  'taskId',
];

export function FollowUpFormModal({
  isOpen,
  mode,
  followUp,
  onClose,
  onSuccess,
}: FollowUpFormModalProps) {
  const idPrefix = useId();
  const { session } = useAuth();
  const workspaceTimezone = session?.workspace.timezone ?? 'Africa/Lagos';

  const customersQuery = useActiveFollowUpCustomersOptions(isOpen);
  const enquiriesQuery = useActiveFollowUpEnquiriesOptions(isOpen);
  const tasksQuery = useActiveFollowUpTasksOptions(isOpen);
  const createMutation = useCreateFollowUp();
  const updateMutation = useUpdateFollowUp();

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [noChangesMessage, setNoChangesMessage] = useState<string | null>(null);

  const isPending = createMutation.isPending || updateMutation.isPending;
  const activeCustomers = useMemo(() => customersQuery.data ?? [], [customersQuery.data]);
  const activeEnquiries = useMemo(() => enquiriesQuery.data ?? [], [enquiriesQuery.data]);
  const activeTasks = useMemo(() => tasksQuery.data ?? [], [tasksQuery.data]);

  const preservedArchivedCustomer =
    mode === 'edit' && followUp?.customer && followUp.customer.archivedAt !== null
      ? followUp.customer
      : null;

  const preservedArchivedEnquiry =
    mode === 'edit' && followUp?.enquiry && followUp.enquiry.archivedAt !== null
      ? followUp.enquiry
      : null;

  const preservedArchivedTask =
    mode === 'edit' && followUp?.task && followUp.task.archivedAt !== null
      ? followUp.task
      : null;

  const resolveEnquiryInfo = useCallback(
    (enquiryId: string): FollowUpEnquiryRelationshipInfo | null => {
      if (!enquiryId) return null;
      const isChangedFromExisting =
        mode === 'create' || enquiryId !== (followUp?.enquiryId ?? '');

      const activeMatch = activeEnquiries.find((item) => item.id === enquiryId);
      if (activeMatch) {
        return {
          id: activeMatch.id,
          customerId: activeMatch.customerId,
          customerArchived: Boolean(
            activeMatch.customer && activeMatch.customer.archivedAt !== null
          ),
          isChangedFromExisting,
        };
      }

      if (preservedArchivedEnquiry && preservedArchivedEnquiry.id === enquiryId) {
        return {
          id: preservedArchivedEnquiry.id,
          customerId: preservedArchivedEnquiry.customerId,
          customerArchived: Boolean(
            followUp?.customer && followUp.customer.archivedAt !== null
          ),
          isChangedFromExisting,
        };
      }

      if (mode === 'edit' && followUp?.enquiry && followUp.enquiry.id === enquiryId) {
        return {
          id: followUp.enquiry.id,
          customerId: followUp.enquiry.customerId,
          customerArchived: Boolean(
            followUp.customer && followUp.customer.archivedAt !== null
          ),
          isChangedFromExisting,
        };
      }

      return null;
    },
    [activeEnquiries, preservedArchivedEnquiry, mode, followUp]
  );

  const resolveTaskInfo = useCallback(
    (taskId: string): FollowUpTaskRelationshipInfo | null => {
      if (!taskId) return null;
      const activeMatch = activeTasks.find((item) => item.id === taskId);
      if (activeMatch) {
        return {
          id: activeMatch.id,
          customerId: activeMatch.customerId,
          enquiryId: activeMatch.enquiryId,
          customerArchived: Boolean(
            activeMatch.customer && activeMatch.customer.archivedAt !== null
          ),
          enquiryArchived: Boolean(
            activeMatch.enquiry && activeMatch.enquiry.archivedAt !== null
          ),
        };
      }

      if (preservedArchivedTask && preservedArchivedTask.id === taskId) {
        return {
          id: preservedArchivedTask.id,
          customerId: preservedArchivedTask.customerId,
          enquiryId: preservedArchivedTask.enquiryId,
          customerArchived: Boolean(
            followUp?.customer && followUp.customer.archivedAt !== null
          ),
          enquiryArchived: Boolean(
            followUp?.enquiry && followUp.enquiry.archivedAt !== null
          ),
        };
      }

      if (mode === 'edit' && followUp?.task && followUp.task.id === taskId) {
        return {
          id: followUp.task.id,
          customerId: followUp.task.customerId,
          enquiryId: followUp.task.enquiryId,
          customerArchived: Boolean(
            followUp.customer && followUp.customer.archivedAt !== null
          ),
          enquiryArchived: Boolean(
            followUp.enquiry && followUp.enquiry.archivedAt !== null
          ),
        };
      }

      return null;
    },
    [activeTasks, preservedArchivedTask, mode, followUp]
  );

  const schema = useMemo(
    () =>
      createFollowUpFormSchema(workspaceTimezone, resolveEnquiryInfo, resolveTaskInfo),
    [workspaceTimezone, resolveEnquiryInfo, resolveTaskInfo]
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
  } = useForm<FollowUpFormValues>({
    resolver: zodResolver(schema),
    defaultValues: getDefaultFollowUpFormValues(
      mode === 'edit' ? followUp : null,
      workspaceTimezone
    ),
  });

  const selectedEnquiryId = watch('enquiryId');
  const selectedTaskId = watch('taskId');
  const selectedStatus = watch('status');

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    reset(
      getDefaultFollowUpFormValues(
        mode === 'edit' ? followUp : null,
        workspaceTimezone
      )
    );
    setSubmitError(null);
    setNoChangesMessage(null);
    createMutation.reset();
    updateMutation.reset();
    // Reset only when modal opens or edited follow-up changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, mode, followUp?.id, followUp?.updatedAt, workspaceTimezone, reset]);

  const selectedEnquiryDetails = useMemo(() => {
    if (!selectedEnquiryId) return null;
    const activeMatch = activeEnquiries.find((item) => item.id === selectedEnquiryId);
    if (activeMatch) {
      return {
        title: activeMatch.title,
        customerId: activeMatch.customerId,
        customerName: activeMatch.customer?.name ?? null,
        customerArchived: Boolean(
          activeMatch.customer && activeMatch.customer.archivedAt !== null
        ),
        isProspect: activeMatch.customerId === null,
      };
    }
    if (mode === 'edit' && followUp?.enquiry && followUp.enquiry.id === selectedEnquiryId) {
      return {
        title: followUp.enquiry.title,
        customerId: followUp.enquiry.customerId,
        customerName: followUp.customer?.name ?? null,
        customerArchived: Boolean(
          followUp.customer && followUp.customer.archivedAt !== null
        ),
        isProspect: followUp.enquiry.customerId === null,
      };
    }
    return null;
  }, [selectedEnquiryId, activeEnquiries, mode, followUp]);

  const selectedTaskDetails = useMemo(() => {
    if (!selectedTaskId) return null;
    const activeMatch = activeTasks.find((item) => item.id === selectedTaskId);
    if (activeMatch) {
      return {
        title: activeMatch.title,
        customerName: activeMatch.customer?.name ?? null,
        enquiryTitle: activeMatch.enquiry?.title ?? null,
      };
    }
    if (mode === 'edit' && followUp?.task && followUp.task.id === selectedTaskId) {
      return {
        title: followUp.task.title,
        customerName: followUp.customer?.name ?? null,
        enquiryTitle: followUp.enquiry?.title ?? null,
      };
    }
    return null;
  }, [selectedTaskId, activeTasks, mode, followUp]);

  const handleEnquirySelectionChange = (nextEnquiryId: string) => {
    setValue('enquiryId', nextEnquiryId, { shouldDirty: true });
    clearErrors(['customerId', 'enquiryId', 'taskId']);
    if (noChangesMessage) setNoChangesMessage(null);

    if (!nextEnquiryId) {
      return;
    }

    const info = resolveEnquiryInfo(nextEnquiryId);
    if (!info) {
      return;
    }

    if (info.isChangedFromExisting && info.customerArchived) {
      setValue('customerId', '', { shouldDirty: true });
      setError('enquiryId', {
        type: 'manual',
        message:
          'This enquiry belongs to an archived customer and cannot be newly linked to a follow-up.',
      });
      return;
    }

    if (info.customerId) {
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

    try {
      if (mode === 'create') {
        const created = await createMutation.mutateAsync(
          toCreateFollowUpPayload(values, workspaceTimezone)
        );
        onSuccess(created);
        return;
      }

      if (!followUp) {
        return;
      }

      const updatePayload = toUpdateFollowUpPayload(
        values,
        followUp,
        workspaceTimezone
      );
      if (!updatePayload) {
        setNoChangesMessage(
          'No changes were made. Edit at least one field before saving.'
        );
        return;
      }

      const updated = await updateMutation.mutateAsync({
        id: followUp.id,
        payload: updatePayload,
      });
      onSuccess(updated);
    } catch (error) {
      const mapped = mapApiError(error);
      const unmapped = applyServerValidationErrors<FollowUpFormValues>(
        error,
        setError,
        FOLLOW_UP_FORM_FIELDS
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
  const isEditingPending = mode === 'edit' && followUp?.status === 'PENDING';

  return (
    <SlideOverModal
      isOpen={isOpen}
      onClose={onClose}
      closeDisabled={isPending}
      size="xl"
      title={
        mode === 'create'
          ? 'Schedule Follow-up'
          : isEditingPending
            ? 'Edit & Reschedule Follow-up'
            : 'Edit Follow-up'
      }
      subtitle={
        mode === 'create'
          ? 'Schedule a callback or check-in linked to at least one customer, enquiry, or task.'
          : isEditingPending
            ? 'Reschedule the due date, update notes or outcome, or adjust linked CRM records.'
            : 'Update follow-up status, notes, outcome, or linked CRM records.'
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

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor={`${idPrefix}-due-at`}
              className="block text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]"
            >
              Due date &amp; time ({workspaceTimezone}){' '}
              <span className="text-red-600 dark:text-red-400">*</span>
            </label>
            <input
              id={`${idPrefix}-due-at`}
              type="datetime-local"
              disabled={isPending}
              aria-required="true"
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
              {FOLLOW_UP_STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            {selectedStatus === 'COMPLETED' && (
              <p className="mt-1 text-xs text-[#64748B] dark:text-[#CBD5E1]">
                Completion timestamp is recorded automatically and linked enquiry schedule updates.
              </p>
            )}
            {selectedStatus === 'CANCELLED' && (
              <p className="mt-1 text-xs text-[#64748B] dark:text-[#CBD5E1]">
                Cancelling retains full follow-up history and recalculates linked enquiry schedule.
              </p>
            )}
          </div>
        </div>

        {/* CRM Relationships (at least one required) */}
        <fieldset className="rounded-xl border border-slate-200 bg-[#F0FDFA]/50 p-4 dark:border-slate-700/80 dark:bg-[#0B1220]/60">
          <legend className="px-1 text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#CBD5E1]">
            Linked CRM Record (At least one required)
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
                    rescheduling or unrelated updates, or switch to an active link.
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
                  rescheduling or unrelated updates, or choose an active relationship.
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

            <div>
              <label
                htmlFor={`${idPrefix}-task`}
                className="block text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]"
              >
                Linked task
              </label>

              {tasksQuery.isError ? (
                <div className="mt-2">
                  <ErrorAlert
                    message="Unable to load active tasks."
                    onRetry={() => void tasksQuery.refetch()}
                  />
                </div>
              ) : (
                <select
                  id={`${idPrefix}-task`}
                  disabled={isPending || tasksQuery.isPending}
                  aria-invalid={Boolean(errors.taskId) || undefined}
                  aria-describedby={errors.taskId ? `${idPrefix}-task-error` : undefined}
                  {...register('taskId')}
                  className={inputBaseClass(Boolean(errors.taskId))}
                >
                  <option value="">
                    {tasksQuery.isPending ? 'Loading active tasks...' : 'No linked task'}
                  </option>
                  {preservedArchivedTask && (
                    <option value={preservedArchivedTask.id}>
                      {preservedArchivedTask.title} — Archived (preserved link)
                    </option>
                  )}
                  {activeTasks.map((task) => (
                    <option key={task.id} value={task.id}>
                      {task.title}
                      {task.customer
                        ? ` (${task.customer.name})`
                        : task.enquiry
                          ? ` (${task.enquiry.title})`
                          : ''}
                    </option>
                  ))}
                </select>
              )}

              {preservedArchivedTask && selectedTaskId === preservedArchivedTask.id && (
                <p className="mt-1.5 text-xs text-[#64748B] dark:text-[#CBD5E1]">
                  The currently linked task is archived. You can preserve this link during
                  rescheduling or unrelated updates, or switch to an active task.
                </p>
              )}

              {selectedTaskDetails &&
                (selectedTaskDetails.customerName || selectedTaskDetails.enquiryTitle) && (
                  <p className="mt-1.5 text-xs text-[#64748B] dark:text-[#CBD5E1]">
                    Linked task context:
                    {selectedTaskDetails.customerName
                      ? ` Customer ${selectedTaskDetails.customerName}`
                      : ''}
                    {selectedTaskDetails.customerName && selectedTaskDetails.enquiryTitle
                      ? ' ·'
                      : ''}
                    {selectedTaskDetails.enquiryTitle
                      ? ` Enquiry ${selectedTaskDetails.enquiryTitle}`
                      : ''}
                    . Additional links chosen here must match the task&apos;s records.
                  </p>
                )}

              {errors.taskId && (
                <p
                  id={`${idPrefix}-task-error`}
                  className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-300"
                >
                  {errors.taskId.message}
                </p>
              )}
            </div>
          </div>
        </fieldset>

        <div>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <label
              htmlFor={`${idPrefix}-notes`}
              className="block text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]"
            >
              Follow-up plan / notes
            </label>
            <span className="text-xs text-[#64748B] dark:text-[#CBD5E1]">Optional</span>
          </div>
          <textarea
            id={`${idPrefix}-notes`}
            rows={3}
            placeholder="Call agenda, proposal questions to confirm, or preparation notes..."
            disabled={isPending}
            aria-invalid={Boolean(errors.notes) || undefined}
            aria-describedby={errors.notes ? `${idPrefix}-notes-error` : undefined}
            {...register('notes')}
            className={`mt-1.5 block w-full rounded-lg border bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#102A43] placeholder:text-[#64748B]/75 transition-colors focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:placeholder:text-[#CBD5E1]/60 ${
              errors.notes
                ? 'border-red-500 focus:border-red-600 focus:ring-red-500/20 dark:border-red-400 dark:focus:border-red-400 dark:focus:ring-red-400/25'
                : 'border-slate-300 focus:border-[#0D9488] focus:ring-[#0D9488]/20 dark:border-slate-600 dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25'
            }`}
          />
          {errors.notes && (
            <p
              id={`${idPrefix}-notes-error`}
              className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-300"
            >
              {errors.notes.message}
            </p>
          )}
        </div>

        <div>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <label
              htmlFor={`${idPrefix}-outcome`}
              className="block text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]"
            >
              Outcome summary
            </label>
            <span className="text-xs text-[#64748B] dark:text-[#CBD5E1]">Optional</span>
          </div>
          <textarea
            id={`${idPrefix}-outcome`}
            rows={2}
            placeholder="Decision reached, customer feedback, or reason for rescheduling/cancellation..."
            disabled={isPending}
            aria-invalid={Boolean(errors.outcome) || undefined}
            aria-describedby={errors.outcome ? `${idPrefix}-outcome-error` : undefined}
            {...register('outcome')}
            className={`mt-1.5 block w-full rounded-lg border bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#102A43] placeholder:text-[#64748B]/75 transition-colors focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:placeholder:text-[#CBD5E1]/60 ${
              errors.outcome
                ? 'border-red-500 focus:border-red-600 focus:ring-red-500/20 dark:border-red-400 dark:focus:border-red-400 dark:focus:ring-red-400/25'
                : 'border-slate-300 focus:border-[#0D9488] focus:ring-[#0D9488]/20 dark:border-slate-600 dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25'
            }`}
          />
          {errors.outcome && (
            <p
              id={`${idPrefix}-outcome-error`}
              className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-300"
            >
              {errors.outcome.message}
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
                  ? 'Scheduling...'
                  : 'Saving...'
                : mode === 'create'
                  ? 'Schedule Follow-up'
                  : 'Save Changes'}
            </span>
          </button>
        </div>
      </form>
    </SlideOverModal>
  );
}
