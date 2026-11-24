import { RotateCcw, Search, X } from 'lucide-react';
import { useId, type ReactNode } from 'react';

export interface FilterToolbarProps {
  searchValue: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder?: string;
  searchLabel?: string;
  filters?: ReactNode;
  sortControl?: ReactNode;
  onReset?: () => void;
  hasActiveFilters?: boolean;
  resetLabel?: string;
  className?: string;
}

export function FilterToolbar({
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Search...',
  searchLabel = 'Search records',
  filters,
  sortControl,
  onReset,
  hasActiveFilters = false,
  resetLabel = 'Clear filters',
  className = '',
}: FilterToolbarProps) {
  const searchInputId = useId();

  return (
    <section
      aria-label="Filters and search"
      className={`rounded-xl border border-slate-200 bg-[#FFFFFF] p-3.5 dark:border-slate-700/80 dark:bg-[#172337] sm:p-4 ${className}`.trim()}
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative min-w-0 flex-1 lg:max-w-sm">
          <label htmlFor={searchInputId} className="sr-only">
            {searchLabel}
          </label>
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B] dark:text-[#CBD5E1]"
            aria-hidden="true"
          />
          <input
            id={searchInputId}
            type="search"
            value={searchValue}
            onChange={(event) => onSearchChange(event.target.value)}
            placeholder={searchPlaceholder}
            className="h-11 w-full rounded-lg border border-slate-300 bg-[#FFFFFF] pl-10 pr-10 text-sm text-[#102A43] placeholder:text-[#64748B] transition-colors focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/25 dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:placeholder:text-slate-400 dark:focus:border-[#2DD4BF] dark:focus:ring-[#2DD4BF]/25"
          />
          {searchValue.length > 0 && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-[#64748B] transition-colors hover:bg-slate-100 hover:text-[#102A43] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:text-[#CBD5E1] dark:hover:bg-[#1E2E47] dark:hover:text-[#F8FAFC] dark:focus-visible:ring-[#2DD4BF]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {(filters || sortControl || (onReset && hasActiveFilters)) && (
          <div className="flex flex-wrap items-center gap-2.5">
            {filters}
            {sortControl}
            {onReset && hasActiveFilters && (
              <button
                type="button"
                onClick={onReset}
                className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-[#FFFFFF] px-3.5 text-xs font-semibold text-[#102A43] transition-colors hover:border-[#0D9488]/60 hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC] dark:hover:border-[#2DD4BF]/60 dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap shrink-0 sm:text-sm"
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{resetLabel}</span>
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
