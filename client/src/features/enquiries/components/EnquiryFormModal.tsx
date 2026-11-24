import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { useEffect, useId, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { ErrorAlert, SlideOverModal } from '../../../components';
import {
  SUPPORTED_CURRENCIES,
  type EnquiryDto,
} from '../../../types/domain';
import { applyServerValidationErrors, mapApiError } from '../../../utils/errorMapping';
import { useAuth } from '../../auth/AuthContext';
import {
  useActiveCustomersOptions,
  useCreateEnquiry,
  useUpdateEnquiry,
} from '../enquiries.hooks';
import {
  AGENCY_ENQUIRY_SOURCES,
  ENQUIRY_STATUS_OPTIONS,
  createEnquiryFormSchema,
  getDefaultEnquiryFormValues,
  toCreateEnquiryPayload,
  toUpdateEnquiryPayload,
  type EnquiryFormValues,
  type EnquiryLinkMode,
} from '../enquiries.schemas';

export interface EnquiryFormModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  enquiry?: EnquiryDto | null;
  onClose: () => void;
  onSuccess: (enquiry: EnquiryDto) => void;
}

const ENQUIRY_FORM_FIELDS: readonly (keyof EnquiryFormValues)[] = [
  'customerId',
  'prospectName',
  'prospectPhone',
  'prospectEmail',
  'prospectCompany',
  'title',
  'description',
  'source',
  'status',
  'estimatedValue',
  'currency',
  'receivedAt',
  'lostReason',
];

