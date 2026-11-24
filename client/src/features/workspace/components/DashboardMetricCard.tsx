import { AlertCircle, ArrowUpRight, RefreshCw, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { mapApiError } from '../../../utils/errorMapping';

export interface DashboardMetricCardProps {
  title: string;
  value?: number;
  subtitle: string;
  to: string;
  linkLabel: string;
  icon: LucideIcon;
  isLoading: boolean;
  isError: boolean;
  error?: unknown;
  onRetry: () => void;
  tone?: 'default' | 'alert';
  headingLevel?: 'h2' | 'h3';
}

export function DashboardMetricCard({
  title,
  value,
  subtitle,
  to,
  linkLabel,
  icon: Icon,
  isLoading,
  isError,
  error,
  onRetry,
  tone = 'default',
  headingLevel = 'h2',
}: DashboardMetricCardProps) {
  const showAlertAccent = !isLoading && !isError && tone === 'alert' && (value ?? 0) > 0;
  const errorMessage = isError ? mapApiError(error).message : null;
  const HeadingTag = headingLevel;

  return (
    <article
      className={`flex min-w-0 flex-col justify-between rounded-xl border p-4 transition-colors ${
        showAlertAccent
          ? 'border-amber-300 bg-amber-50/40 dark:border-amber-500/45 dark:bg-amber-950/20'
          : 'border-slate-200 bg-[#FFFFFF] dark:border-slate-700/80 dark:bg-[#172337]'
      }`}
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <HeadingTag className="text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#CBD5E1]">
            {title}
          </HeadingTag>
          <span
            className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
              showAlertAccent
                ? 'border-amber-200 bg-amber-100 text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/60 dark:text-amber-200'
                : 'border-[#0D9488]/20 bg-[#F0FDFA] text-[#0D9488] dark:border-[#2DD4BF]/30 dark:bg-[#0D9488]/15 dark:text-[#2DD4BF]'
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
        </div>

        {isLoading ? (
          <div role="status" aria-label={`Loading ${title}`} className="mt-3 space-y-2">
            <div className="h-8 w-16 animate-pulse rounded-md bg-slate-200 dark:bg-slate-700" />
            <div className="h-3.5 w-28 animate-pulse rounded bg-slate-200/80 dark:bg-slate-700/70" />
          </div>
        ) : isError ? (
          <div role="alert" className="mt-3 space-y-2.5">
            <div className="flex items-start gap-2 text-xs text-red-700 dark:text-red-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="break-words">{errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={onRetry}
              aria-label={`Retry loading ${title}`}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-red-300 bg-white px-2.5 text-xs font-semibold text-red-800 transition-colors hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 dark:border-red-400/50 dark:bg-red-950 dark:text-red-100 dark:hover:bg-red-900/70 dark:focus-visible:ring-red-400"
            >
              <RefreshCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        ) : (
          <div className="mt-2.5">
            <p
              className="text-2xl font-semibold tracking-tight text-[#102A43] dark:text-[#F8FAFC] tabular-nums sm:text-3xl"
              data-testid={`metric-value-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
            >
              {value ?? '—'}
            </p>
            <p className="mt-1 text-xs text-[#64748B] dark:text-[#CBD5E1]">{subtitle}</p>
          </div>
        )}
      </div>

      <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-700/60">
        <Link
          to={to}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#0D9488] transition-colors hover:text-[#0F766E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:text-[#2DD4BF] dark:hover:text-[#5EEAD4] dark:focus-visible:ring-[#2DD4BF]"
        >
          <span>{linkLabel}</span>
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}
