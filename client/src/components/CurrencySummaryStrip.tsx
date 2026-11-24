import type { CurrencyCode, CurrencySummary } from '../types/domain';
import { formatMoney } from '../utils/formatters';

export interface CurrencySummaryStripProps {
  totals: CurrencySummary[];
  title?: string;
  singularLabel?: string;
  pluralLabel?: string;
  emptyLabel?: string;
  formatAmount?: (amount: string, currency: CurrencyCode) => string;
  className?: string;
}

export function CurrencySummaryStrip({
  totals,
  title = 'Pipeline value by currency',
  singularLabel = 'enquiry',
  pluralLabel = 'enquiries',
  emptyLabel = 'No valued records match the current filters.',
  formatAmount = (amount, currency) => formatMoney(amount, currency),
  className = '',
}: CurrencySummaryStripProps) {
  return (
    <section
      aria-label={title}
      className={`rounded-xl border border-slate-200 bg-[#FFFFFF] p-4 dark:border-slate-700/80 dark:bg-[#172337] ${className}`.trim()}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[#64748B] dark:text-[#CBD5E1]">
          {title}
        </h2>
        <span className="text-xs text-[#64748B] dark:text-[#CBD5E1]">
          Grouped per currency (never summed across currencies)
        </span>
      </div>

      {totals.length === 0 ? (
        <p className="mt-2.5 text-sm text-[#64748B] dark:text-[#CBD5E1]">{emptyLabel}</p>
      ) : (
        <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {totals.map((item) => (
            <div
              key={item.currency}
              className="rounded-lg border border-slate-200 bg-[#F0FDFA]/60 px-3.5 py-2.5 dark:border-slate-700/80 dark:bg-[#0B1220]/70"
            >
              <dt className="flex items-center justify-between gap-2 text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]">
                <span className="font-semibold text-[#102A43] dark:text-[#F8FAFC]">
                  {item.currency}
                </span>
                <span className="tabular-nums">
                  {item.count} {item.count === 1 ? singularLabel : pluralLabel}
                </span>
              </dt>
              <dd className="mt-1 text-base font-semibold text-[#102A43] dark:text-[#F8FAFC] tabular-nums">
                {formatAmount(item.totalAmount, item.currency)}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
