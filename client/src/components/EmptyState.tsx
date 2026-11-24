import { Inbox } from 'lucide-react';
import type { ReactNode } from 'react';

export interface EmptyStateProps {
  title: string;
  description: string;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  title,
  description,
  icon,
  action,
  className = '',
}: EmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-[#FFFFFF] px-5 py-10 text-center dark:border-slate-700/80 dark:bg-[#172337] sm:px-8 sm:py-12 ${className}`.trim()}
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#0D9488]/20 bg-[#F0FDFA] text-[#0D9488] dark:border-[#2DD4BF]/30 dark:bg-[#0D9488]/15 dark:text-[#2DD4BF]">
        {icon ?? <Inbox className="h-6 w-6" aria-hidden="true" />}
      </div>

      <h2 className="mt-4 text-base font-semibold text-[#102A43] dark:text-[#F8FAFC] sm:text-lg">
        {title}
      </h2>
      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-[#64748B] dark:text-[#CBD5E1]">
        {description}
      </p>

      {action && <div className="mt-5 flex flex-wrap justify-center gap-2.5">{action}</div>}
    </div>
  );
}