export function EnquiryFormModal({
  isOpen,
  mode,
  enquiry,
  onClose,
  onSuccess,
}: EnquiryFormModalProps) {
  const idPrefix = useId();
  const sourceListId = `${idPrefix}-source-suggestions`;
  const { session } = useAuth();
  const defaultCurrency = session?.workspace.defaultCurrency ?? 'NGN';
  const workspaceTimezone = session?.workspace.timezone ?? 'Africa/Lagos';

  const schema = useMemo(() => createEnquiryFormSchema(workspaceTimezone), [workspaceTimezone]);
  const customersQuery = useActiveCustomersOptions(isOpen);
  const createMutation = useCreateEnquiry();
  const updateMutation = useUpdateEnquiry();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [noChangesMessage, setNoChangesMessage] = useState<string | null>(null);

  const isPending = createMutation.isPending || updateMutation.isPending;

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    setError,
    clearErrors,
    formState: { errors },
  } = useForm<EnquiryFormValues>({
    resolver: zodResolver(schema),
    defaultValues: getDefaultEnquiryFormValues(
      mode === 'edit' ? enquiry : null,
      defaultCurrency,
      workspaceTimezone
    ),
  });

  const linkMode = watch('linkMode');
  const statusValue = watch('status');

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    reset(
      getDefaultEnquiryFormValues(
        mode === 'edit' ? enquiry : null,
        defaultCurrency,
        workspaceTimezone
      )
    );
    setSubmitError(null);
    setNoChangesMessage(null);
    createMutation.reset();
    updateMutation.reset();
    // Only reset form state when modal opens or target record/mode changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, mode, enquiry?.id, enquiry?.updatedAt, defaultCurrency, workspaceTimezone, reset]);

  const preservedArchivedCustomer =
    mode === 'edit' &&
    enquiry?.customer &&
    enquiry.customer.archivedAt !== null
      ? enquiry.customer
      : null;

  const activeCustomers = customersQuery.data ?? [];

  const handleLinkModeSwitch = (nextMode: EnquiryLinkMode) => {
    if (isPending || nextMode === linkMode) return;
    setValue('linkMode', nextMode, { shouldDirty: true });
    clearErrors(['customerId', 'prospectName']);
    if (noChangesMessage) setNoChangesMessage(null);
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
          toCreateEnquiryPayload(values, workspaceTimezone)
        );
        onSuccess(created);
        return;
      }

      if (!enquiry) {
        return;
      }

      const updatePayload = toUpdateEnquiryPayload(values, enquiry, workspaceTimezone);
      if (!updatePayload) {
        setNoChangesMessage('No changes were made. Edit at least one field before saving.');
        return;
      }

      const updated = await updateMutation.mutateAsync({
        id: enquiry.id,
        payload: updatePayload,
      });
      onSuccess(updated);
    } catch (error) {
      const mapped = mapApiError(error);
      const unmapped = applyServerValidationErrors<EnquiryFormValues>(
        error,
        setError,
        ENQUIRY_FORM_FIELDS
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

  const showLostReasonField =
    statusValue === 'LOST' || Boolean(mode === 'edit' && enquiry?.lostReason);

  return (
    <SlideOverModal
      isOpen={isOpen}
      onClose={onClose}
      closeDisabled={isPending}
      size="xl"
      title={mode === 'create' ? 'Add Enquiry' : 'Edit Enquiry'}
      subtitle={
        mode === 'create'
          ? 'Log a new enquiry for an active customer or a new prospect.'
          : `Update details for "${enquiry?.title ?? 'this enquiry'}".`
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

        {/* Customer or Prospect switcher */}
        <fieldset className="rounded-xl border border-slate-200 bg-[#F0FDFA]/50 p-4 dark:border-slate-700/80 dark:bg-[#0B1220]/60">
          <legend className="px-1 text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#CBD5E1]">
            Client Association
          </legend>

          <div className="mt-1 grid grid-cols-2 gap-2" role="group" aria-label="Enquiry contact type">
            <button
              type="button"
              disabled={isPending}
              aria-pressed={linkMode === 'customer'}
              onClick={() => handleLinkModeSwitch('customer')}
              className={`inline-flex h-10 items-center justify-center rounded-lg border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:focus-visible:ring-[#2DD4BF] sm:text-sm ${
                linkMode === 'customer'
                  ? 'border-[#0D9488] bg-[#0D9488] text-white dark:border-[#2DD4BF] dark:bg-[#2DD4BF] dark:text-[#0B1220]'
                  : 'border-slate-300 bg-[#FFFFFF] text-[#102A43] hover:bg-slate-50 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:bg-[#1E2E47]'
              }`}
            >
              Existing Customer
            </button>

            <button
              type="button"
              disabled={isPending}
              aria-pressed={linkMode === 'prospect'}
              onClick={() => handleLinkModeSwitch('prospect')}
              className={`inline-flex h-10 items-center justify-center rounded-lg border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:focus-visible:ring-[#2DD4BF] sm:text-sm ${
                linkMode === 'prospect'
                  ? 'border-[#0D9488] bg-[#0D9488] text-white dark:border-[#2DD4BF] dark:bg-[#2DD4BF] dark:text-[#0B1220]'
                  : 'border-slate-300 bg-[#FFFFFF] text-[#102A43] hover:bg-slate-50 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:bg-[#1E2E47]'
              }`}
            >
              New Prospect
            </button>
          </div>

          {linkMode === 'customer' ? (
            <div className="mt-4">
              <label
                htmlFor={`${idPrefix}-customer`}
                className="block text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]"
              >
                Active customer <span className="text-red-600 dark:text-red-400">*</span>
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
                  aria-required="true"
                  aria-invalid={Boolean(errors.customerId) || undefined}
                  aria-describedby={errors.customerId ? `${idPrefix}-customer-error` : undefined}
                  {...register('customerId')}
                  className={inputBaseClass(Boolean(errors.customerId))}
                >
                  <option value="">
                    {customersQuery.isPending
                      ? 'Loading active customers...'
                      : activeCustomers.length === 0 && !preservedArchivedCustomer
                        ? 'No active customers available — switch to New Prospect'
                        : 'Select an active customer...'}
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
                  The currently linked customer is archived. You can keep this existing link or
                  select an active customer.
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
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label
                  htmlFor={`${idPrefix}-prospect-name`}
                  className="block text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]"
                >
                  Prospect name <span className="text-red-600 dark:text-red-400">*</span>
                </label>
                <input
                  id={`${idPrefix}-prospect-name`}
                  type="text"
                  placeholder="Funke Akindele"
                  disabled={isPending}
                  aria-required="true"
                  aria-invalid={Boolean(errors.prospectName) || undefined}
                  aria-describedby={
                    errors.prospectName ? `${idPrefix}-prospect-name-error` : undefined
                  }
                  {...register('prospectName')}
                  className={inputBaseClass(Boolean(errors.prospectName))}
                />
                {errors.prospectName && (
                  <p
                    id={`${idPrefix}-prospect-name-error`}
                    className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-300"
                  >
                    {errors.prospectName.message}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor={`${idPrefix}-prospect-phone`}
                  className="block text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]"
                >
                  Prospect phone
                </label>
                <input
                  id={`${idPrefix}-prospect-phone`}
                  type="tel"
                  placeholder="+234 809 123 4567"
                  disabled={isPending}
                  aria-invalid={Boolean(errors.prospectPhone) || undefined}
                  {...register('prospectPhone')}
                  className={inputBaseClass(Boolean(errors.prospectPhone))}
                />
                {errors.prospectPhone && (
                  <p className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-300">
                    {errors.prospectPhone.message}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor={`${idPrefix}-prospect-email`}
                  className="block text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]"
                >
                  Prospect email
                </label>
                <input
                  id={`${idPrefix}-prospect-email`}
                  type="email"
                  placeholder="funke@example.ng"
                  disabled={isPending}
                  aria-invalid={Boolean(errors.prospectEmail) || undefined}
                  {...register('prospectEmail')}
                  className={inputBaseClass(Boolean(errors.prospectEmail))}
                />
                {errors.prospectEmail && (
                  <p className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-300">
                    {errors.prospectEmail.message}
                  </p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor={`${idPrefix}-prospect-company`}
                  className="block text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]"
                >
                  Prospect company
                </label>
                <input
                  id={`${idPrefix}-prospect-company`}
                  type="text"
                  placeholder="SceneOne Productions"
                  disabled={isPending}
                  aria-invalid={Boolean(errors.prospectCompany) || undefined}
                  {...register('prospectCompany')}
                  className={inputBaseClass(Boolean(errors.prospectCompany))}
                />
                {errors.prospectCompany && (
                  <p className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-300">
                    {errors.prospectCompany.message}
                  </p>
                )}
              </div>
            </div>
          )}
        </fieldset>

        <div>
          <label
            htmlFor={`${idPrefix}-title`}
            className="block text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]"
          >
            Enquiry title <span className="text-red-600 dark:text-red-400">*</span>
          </label>
          <input
            id={`${idPrefix}-title`}
            type="text"
            placeholder="Q1 Brand Identity & Web Redesign"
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
              htmlFor={`${idPrefix}-source`}
              className="block text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]"
            >
              Enquiry source <span className="text-red-600 dark:text-red-400">*</span>
            </label>
            <input
              id={`${idPrefix}-source`}
              type="text"
              list={sourceListId}
              placeholder="WhatsApp, Website, Referral..."
              disabled={isPending}
              aria-required="true"
              aria-invalid={Boolean(errors.source) || undefined}
              aria-describedby={errors.source ? `${idPrefix}-source-error` : undefined}
              {...register('source')}
              className={inputBaseClass(Boolean(errors.source))}
            />
            <datalist id={sourceListId}>
              {AGENCY_ENQUIRY_SOURCES.map((src) => (
                <option key={src} value={src} />
              ))}
            </datalist>
            {errors.source && (
              <p
                id={`${idPrefix}-source-error`}
                className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-300"
              >
                {errors.source.message}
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
              {ENQUIRY_STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            {errors.status && (
              <p className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-300">
                {errors.status.message}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label
              htmlFor={`${idPrefix}-currency`}
              className="block text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]"
            >
              Currency
            </label>
            <select
              id={`${idPrefix}-currency`}
              disabled={isPending}
              aria-invalid={Boolean(errors.currency) || undefined}
              {...register('currency')}
              className={inputBaseClass(Boolean(errors.currency))}
            >
              {SUPPORTED_CURRENCIES.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <label
                htmlFor={`${idPrefix}-estimated-value`}
                className="block text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]"
              >
                Estimated value
              </label>
              <span className="text-xs text-[#64748B] dark:text-[#CBD5E1]">Optional</span>
            </div>
            <input
              id={`${idPrefix}-estimated-value`}
              type="text"
              inputMode="decimal"
              placeholder="850000.00"
              disabled={isPending}
              aria-invalid={Boolean(errors.estimatedValue) || undefined}
              aria-describedby={
                errors.estimatedValue ? `${idPrefix}-estimated-value-error` : undefined
              }
              {...register('estimatedValue')}
              className={`${inputBaseClass(Boolean(errors.estimatedValue))} tabular-nums`}
            />
            {errors.estimatedValue && (
              <p
                id={`${idPrefix}-estimated-value-error`}
                className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-300"
              >
                {errors.estimatedValue.message}
              </p>
            )}
          </div>
        </div>

        <div>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <label
              htmlFor={`${idPrefix}-received-at`}
              className="block text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]"
            >
              Received date &amp; time ({workspaceTimezone})
            </label>
            <span className="text-xs text-[#64748B] dark:text-[#CBD5E1]">
              {mode === 'create' ? 'Defaults to now if blank' : 'Optional'}
            </span>
          </div>
          <input
            id={`${idPrefix}-received-at`}
            type="datetime-local"
            disabled={isPending}
            aria-invalid={Boolean(errors.receivedAt) || undefined}
            aria-describedby={errors.receivedAt ? `${idPrefix}-received-at-error` : undefined}
            {...register('receivedAt')}
            className={`${inputBaseClass(Boolean(errors.receivedAt))} tabular-nums`}
          />
          {errors.receivedAt && (
            <p
              id={`${idPrefix}-received-at-error`}
              className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-300"
            >
              {errors.receivedAt.message}
            </p>
          )}
        </div>

        {showLostReasonField && (
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <label
                htmlFor={`${idPrefix}-lost-reason`}
                className="block text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]"
              >
                Lost reason{' '}
                {statusValue === 'LOST' && (
                  <span className="text-red-600 dark:text-red-400">*</span>
                )}
              </label>
              <span className="text-xs text-[#64748B] dark:text-[#CBD5E1]">
                {statusValue === 'LOST' ? 'Required (at least 3 characters)' : 'Preserved history'}
              </span>
            </div>
            <textarea
              id={`${idPrefix}-lost-reason`}
              rows={2}
              placeholder="Explain why this enquiry was lost (e.g., Budget constraints or timeline mismatch)..."
              disabled={isPending}
              aria-required={statusValue === 'LOST' || undefined}
              aria-invalid={Boolean(errors.lostReason) || undefined}
              aria-describedby={errors.lostReason ? `${idPrefix}-lost-reason-error` : undefined}
              {...register('lostReason')}
              className={`mt-1.5 block w-full rounded-lg border bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#102A43] placeholder:text-[#64748B]/75 transition-colors focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:placeholder:text-[#CBD5E1]/60 ${
                errors.lostReason
                  ? 'border-red-500 focus:border-red-600 focus:ring-red-500/20 dark:border-red-400 dark:focus:border-red-400 dark:focus:ring-red-400/25'
                  : 'border-slate-300 focus:border-[#0D9488] focus:ring-[#0D9488]/20 dark:border-slate-600 dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25'
              }`}
            />
            {errors.lostReason && (
              <p
                id={`${idPrefix}-lost-reason-error`}
                className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-300"
              >
                {errors.lostReason.message}
              </p>
            )}
          </div>
        )}

        <div>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <label
              htmlFor={`${idPrefix}-description`}
              className="block text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]"
            >
              Description / brief
            </label>
            <span className="text-xs text-[#64748B] dark:text-[#CBD5E1]">Optional</span>
          </div>
          <textarea
            id={`${idPrefix}-description`}
            rows={3}
            placeholder="Scope summary, deliverables, or client requirements..."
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
                  ? 'Create Enquiry'
                  : 'Save Changes'}
            </span>
          </button>
        </div>
      </form>
    </SlideOverModal>
  );
}
