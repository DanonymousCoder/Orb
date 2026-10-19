import React from 'react';
import { StatusChip } from '@/components/StatusChip';
import { FlagRow } from '@/components/FlagRow';
import { Button } from '@/components/Button';
import { ShieldAlert, Check, X, RefreshCw } from 'lucide-react';
import type { ApplicationStatus, CheckResult } from '@orb/shared';

interface QueueApplicant {
  id: string;
  name: string;
  business: string;
  plate: string;
  status: ApplicationStatus;
  risk: 'low' | 'medium' | 'high';
  flags: CheckResult[];
}

const SAMPLE_QUEUE: QueueApplicant[] = [
  {
    id: 'app-002',
    name: 'Musa Bello',
    business: 'bux',
    plate: 'KAN-912BB',
    status: 'needs_fix',
    risk: 'medium',
    flags: [
      {
        id: 'chk-1',
        label: 'Document Expiry Check',
        status: 'warning',
        reason: 'Document expires soon on 2026-10-25 (in 6 days, within the 14-day threshold)',
        source: 'rule',
      },
    ],
  },
  {
    id: 'app-003',
    name: 'Babajide Adeleke',
    business: 'wheelers',
    plate: 'APP-501FK',
    status: 'in_review',
    risk: 'medium',
    flags: [
      {
        id: 'chk-2',
        label: 'Name Consistency Check',
        status: 'fail',
        reason: 'Significant name discrepancy detected: "Babajide Adeleke" vs "Olufemi Adeleke"',
        source: 'rule',
      },
    ],
  },
  {
    id: 'app-004',
    name: 'Chinedu Eze',
    business: 'wheelers',
    plate: 'ABJ-310LK',
    status: 'rejected',
    risk: 'high',
    flags: [
      {
        id: 'chk-3',
        label: 'Image Reuse Detection',
        status: 'fail',
        reason: 'Exact identical image previously submitted in application app-001 (Adaeze Okafor)',
        source: 'rule',
      },
      {
        id: 'chk-4',
        label: 'Plate Number Consistency Check',
        status: 'fail',
        reason: 'Vehicle plate mismatch: "ABJ-310LK" does not match "KJA-428AA"',
        source: 'rule',
      },
    ],
  },
  {
    id: 'app-001',
    name: 'Adaeze Okafor',
    business: 'wheelers',
    plate: 'KJA-428AA',
    status: 'cleared',
    risk: 'low',
    flags: [
      {
        id: 'chk-5',
        label: 'Name Consistency',
        status: 'pass',
        reason: 'Name matches across all submitted documents: "Adaeze Okafor"',
        source: 'rule',
      },
      {
        id: 'chk-6',
        label: 'KYC Provider Licence Match',
        status: 'pass',
        reason: 'Successfully confirmed and matched against government database registry',
        source: 'provider',
      },
    ],
  },
];

export default function StaffReviewDashboardPage() {
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Staff Review Queue</h1>
            <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-700">
              4 Cases Pending / Processed
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            Deterministic check failures and warning thresholds escalated for human compliance
            decision.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" leftIcon={<RefreshCw className="w-3.5 h-3.5" />}>
            Refresh Queue
          </Button>
        </div>
      </div>

      {/* Review Queue List */}
      <div className="space-y-6">
        {SAMPLE_QUEUE.map((applicant) => (
          <div
            key={applicant.id}
            className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden"
          >
            {/* Card Top / Header */}
            <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center font-bold text-sm shrink-0">
                  {applicant.name
                    .split(' ')
                    .map((n) => n[0])
                    .join('')}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-bold text-base text-slate-900">{applicant.name}</h2>
                    <span className="text-xs uppercase font-mono px-1.5 py-0.5 rounded bg-slate-200 text-slate-700">
                      {applicant.business}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 font-mono">
                    ID: {applicant.id} • Plate: {applicant.plate}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 sm:self-center">
                <StatusChip status={applicant.status} />
                <span
                  className={`text-xs px-2 py-1 rounded-full font-medium ${
                    applicant.risk === 'high'
                      ? 'bg-rose-100 text-rose-800'
                      : applicant.risk === 'medium'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  Risk: {applicant.risk}
                </span>
              </div>
            </div>

            {/* Flags Section */}
            <div className="p-4 sm:p-5 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Deterministic Rule Evaluations
              </h3>
              <div className="space-y-2.5">
                {applicant.flags.map((flag) => (
                  <FlagRow key={flag.id} check={flag} />
                ))}
              </div>
            </div>

            {/* Action Bar */}
            <div className="px-4 py-3 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-slate-500">
                Principle: AI extracted fields, plain code evaluated logic. Human renders verdict.
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={<ShieldAlert className="w-3.5 h-3.5 text-amber-600" />}
                >
                  Request Fix
                </Button>
                <Button variant="danger" size="sm" leftIcon={<X className="w-3.5 h-3.5" />}>
                  Reject
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Check className="w-3.5 h-3.5 text-emerald-400" />}
                >
                  Clear Applicant
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
