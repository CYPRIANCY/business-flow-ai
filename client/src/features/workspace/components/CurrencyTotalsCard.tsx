import { useMemo } from 'react';
import { CurrencySummaryStrip, ErrorAlert } from '../../../components';
import {
  SUPPORTED_CURRENCIES,
  type CurrencyCode,
  type CurrencySummary,
} from '../../../types/domain';

export interface CurrencyTotalsCardProps {
  currencyTotals?: CurrencySummary[];
  defaultCurrency?: CurrencyCode;
  isLoading: boolean;
  isError: boolean;
  error?: unknown;
  onRetry: () => void;
}

export function CurrencyTotalsCard({
  currencyTotals,
  defaultCurrency = 'NGN',
  isLoading,
  isError,
  error,
  onRetry,
}: CurrencyTotalsCardProps) {
  const orderedTotals = useMemo(() => {
    if (!currencyTotals) return [];
    const currencyOrder = new Map<CurrencyCode, number>(
      SUPPORTED_CURRENCIES.map((code, index) => [code, index])
    );

    return [...currencyTotals].sort((a, b) => {
      if (a.currency === defaultCurrency && b.currency !== defaultCurrency) return -1;
      if (b.currency === defaultCurrency && a.currency !== defaultCurrency) return 1;
      return (currencyOrder.get(a.currency) ?? 99) - (currencyOrder.get(b.currency) ?? 99);
    });
  }, [currencyTotals, defaultCurrency]);

  if (isLoading) {
    return (
      <section
        aria-label="Estimated enquiry value by currency"
        role="status"
        className="rounded-xl border border-slate-200 bg-[#FFFFFF] p-4 dark:border-slate-700/80 dark:bg-[#172337]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="h-4 w-52 animate-pulse rounded bg-slate-200 dark:bg-slate-700" />
          <div className="h-3.5 w-48 animate-pulse rounded bg-slate-200/80 dark:bg-slate-700/70" />
        </div>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="h-16 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800/70" />
          <div className="h-16 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800/70" />
        </div>
      </section>
    );
  }

  if (isError) {
    return (
      <ErrorAlert
        title="Unable to load enquiry currency totals"
        error={error}
        onRetry={onRetry}
      />
    );
  }

  return (
    <CurrencySummaryStrip
      totals={orderedTotals}
      title="Estimated enquiry value by currency"
      singularLabel="priced enquiry"
      pluralLabel="priced enquiries"
      emptyLabel="No active enquiries have an estimated value yet."
    />
  );
}
