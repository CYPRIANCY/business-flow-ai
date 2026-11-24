import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { PaginationMeta } from '../types/domain';

export interface PaginationControlsProps {
  meta: PaginationMeta;
  onPageChange: (nextPage: number) => void;
  isLoading?: boolean;
  itemLabel?: string;
  className?: string;
}

export function PaginationControls({
  meta,
  onPageChange,
  isLoading = false,
  itemLabel = 'records',
  className = '',
}: PaginationControlsProps) {
  const { page, pageSize, total, totalPages, hasNextPage, hasPreviousPage } = meta;
  const safeTotalPages = Math.max(1, totalPages);
  const startItem = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const endItem = total === 0 ? 0 : Math.min(page * pageSize, total);

  return (
    <div
      className={`flex flex-col gap-3 rounded-xl border border-slate-200 bg-[#FFFFFF] px-4 py-3 text-sm dark:border-slate-700/80 dark:bg-[#172337] sm:flex-row sm:items-center sm:justify-between ${className}`.trim()}
    >
      <p className="text-xs text-[#64748B] dark:text-[#CBD5E1] tabular-nums sm:text-sm">
        {total === 0 ? (
          <>No {itemLabel} found</>
        ) : (
          <>
            Showing{' '}
            <span className="font-semibold text-[#102A43] dark:text-[#F8FAFC]">
              {startItem}–{endItem}
            </span>{' '}
            of{' '}
            <span className="font-semibold text-[#102A43] dark:text-[#F8FAFC]">{total}</span>{' '}
            {itemLabel}
          </>
        )}
      </p>

      <div className="flex items-center justify-between gap-3 sm:justify-end">
        <span className="text-xs font-medium text-[#64748B] dark:text-[#CBD5E1] tabular-nums whitespace-nowrap">
          Page {page} of {safeTotalPages}
        </span>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onPageChange(page - 1)}
            disabled={isLoading || !hasPreviousPage}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-xs font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap shrink-0 sm:text-sm"
          >
            <ChevronLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Previous</span>
          </button>

          <button
            type="button"
            onClick={() => onPageChange(page + 1)}
            disabled={isLoading || !hasNextPage}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 text-xs font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap shrink-0 sm:text-sm"
          >
            <span>Next</span>
            <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
