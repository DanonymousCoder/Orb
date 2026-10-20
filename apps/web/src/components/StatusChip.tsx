import React from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  FileText,
  ArrowUpCircle,
} from 'lucide-react';

export type StatusVariant =
  | 'cleared'
  | 'clear'
  | 'uploaded'
  | 'needs_fix'
  | 'needs a fix'
  | 'rejected'
  | 'in_review'
  | 'submitted'
  | 'draft'
  | 'not_started'
  | 'high_risk';

export interface StatusChipProps {
  status: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  label?: string;
}

// Custom Dashed Circle icon for 'Not started' matching Figma
const DashedCircleIcon: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeDasharray="2.5 2.5"
    className={className}
  >
    <circle cx="8" cy="8" r="6" />
  </svg>
);

export const StatusChip: React.FC<StatusChipProps> = ({
  status,
  size = 'md',
  className = '',
  label: customLabel,
}) => {
  const normalized = status.toLowerCase().replace(/[\s-]/g, '_');

  let label = 'Draft';
  let bgClass = 'bg-slate-100';
  let textClass = 'text-slate-600';
  let borderClass = 'border-slate-200';
  let Icon: React.ComponentType<{ className?: string }> = FileText;

  switch (normalized) {
    case 'clear':
    case 'cleared':
      label = 'Clear';
      bgClass = 'bg-[#ECFDF5]';
      textClass = 'text-[#065F46] font-medium';
      borderClass = 'border-[#A7F3D0]';
      Icon = CheckCircle2;
      break;

    case 'uploaded':
      label = 'Uploaded';
      bgClass = 'bg-[#ECFDF5]';
      textClass = 'text-[#065F46] font-medium';
      borderClass = 'border-[#A7F3D0]';
      Icon = CheckCircle2;
      break;

    case 'needs_fix':
      label = 'Needs a fix';
      bgClass = 'bg-[#FEF3C7]';
      textClass = 'text-[#92400E] font-medium';
      borderClass = 'border-[#FDE68A]';
      Icon = AlertTriangle;
      break;

    case 'rejected':
      label = 'Rejected';
      bgClass = 'bg-[#FEF2F2]';
      textClass = 'text-[#991B1B] font-medium';
      borderClass = 'border-[#FECACA]';
      Icon = XCircle;
      break;

    case 'high_risk':
      label = 'High risk';
      bgClass = 'bg-[#FEF2F2]';
      textClass = 'text-[#991B1B] font-medium';
      borderClass = 'border-[#FECACA]';
      Icon = XCircle;
      break;

    case 'in_review':
      label = 'In review';
      bgClass = 'bg-[#EFF6FF]';
      textClass = 'text-[#1E40AF] font-medium';
      borderClass = 'border-[#BFDBFE]';
      Icon = Clock;
      break;

    case 'not_started':
      label = 'Not started';
      bgClass = 'bg-[#F8FAFC]';
      textClass = 'text-[#64748B] font-normal';
      borderClass = 'border-[#E2E8F0]';
      Icon = DashedCircleIcon;
      break;

    case 'submitted':
      label = 'Submitted';
      bgClass = 'bg-indigo-50';
      textClass = 'text-indigo-700 font-medium';
      borderClass = 'border-indigo-200';
      Icon = ArrowUpCircle;
      break;

    default:
      label = status;
      break;
  }

  const finalLabel = customLabel || label;

  const sizeClasses = {
    sm: 'text-[11px] px-2 py-0.5 gap-1',
    md: 'text-xs px-2.5 py-0.5 gap-1.5',
    lg: 'text-sm px-3 py-1 gap-2',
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
      <span>{finalLabel}</span>
    </span>
  );
};
