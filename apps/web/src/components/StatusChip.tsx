import React from 'react';
import type { ApplicationStatus } from '@orb/shared';
import { CheckCircle2, AlertTriangle, XCircle, Clock, FileText, ArrowUpCircle } from 'lucide-react';

export interface StatusChipProps {
  status: ApplicationStatus;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const STATUS_CONFIG: Record<
  ApplicationStatus,
  {
    label: string;
    bgClass: string;
    textClass: string;
    borderClass: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  cleared: {
    label: 'Cleared',
    bgClass: 'bg-emerald-50 dark:bg-emerald-950/40',
    textClass: 'text-emerald-700 dark:text-emerald-300',
    borderClass: 'border-emerald-200 dark:border-emerald-800',
    Icon: CheckCircle2,
  },
  needs_fix: {
    label: 'Needs Fix',
    bgClass: 'bg-amber-50 dark:bg-amber-950/40',
    textClass: 'text-amber-800 dark:text-amber-300',
    borderClass: 'border-amber-200 dark:border-amber-800',
    Icon: AlertTriangle,
  },
  rejected: {
    label: 'Rejected',
    bgClass: 'bg-red-50 dark:bg-red-950/40',
    textClass: 'text-red-700 dark:text-red-300',
    borderClass: 'border-red-200 dark:border-red-800',
    Icon: XCircle,
  },
  in_review: {
    label: 'In Review',
    bgClass: 'bg-blue-50 dark:bg-blue-950/40',
    textClass: 'text-blue-700 dark:text-blue-300',
    borderClass: 'border-blue-200 dark:border-blue-800',
    Icon: Clock,
  },
  submitted: {
    label: 'Submitted',
    bgClass: 'bg-indigo-50 dark:bg-indigo-950/40',
    textClass: 'text-indigo-700 dark:text-indigo-300',
    borderClass: 'border-indigo-200 dark:border-indigo-800',
    Icon: ArrowUpCircle,
  },
  draft: {
    label: 'Draft',
    bgClass: 'bg-slate-100 dark:bg-slate-800',
    textClass: 'text-slate-600 dark:text-slate-300',
    borderClass: 'border-slate-200 dark:border-slate-700',
    Icon: FileText,
  },
};

export const StatusChip: React.FC<StatusChipProps> = ({ status, size = 'md', className = '' }) => {
  const config = STATUS_CONFIG[status] || STATUS_CONFIG.draft;
  const { Icon, label, bgClass, textClass, borderClass } = config;

  const sizeClasses = {
    sm: 'text-xs px-2 py-0.5 gap-1',
    md: 'text-xs font-medium px-2.5 py-1 gap-1.5',
    lg: 'text-sm font-semibold px-3 py-1.5 gap-2',
  }[size];

  const iconSizes = {
    sm: 'w-3 h-3',
    md: 'w-3.5 h-3.5',
    lg: 'w-4 h-4',
  }[size];

  return (
    <span
      className={`inline-flex items-center rounded-full border ${bgClass} ${textClass} ${borderClass} ${sizeClasses} ${className}`}
    >
      <Icon className={`${iconSizes} shrink-0`} />
      <span>{label}</span>
    </span>
  );
};
