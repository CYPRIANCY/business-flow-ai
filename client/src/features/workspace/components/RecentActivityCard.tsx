import { ArrowUpRight, History, Loader2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState, ErrorAlert } from '../../../components';
import type { ActivityEventDto } from '../../../types/domain';
import { ActivityEventRow } from '../../activity/components/ActivityEventRow';

export interface RecentActivityCardProps {
  items?: ActivityEventDto[];
  timezone?: string;
  isLoading: boolean;
  isFetching: boolean;
  isError: boolean;
  error?: unknown;
  onRetry: () => void;
}

export function RecentActivityCard({
  items = [],
  timezone = 'Africa/Lagos',
  isLoading,
  isFetching,
  isError,
  error,
  onRetry,
}: RecentActivityCardProps) {
  return (
    <section
      aria-labelledby="dashboard-recent-activity-heading"
      className="rounded-2xl border border-slate-200 bg-[#FFFFFF] p-4 dark:border-slate-700/80 dark:bg-[#172337] sm:p-6"
    >
      <div className="flex flex-col gap-2 border-b border-slate-200 pb-4 dark:border-slate-700/80 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2
            id="dashboard-recent-activity-heading"
            className="text-base font-semibold text-[#102A43] dark:text-[#F8FAFC] sm:text-lg"
          >
            Recent Activity
          </h2>
          <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#CBD5E1] sm:text-sm">
            Latest 8 workspace events · Times shown in {timezone}
          </p>
        </div>

        <Link
          to="/workspace/activity"
          className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 self-start rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold text-[#0D9488] transition-colors hover:border-[#0D9488] hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#2DD4BF] dark:hover:border-[#2DD4BF] dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF] sm:self-auto whitespace-nowrap"
        >
          <span>View all activity</span>
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        </Link>
      </div>

      <div className="mt-4">
        {isLoading ? (
          <div
            role="status"
            aria-live="polite"
            className="flex min-h-[160px] flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50/50 p-6 text-center dark:border-slate-700/80 dark:bg-[#0F1A2B]/60"
          >
            <Loader2
              className="h-6 w-6 animate-spin text-[#0D9488] dark:text-[#2DD4BF]"
              aria-hidden="true"
            />
            <p className="mt-2.5 text-sm font-medium text-[#64748B] dark:text-[#CBD5E1]">
              Loading recent activity...
            </p>
          </div>
        ) : isError ? (
          <ErrorAlert
            title="Unable to load recent activity"
            error={error}
            onRetry={onRetry}
          />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<History className="h-6 w-6" aria-hidden="true" />}
            title="No recent activity yet"
            description="Workspace events will appear here automatically as customers, enquiries, tasks, and follow-ups are updated."
          />
        ) : (
          <div className="space-y-3">
            {isFetching && (
              <div className="flex items-center gap-2 text-xs font-medium text-[#64748B] dark:text-[#CBD5E1]">
                <Loader2
                  className="h-3.5 w-3.5 animate-spin text-[#0D9488] dark:text-[#2DD4BF]"
                  aria-hidden="true"
                />
                <span>Refreshing recent activity...</span>
              </div>
            )}

            <ol aria-label="Recent workspace activity" className="space-y-2.5">
              {items.map((event) => (
                <li key={event.id}>
                  <ActivityEventRow event={event} timezone={timezone} compact />
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </section>
  );
}
