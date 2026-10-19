import React from 'react';
import type { CheckResult, CheckStatus } from '@orb/shared';
import { CheckCircle2, AlertTriangle, XCircle, Cpu, ShieldCheck, Cog } from 'lucide-react';

export interface FlagRowProps {
  check: CheckResult;
  className?: string;
}

const STATUS_ICONS: Record<CheckStatus, React.ComponentType<{ className?: string }>> = {
  pass: CheckCircle2,
  warning: AlertTriangle,
  fail: XCircle,
};

const STATUS_STYLES: Record<CheckStatus, { text: string; bg: string; border: string }> = {
  pass: {
    text: 'text-emerald-700 dark:text-emerald-400',
    bg: 'bg-emerald-50/70 dark:bg-emerald-950/30',
    border: 'border-emerald-200 dark:border-emerald-800/60',
  },
  warning: {
    text: 'text-amber-700 dark:text-amber-400',
    bg: 'bg-amber-50/70 dark:bg-amber-950/30',
    border: 'border-amber-200 dark:border-amber-800/60',
  },
  fail: {
    text: 'text-rose-700 dark:text-rose-400',
    bg: 'bg-rose-50/70 dark:bg-rose-950/30',
    border: 'border-rose-200 dark:border-rose-800/60',
  },
};

const SOURCE_BADGES: Record<
  CheckResult['source'],
  { label: string; Icon: React.ComponentType<{ className?: string }> }
> = {
  rule: { label: 'Deterministic Rule', Icon: Cog },
  provider: { label: 'KYC Registry', Icon: ShieldCheck },
  model: { label: 'Vision Model', Icon: Cpu },
};

export const FlagRow: React.FC<FlagRowProps> = ({ check, className = '' }) => {
  const StatusIcon = STATUS_ICONS[check.status] || AlertTriangle;
  const styles = STATUS_STYLES[check.status] || STATUS_STYLES.warning;
  const sourceInfo = SOURCE_BADGES[check.source] || SOURCE_BADGES.rule;
  const SourceIcon = sourceInfo.Icon;

  return (
    <div
      className={`flex items-start justify-between gap-3 p-3.5 rounded-lg border ${styles.bg} ${styles.border} ${className}`}
    >
      <div className="flex items-start gap-3 min-w-0">
        <StatusIcon className={`w-5 h-5 shrink-0 mt-0.5 ${styles.text}`} />
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {check.label}
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium tracking-wide uppercase rounded bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              <SourceIcon className="w-3 h-3" />
              {sourceInfo.label}
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed break-words">
            {check.reason}
          </p>
        </div>
      </div>
      <span
        className={`shrink-0 text-xs font-medium uppercase tracking-wider px-2 py-0.5 rounded ${styles.text}`}
      >
        {check.status}
      </span>
    </div>
  );
};
