import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { ErrorAlert, SlideOverModal } from '../../../components';
import type { CustomerDto } from '../../../types/domain';
import { applyServerValidationErrors, mapApiError } from '../../../utils/errorMapping';
import { useCreateCustomer, useUpdateCustomer } from '../customers.hooks';
import {
  customerFormSchema,
  getDefaultCustomerFormValues,
  toCreateCustomerPayload,
  toUpdateCustomerPayload,
  type CustomerFormValues,
} from '../customers.schemas';

export interface CustomerFormModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  customer?: CustomerDto | null;
  onClose: () => void;
  onSuccess: (customer: CustomerDto) => void;
}

const CUSTOMER_FORM_FIELDS: readonly (keyof CustomerFormValues)[] = [
  'name',
  'phone',
  'email',
  'companyName',
  'notes',
];

export function CustomerFormModal({
  isOpen,
  mode,
  customer,
  onClose,
  onSuccess,
}: CustomerFormModalProps) {
  const idPrefix = useId();
  const createMutation = useCreateCustomer();
  const updateMutation = useUpdateCustomer();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [noChangesMessage, setNoChangesMessage] = useState<string | null>(null);

  const isPending = createMutation.isPending || updateMutation.isPending;

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<CustomerFormValues>({
    resolver: zodResolver(customerFormSchema),
    defaultValues: getDefaultCustomerFormValues(mode === 'edit' ? customer : null),
  });

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    reset(getDefaultCustomerFormValues(mode === 'edit' ? customer : null));
    setSubmitError(null);
    setNoChangesMessage(null);
    createMutation.reset();
    updateMutation.reset();
    // Only reset form state when modal opens or target record/mode changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, mode, customer?.id, customer?.updatedAt, reset]);

  const onSubmit = handleSubmit(async (values) => {
    if (isPending) {
      return;
    }

    setSubmitError(null);
    setNoChangesMessage(null);

    try {
      if (mode === 'create') {
        const created = await createMutation.mutateAsync(toCreateCustomerPayload(values));
        onSuccess(created);
        return;
      }

      if (!customer) {
        return;
      }

      const updatePayload = toUpdateCustomerPayload(values, customer);
      if (!updatePayload) {
        setNoChangesMessage('No changes were made. Edit at least one field before saving.');
        return;
      }

      const updated = await updateMutation.mutateAsync({
        id: customer.id,
        payload: updatePayload,
      });
      onSuccess(updated);
    } catch (error) {
      const mapped = mapApiError(error);
      const unmapped = applyServerValidationErrors<CustomerFormValues>(
        error,
        setError,
        CUSTOMER_FORM_FIELDS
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

  return (
    <SlideOverModal
      isOpen={isOpen}
      onClose={onClose}
      closeDisabled={isPending}
      title={mode === 'create' ? 'Add Customer' : 'Edit Customer'}
      subtitle={
        mode === 'create'
          ? 'Create a new client profile in your agency workspace.'
          : `Update profile details for ${customer?.name ?? 'this customer'}.`
      }
    >
      <form
        onSubmit={onSubmit}
        noValidate
        onChange={() => {
          if (noChangesMessage) setNoChangesMessage(null);
        }}
        className="space-y-4"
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
            htmlFor={`${idPrefix}-name`}
            className="block text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]"
          >
            Full name <span className="text-red-600 dark:text-red-400">*</span>
          </label>
          <input
            id={`${idPrefix}-name`}
            type="text"
            autoComplete="name"
            placeholder="Adaeze Okafor"
            disabled={isPending}
            aria-required="true"
            aria-invalid={Boolean(errors.name) || undefined}
            aria-describedby={errors.name ? `${idPrefix}-name-error` : undefined}
            {...register('name')}
            className={inputBaseClass(Boolean(errors.name))}
          />
          {errors.name && (
            <p
              id={`${idPrefix}-name-error`}
              className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-300"
            >
              {errors.name.message}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor={`${idPrefix}-phone`}
            className="block text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]"
          >
            Phone number <span className="text-red-600 dark:text-red-400">*</span>
          </label>
          <input
            id={`${idPrefix}-phone`}
            type="tel"
            autoComplete="tel"
            placeholder="+234 803 123 4567"
            disabled={isPending}
            aria-required="true"
            aria-invalid={Boolean(errors.phone) || undefined}
            aria-describedby={errors.phone ? `${idPrefix}-phone-error` : undefined}
            {...register('phone')}
            className={inputBaseClass(Boolean(errors.phone))}
          />
          {errors.phone && (
            <p
              id={`${idPrefix}-phone-error`}
              className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-300"
            >
              {errors.phone.message}
            </p>
          )}
        </div>

        <div>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <label
              htmlFor={`${idPrefix}-email`}
              className="block text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]"
            >
              Email address
            </label>
            <span className="text-xs text-[#64748B] dark:text-[#CBD5E1]">Optional</span>
          </div>
          <input
            id={`${idPrefix}-email`}
            type="email"
            autoComplete="email"
            placeholder="adaeze@clientcompany.ng"
            disabled={isPending}
            aria-invalid={Boolean(errors.email) || undefined}
            aria-describedby={errors.email ? `${idPrefix}-email-error` : undefined}
            {...register('email')}
            className={inputBaseClass(Boolean(errors.email))}
          />
          {errors.email && (
            <p
              id={`${idPrefix}-email-error`}
              className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-300"
            >
              {errors.email.message}
            </p>
          )}
        </div>

        <div>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <label
              htmlFor={`${idPrefix}-company`}
              className="block text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]"
            >
              Company name
            </label>
            <span className="text-xs text-[#64748B] dark:text-[#CBD5E1]">Optional</span>
          </div>
          <input
            id={`${idPrefix}-company`}
            type="text"
            autoComplete="organization"
            placeholder="Lagos Digital Ventures"
            disabled={isPending}
            aria-invalid={Boolean(errors.companyName) || undefined}
            aria-describedby={errors.companyName ? `${idPrefix}-company-error` : undefined}
            {...register('companyName')}
            className={inputBaseClass(Boolean(errors.companyName))}
          />
          {errors.companyName && (
            <p
              id={`${idPrefix}-company-error`}
              className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-300"
            >
              {errors.companyName.message}
            </p>
          )}
        </div>

        <div>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <label
              htmlFor={`${idPrefix}-notes`}
              className="block text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]"
            >
              Notes
            </label>
            <span className="text-xs text-[#64748B] dark:text-[#CBD5E1]">Optional</span>
          </div>
          <textarea
            id={`${idPrefix}-notes`}
            rows={4}
            placeholder="Key preferences, decision makers, or onboarding context..."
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
                  ? 'Create Customer'
                  : 'Save Changes'}
            </span>
          </button>
        </div>
      </form>
    </SlideOverModal>
  );
}
