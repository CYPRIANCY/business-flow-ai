import { AlertCircle, RefreshCw, X } from 'lucide-react';
import { mapApiError } from '../utils/errorMapping';

export interface ErrorAlertProps {
  error?: unknown;
  title?: string;
  message?: string;
  onRetry?: () => void;
  retryLabel?: string;
  onDismiss?: () => void;
  className?: string;
}

export function ErrorAlert({
  error,
  title,
  message,
  onRetry,
  retryLabel = 'Try again',
  onDismiss,
  className = '',
}: ErrorAlertProps) {
  const mapped = error !== undefined ? mapApiError(error) : null;
  const displayMessage =
    message ?? mapped?.message ?? 'An unexpected error occurred. Please try again.';

  return (
    <div
      role="alert"
      className={`flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm text-red-900 dark:border-red-400/40 dark:bg-red-950/50 dark:text-red-100 ${className}`.trim()}
    >
      <div className="flex min-w-0 items-start gap-3">
        <AlertCircle
          className="mt-0.5 h-5 w-5 shrink-0 text-red-600 dark:text-red-400"
          aria-hidden="true"
        />
        <div className="min-w-0">
          {title && <p className="font-semibold text-red-900 dark:text-red-100">{title}</p>}
          <p className={title ? 'mt-0.5 text-red-800 dark:text-red-200' : 'text-red-800 dark:text-red-200'}>
            {displayMessage}
          </p>
        </div>
      </div>

      {(onRetry || onDismiss) && (
        <div className="flex shrink-0 items-center gap-2">
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 text-xs font-semibold text-red-800 transition-colors hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 dark:border-red-400/50 dark:bg-red-950 dark:text-red-100 dark:hover:bg-red-900/80 dark:focus-visible:ring-red-400 whitespace-nowrap"
            >
              <RefreshCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{retryLabel}</span>
            </button>
          )}
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss error"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-red-700 transition-colors hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 dark:text-red-200 dark:hover:bg-red-900/60 dark:focus-visible:ring-red-400"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
