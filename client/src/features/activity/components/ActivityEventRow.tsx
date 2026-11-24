import {
  ArrowUpRight,
  Building2,
  CalendarClock,
  CheckSquare,
  MessageSquareMore,
  User,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { StatusBadge } from '../../../components';
import type { ActivityEntityType, ActivityEventDto } from '../../../types/domain';
import { formatDateTimeInTimezone } from '../../../utils/formatters';
import {
  ACTIVITY_ENTITY_TYPE_LABELS,
  formatActivityActionLabel,
  getActivityActionTone,
  resolveActivityEntityRoute,
} from '../activity.schemas';

const ENTITY_ICON_MAP: Record<ActivityEntityType, typeof Building2> = {
  BUSINESS: Building2,
  CUSTOMER: Users,
  ENQUIRY: MessageSquareMore,
  TASK: CheckSquare,
  FOLLOW_UP: CalendarClock,
};

export interface ActivityEventRowProps {
  event: ActivityEventDto;
  timezone?: string;
  compact?: boolean;
}

export function ActivityEventRow({
  event,
  timezone = 'Africa/Lagos',
  compact = false,
}: ActivityEventRowProps) {
  const EntityIcon = ENTITY_ICON_MAP[event.entityType] ?? Building2;
  const entityLabel = ACTIVITY_ENTITY_TYPE_LABELS[event.entityType] ?? event.entityType;
  const actionLabel = formatActivityActionLabel(event.action);
  const actionTone = getActivityActionTone(event.action);
  const entityLink = resolveActivityEntityRoute(event.entityType, event.entityId);
  const formattedTimestamp = formatDateTimeInTimezone(event.createdAt, timezone);

  return (
    <article
      className={`rounded-xl border border-slate-200 bg-[#FFFFFF] transition-colors dark:border-slate-700/80 dark:bg-[#172337] ${
        compact ? 'p-3.5 sm:p-4' : 'p-4 sm:p-5'
      }`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#0D9488]/20 bg-[#F0FDFA] text-[#0D9488] dark:border-[#2DD4BF]/30 dark:bg-[#0D9488]/15 dark:text-[#2DD4BF]">
            <EntityIcon className="h-4 w-4" aria-hidden="true" />
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-semibold text-[#102A43] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#F8FAFC]">
                {entityLabel}
              </span>
              <StatusBadge status={actionTone} label={actionLabel} showIcon={false} />
            </div>

            <p className="mt-2 break-words text-sm font-medium leading-relaxed text-[#102A43] dark:text-[#F8FAFC]">
              {event.summary}
            </p>

            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#64748B] dark:text-[#CBD5E1]">
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <User className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {event.actor ? (
                  <span className="truncate">
                    <span className="font-medium text-[#102A43] dark:text-[#F8FAFC]">
                      {event.actor.name}
                    </span>{' '}
                    <span className="text-[#64748B] dark:text-[#CBD5E1]">
                      ({event.actor.email})
                    </span>
                  </span>
                ) : (
                  <span className="font-medium text-[#102A43] dark:text-[#F8FAFC]">System</span>
                )}
              </span>

              <time
                dateTime={event.createdAt}
                className="tabular-nums whitespace-nowrap text-[#64748B] dark:text-[#CBD5E1]"
              >
                {formattedTimestamp}
              </time>
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center sm:pl-3">
          {entityLink ? (
            <Link
              to={entityLink.to}
              className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-[#FFFFFF] px-3 py-1.5 text-xs font-semibold text-[#0D9488] transition-colors hover:border-[#0D9488] hover:bg-[#F0FDFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-slate-600 dark:bg-[#0F1A2B] dark:text-[#2DD4BF] dark:hover:border-[#2DD4BF] dark:hover:bg-[#1E2E47] dark:focus-visible:ring-[#2DD4BF] whitespace-nowrap"
            >
              <span>{entityLink.label}</span>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </Link>
          ) : event.entityType === 'BUSINESS' ? (
            <span className="inline-flex min-h-[32px] items-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-[#64748B] dark:border-slate-700 dark:bg-[#0F1A2B] dark:text-[#CBD5E1] whitespace-nowrap">
              Workspace event
            </span>
          ) : (
            <span className="inline-flex min-h-[32px] items-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-[#64748B] dark:border-slate-700 dark:bg-[#0F1A2B] dark:text-[#CBD5E1] whitespace-nowrap">
              Unavailable link
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
