import { AlertCircle, Ban, CheckCircle2, Loader2 } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import type { FollowUpDto, UpdateFollowUpPayload } from '../../../types/domain';
import { mapApiError } from '../../../utils/errorMapping';
import { formatDateTimeInTimezone } from '../../../utils/formatters';
import { useAuth } from '../../auth/AuthContext';
import { useUpdateFollowUp } from '../followUps.hooks';
import { getFollowUpPrimaryLabel } from '../followUps.schemas';

export type FollowUpActionMode = 'complete' | 'cancel';

export interface FollowUpActionDialogProps {
  followUp: FollowUpDto | null;
  action: FollowUpActionMode | null;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (followUp: FollowUpDto, action: FollowUpActionMode) => void;
}

export function FollowUpActionDialog({
  followUp,
  action,
  isOpen,
  onClose,
  onSuccess,
}: FollowUpActionDialogProps) {
  const titleId = useId();
  const descriptionId = useId();
  const outcomeId = useId();
  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  const { session } = useAuth();
  const workspaceTimezone = session?.workspace.timezone ?? 'Africa/Lagos';

  const updateMutation = useUpdateFollowUp();
  const [outcomeInput, setOutcomeInput] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    setOutcomeInput(followUp?.outcome ?? '');
    setErrorMessage(null);
    updateMutation.reset();

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    cancelButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !updateMutation.isPending) {
        event.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      previousFocusRef.current?.focus();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, followUp?.id, action, onClose]);

  if (!isOpen || !followUp || !action) {
    return null;
  }

  const isComplete = action === 'complete';
  const primaryLabel = getFollowUpPrimaryLabel(followUp);
  const formattedDueAt = formatDateTimeInTimezone(followUp.dueAt, workspaceTimezone);

  const handleConfirm = async () => {
    if (updateMutation.isPending) {
      return;
    }

    const trimmedOutcome = outcomeInput.trim();
    if (trimmedOutcome.length > 5000) {
      setErrorMessage('Outcome must be 5000 characters or fewer.');
      return;
    }

    setErrorMessage(null);
    const normalizedOutcome = trimmedOutcome.length > 0 ? trimmedOutcome : null;
    const payload: UpdateFollowUpPayload = {
      status: isComplete ? 'COMPLETED' : 'CANCELLED',
    };

    if (normalizedOutcome !== (followUp.outcome ?? null)) {
      payload.outcome = normalizedOutcome;
    }

    try {
      const updated = await updateMutation.mutateAsync({
        id: followUp.id,
        payload,
      });
      onSuccess(updated, action);
    } catch (error) {
      setErrorMessage(mapApiError(error).message);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        data-testid="followup-action-dialog-backdrop"
        onClick={() => {
          if (!updateMutation.isPending) {
            onClose();
          }
        }}
        className="fixed inset-0 bg-[#102A43]/55 backdrop-blur-[1px] dark:bg-black/70"
      />

      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className="relative z-10 w-full max-w-md rounded-2xl border border-slate-200 bg-[#FFFFFF] p-5 text-[#102A43] shadow-2xl dark:border-slate-700/80 dark:bg-[#172337] dark:text-[#F8FAFC] sm:p-6"
      >
        <div className="flex items-start gap-3">
          <span
            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
              isComplete
                ? 'bg-[#F0FDFA] text-[#0D9488] dark:bg-[#0D9488]/20 dark:text-[#2DD4BF]'
                : 'bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300'
            }`}
          >
            {isComplete ? (
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Ban className="h-5 w-5" aria-hidden="true" />
            )}
          </span>

          <div className="min-w-0 flex-1">
            <h2
              id={titleId}
              className="text-base font-semibold text-[#102A43] dark:text-[#F8FAFC] sm:text-lg"
            >
              {isComplete ? 'Complete follow-up?' : 'Cancel follow-up?'}
            </h2>
            <p className="mt-1 text-xs font-medium text-[#64748B] dark:text-[#CBD5E1] tabular-nums">
              {primaryLabel} · Due {formattedDueAt}
            </p>
            <p
              id={descriptionId}
              className="mt-2 text-sm leading-relaxed text-[#64748B] dark:text-[#CBD5E1]"
            >
              {isComplete
                ? 'Marking this follow-up as completed records its completion timestamp automatically and updates any linked enquiry next follow-up schedule.'
                : 'Cancelling marks this follow-up as cancelled without deleting its record or activity history, and updates any linked enquiry next follow-up schedule.'}
            </p>
          </div>
        </div>

        <div className="mt-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <label
              htmlFor={outcomeId}
              className="block text-sm font-medium text-[#102A43] dark:text-[#F8FAFC]"
            >
              {isComplete ? 'Outcome summary' : 'Cancellation reason / outcome'}
            </label>
            <span className="text-xs text-[#64748B] dark:text-[#CBD5E1]">Optional</span>
          </div>
          <textarea
            id={outcomeId}
            rows={3}
            value={outcomeInput}
            onChange={(event) => {
              setOutcomeInput(event.target.value);
              if (errorMessage) setErrorMessage(null);
            }}
            disabled={updateMutation.isPending}
            placeholder={
              isComplete
                ? 'Summarize what was discussed or agreed...'
                : 'Explain why this follow-up was cancelled...'
            }
            className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#102A43] placeholder:text-[#64748B]/75 transition-colors focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:placeholder:text-[#CBD5E1]/60 dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25"
          />
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 dark:border-red-400/40 dark:bg-red-950/50 dark:text-red-200 sm:text-sm"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400"
              aria-hidden="true"
            />
            <span>{errorMessage}</span>
          </div>
        )}

        <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <button
            ref={cancelButtonRef}
            type="button"
            onClick={onClose}
            disabled={updateMutation.isPending}
            className="inline-flex h-11 items-center justify-center rounded-lg border border-slate-300 bg-[#FFFFFF] px-4 text-sm font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap"
          >
            Keep Pending
          </button>

          <button
            type="button"
            onClick={() => void handleConfirm()}
            disabled={updateMutation.isPending}
            className={`inline-flex h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap ${
              isComplete
                ? 'bg-[#0D9488] text-white hover:bg-[#0F766E] focus-visible:ring-[#0D9488] dark:bg-[#2DD4BF] dark:text-[#0B1220] dark:hover:bg-[#5EEAD4] dark:focus-visible:ring-[#2DD4BF]'
                : 'bg-amber-600 text-white hover:bg-amber-700 focus-visible:ring-amber-600 dark:bg-amber-500 dark:text-[#0B1220] dark:hover:bg-amber-400 dark:focus-visible:ring-amber-400'
            }`}
          >
            {updateMutation.isPending && (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            )}
            <span>
              {updateMutation.isPending
                ? isComplete
                  ? 'Completing...'
                  : 'Cancelling...'
                : isComplete
                  ? 'Complete Follow-up'
                  : 'Cancel Follow-up'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
