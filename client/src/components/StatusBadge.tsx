import {
  AlertTriangle,
  Archive,
  Ban,
  CheckCircle2,
  CircleDot,
  Clock,
  FileText,
  Flame,
  PauseCircle,
  PhoneCall,
  Sparkles,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import type { EnquiryStatus, FollowUpStatus, TaskPriority, TaskStatus } from '../types/domain';

export type StatusBadgeValue =
  | EnquiryStatus
  | TaskStatus
  | TaskPriority
  | FollowUpStatus
  | 'ARCHIVED'
  | 'ACTIVE'
  | 'OVERDUE'
  | 'INFO'
  | 'SUCCESS'
  | 'WARNING'
  | 'ERROR';

interface BadgeStyleConfig {
  label: string;
  classes: string;
  icon: LucideIcon;
}

const STATUS_BADGE_MAP: Record<StatusBadgeValue, BadgeStyleConfig> = {
  // Enquiry statuses
  NEW: {
    label: 'New',
    classes:
      'border-[#0D9488]/30 bg-[#F0FDFA] text-[#0D9488] dark:border-[#2DD4BF]/35 dark:bg-[#0D9488]/20 dark:text-[#2DD4BF]',
    icon: Sparkles,
  },
  CONTACTED: {
    label: 'Contacted',
    classes:
      'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-500/40 dark:bg-sky-950/60 dark:text-sky-200',
    icon: PhoneCall,
  },
  QUOTATION_SENT: {
    label: 'Quotation Sent',
    classes:
      'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/60 dark:text-amber-200',
    icon: FileText,
  },
  WON: {
    label: 'Won',
    classes:
      'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-950/60 dark:text-emerald-200',
    icon: CheckCircle2,
  },
  LOST: {
    label: 'Lost',
    classes:
      'border-red-200 bg-red-50 text-red-800 dark:border-red-400/40 dark:bg-red-950/50 dark:text-red-200',
    icon: XCircle,
  },
  ON_HOLD: {
    label: 'On Hold',
    classes:
      'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-600 dark:bg-slate-800/80 dark:text-slate-200',
    icon: PauseCircle,
  },

  // Task statuses
  OPEN: {
    label: 'Open',
    classes:
      'border-[#0D9488]/30 bg-[#F0FDFA] text-[#0D9488] dark:border-[#2DD4BF]/35 dark:bg-[#0D9488]/20 dark:text-[#2DD4BF]',
    icon: CircleDot,
  },
  IN_PROGRESS: {
    label: 'In Progress',
    classes:
      'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-500/40 dark:bg-sky-950/60 dark:text-sky-200',
    icon: Clock,
  },
  COMPLETED: {
    label: 'Completed',
    classes:
      'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-950/60 dark:text-emerald-200',
    icon: CheckCircle2,
  },
  CANCELLED: {
    label: 'Cancelled',
    classes:
      'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-600 dark:bg-slate-800/80 dark:text-slate-300',
    icon: Ban,
  },

  // Task priorities
  LOW: {
    label: 'Low',
    classes:
      'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-600 dark:bg-slate-800/80 dark:text-slate-200',
    icon: CircleDot,
  },
  MEDIUM: {
    label: 'Medium',
    classes:
      'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-500/40 dark:bg-sky-950/60 dark:text-sky-200',
    icon: Clock,
  },
  HIGH: {
    label: 'High',
    classes:
      'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/60 dark:text-amber-200',
    icon: AlertTriangle,
  },
  URGENT: {
    label: 'Urgent',
    classes:
      'border-red-200 bg-red-50 text-red-800 dark:border-red-400/40 dark:bg-red-950/50 dark:text-red-200',
    icon: Flame,
  },

  // Follow-up status
  PENDING: {
    label: 'Pending',
    classes:
      'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/60 dark:text-amber-200',
    icon: Clock,
  },

  // Semantic workspace states
  ARCHIVED: {
    label: 'Archived',
    classes:
      'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-600 dark:bg-slate-800/80 dark:text-slate-300',
    icon: Archive,
  },
  ACTIVE: {
    label: 'Active',
    classes:
      'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-950/60 dark:text-emerald-200',
    icon: CheckCircle2,
  },
  OVERDUE: {
    label: 'Overdue',
    classes:
      'border-red-200 bg-red-50 text-red-800 dark:border-red-400/40 dark:bg-red-950/50 dark:text-red-200',
    icon: AlertTriangle,
  },
  INFO: {
    label: 'Info',
    classes:
      'border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-500/40 dark:bg-sky-950/60 dark:text-sky-200',
    icon: CircleDot,
  },
  SUCCESS: {
    label: 'Success',
    classes:
      'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-950/60 dark:text-emerald-200',
    icon: CheckCircle2,
  },
  WARNING: {
    label: 'Warning',
    classes:
      'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/60 dark:text-amber-200',
    icon: AlertTriangle,
  },
  ERROR: {
    label: 'Error',
    classes:
      'border-red-200 bg-red-50 text-red-800 dark:border-red-400/40 dark:bg-red-950/50 dark:text-red-200',
    icon: XCircle,
  },
};

export interface StatusBadgeProps {
  status: StatusBadgeValue | string;
  label?: string;
  showIcon?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

export function StatusBadge({
  status,
  label,
  showIcon = true,
  size = 'sm',
  className = '',
}: StatusBadgeProps) {
  const known = STATUS_BADGE_MAP[status as StatusBadgeValue];
  const displayLabel =
    label ??
    known?.label ??
    status
      .toLowerCase()
      .split('_')
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ');

  const classes =
    known?.classes ??
    'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-600 dark:bg-slate-800/80 dark:text-slate-200';
  const IconComponent = known?.icon ?? CircleDot;
  const sizeClasses = size === 'md' ? 'px-2.5 py-1 text-xs' : 'px-2 py-0.5 text-xs';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border font-semibold whitespace-nowrap ${sizeClasses} ${classes} ${className}`.trim()}
    >
      {showIcon && <IconComponent className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
      <span>{displayLabel}</span>
    </span>
  );
}
