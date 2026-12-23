'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ChevronLeft,
  ShieldAlert,
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Link as LinkIcon,
  UploadCloud,
  SlidersHorizontal,
  Flag,
  UserCheck,
  Send,
  Lock,
  CheckCircle2,
} from 'lucide-react';
import { orbApiClient } from '@/lib/api-client';
import type { Application, AuditEvent } from '@orb/shared';
import { formatDate, formatDateTime, formatTime } from '@/lib/format';
import { DOCUMENT_TYPE_LABELS } from '@orb/shared';

interface TimelineEvent {
  time: string;
  tz: string;
  title: string;
  description: string;
  actor: string;
  icon: React.ComponentType<{ className?: string }>;
  iconBg: string;
  badge?: string;
}


function formatEventTime(isoString: string): { time: string; tz: string } {
  return { time: formatTime(isoString), tz: 'WAT' };
}

function mapAuditEventToTimeline(event: AuditEvent, app: Application): TimelineEvent {
  const { time, tz } = formatEventTime(event.timestamp);
  const detail = (typeof event.detail === 'object' && event.detail !== null ? event.detail : {}) as Record<string, unknown>;

  switch (event.type) {
    case 'APPLICATION_CREATED':
      return {
        time,
        tz,
        title: 'Application created',
        description: `Invitation created for the ${app.businessId || 'partner'} document submission link.`,
        actor: `${event.actor} · Staff`,
        icon: LinkIcon,
        iconBg: 'bg-slate-100 text-slate-600',
      };
    case 'DOCUMENT_ATTACHED':
    case 'DOCUMENTS_UPLOADED':
      return {
        time,
        tz,
        title: 'Documents uploaded',
        description: detail.type
          ? `Document uploaded: ${String(detail.type).replace(/_/g, ' ')}. Fields extracted.`
          : 'Documents uploaded.',
        actor: `${app.applicant.fullName} · Applicant`,
        icon: UploadCloud,
        iconBg: 'bg-slate-100 text-slate-600',
      };
    case 'APPLICATION_SUBMITTED':
      return {
        time,
        tz,
        title: 'Application submitted',
        description: 'The applicant submitted their documents for verification.',
        actor: `${app.applicant.fullName} · Applicant`,
        icon: SlidersHorizontal,
        iconBg: 'bg-slate-100 text-slate-600',
      };
    case 'APPLICATION_FLAGGED_FOR_REVIEW':
      return {
        time,
        tz,
        title: 'Application flagged',
        description: `${Number(detail.failed) || 0} failed check(s), ${Number(detail.warnings) || 0} warning(s) flagged for staff review.`,
        actor: 'Orb · Rules engine',
        icon: Flag,
        iconBg: 'bg-amber-50 text-amber-700 border border-amber-200',
      };
    case 'APPLICATION_PRECHECK_PASSED':
    case 'APPLICATION_CLEARED_AUTOMATICALLY':
      return {
        time,
        tz,
        title: 'Pre-check passed',
        description: 'All automated verification checks passed cleanly. Ready for staff approval.',
        actor: 'Orb · Rules engine',
        icon: CheckCircle2,
        iconBg: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
        badge: 'Pre-check passed',
      };
    case 'STAFF_DECISION_RECORDED': {
      const decision = String(detail.decision || app.status);
      const isCleared = decision === 'cleared';
      const isRejected = decision === 'rejected';
      return {
        time,
        tz,
        title: isCleared ? 'Cleared' : isRejected ? 'Rejected' : 'Fix requested',
        description: detail.note ? String(detail.note) : 'Staff decision recorded.',
        actor: `${event.actor || 'Staff Reviewer'} · Reviewer`,
        icon: isCleared ? CheckCircle2 : isRejected ? ShieldAlert : Send,
        iconBg: isCleared
          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
          : isRejected
            ? 'bg-rose-50 text-rose-700 border border-rose-200'
            : 'bg-amber-50 text-amber-700 border border-amber-200',
        badge: isCleared ? 'Cleared' : isRejected ? 'Rejected' : 'Fix requested',
      };
    }
    case 'REVIEW_OPENED':
      return {
        time,
        tz,
        title: 'Review opened by staff',
        description: `Review opened and workspace loaded by ${event.actor || 'staff reviewer'}.`,
        actor: `${event.actor || 'Staff Reviewer'} · Reviewer`,
        icon: UserCheck,
        iconBg: 'bg-blue-50 text-blue-700 border border-blue-200',
      };
    case 'CONSENT_ACCEPTED':
      return {
        time,
        tz,
        title: 'Privacy notice accepted',
        description: `The applicant accepted privacy notice version ${String(detail.noticeVersion)}${
          typeof detail.noticeFingerprint === 'string'
            ? ` (text fingerprint ${detail.noticeFingerprint.replace(/^sha256:/, '').slice(0, 12)})`
            : ''
        }.`,
        actor: `${app.applicant.fullName} · Applicant`,
        icon: Lock,
        iconBg: 'bg-slate-100 text-slate-600',
      };
    case 'APPLICANT_DETAILS_CONFIRMED':
      return {
        time,
        tz,
        title: 'Details confirmed',
        description: 'The applicant confirmed their contact and vehicle details.',
        actor: `${app.applicant.fullName} · Applicant`,
        icon: UserCheck,
        iconBg: 'bg-slate-100 text-slate-600',
      };
    case 'FIELDS_EDITED':
      return {
        time,
        tz,
        title: 'Extracted fields corrected',
        description: `Corrected: ${Array.isArray(detail.fields) ? detail.fields.join(', ').replace(/_/g, ' ') : 'fields'}. Checks were re-run.`,
        actor: `${event.actor} · Reviewer`,
        icon: SlidersHorizontal,
        iconBg: 'bg-blue-50 text-blue-700 border border-blue-200',
      };
    case 'LINK_RENEWED':
      return {
        time,
        tz,
        title: 'Applicant link renewed',
        description: `The link is valid until ${formatDateTime(String(detail.expiresAt))} WAT.`,
        actor: `${event.actor} · Reviewer`,
        icon: LinkIcon,
        iconBg: 'bg-slate-100 text-slate-600',
      };
    case 'DRAFT_FIX_MESSAGE':
      return {
        time,
        tz,
        title: 'Fix message drafted',
        description: detail.source === 'ai' ? 'Drafted with AI.' : 'Drafted from the template.',
        actor: `${event.actor} · Reviewer`,
        icon: Send,
        iconBg: 'bg-slate-100 text-slate-600',
      };
    default:
      return {
        time,
        tz,
        title: event.type.replace(/_/g, ' ').toLowerCase(),
        description: JSON.stringify(detail),
        actor: event.actor || 'System',
        icon: SlidersHorizontal,
        iconBg: 'bg-slate-100 text-slate-600',
      };
  }
}

export default function ApplicationAuditLogPage() {
  const params = useParams();
  const id = (params?.id as string) || '';
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [appData, setAppData] = useState<Application | null>(null);
  const [timelineEvents, setTimelineEvents] = useState<TimelineEvent[]>([]);

  useEffect(() => {
    let isMounted = true;
    async function fetchAudit() {
      setLoadError(null);
      try {
        const app = await orbApiClient.getApplication(id);
        if (isMounted && app) {
          setAppData(app);
          if (app.auditLog && app.auditLog.length > 0) {
            const mapped = app.auditLog.map((ev) => mapAuditEventToTimeline(ev, app));
            setTimelineEvents(mapped);
          } else {
            setTimelineEvents([]);
          }
        }
      } catch (err) {
        if (isMounted) {
          setLoadError(err instanceof Error ? err.message : 'The audit log could not be loaded');
        }
      }
    }
    fetchAudit();
    return () => {
      isMounted = false;
    };
  }, [id, attempt]);

  const applicantName = appData?.applicant?.fullName || '—';
  const parts = applicantName === '—' ? [] : applicantName.split(/\s+/);
  const initials =
    parts.length >= 2
      ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
      : parts[0]?.[0]?.toUpperCase() || '—';
  const plate = appData?.applicant?.vehiclePlateNumber || '—';
  const businessName = appData?.businessId === 'bux' ? 'Bux' : 'Wheelers';
  const statusDisplay = appData?.status === 'cleared'
    ? 'Cleared'
    : appData?.status === 'precheck_passed'
      ? 'Pre-check passed: ready to approve'
      : appData?.status === 'rejected'
        ? 'Rejected'
        : appData?.status === 'needs_fix'
          ? 'Fix requested'
          : appData?.status === 'draft' || appData?.status === 'submitted'
            ? 'Awaiting applicant'
            : 'In review';

  const latestDecisionEvent = appData?.auditLog
    ? [...appData.auditLog].reverse().find((e) => e.type === 'STAFF_DECISION_RECORDED')
    : null;
  // Only a recorded decision names a reviewer
  const latestReviewer = latestDecisionEvent?.actor || appData?.reviewedBy;

  // Never draw placeholder statuses for a record that has not been read
  if (!appData) {
    return (
      <div className="max-w-[1600px] mx-auto px-6 lg:px-8 py-6 space-y-5">
        <Link
          href="/review"
          className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-[#075E57]"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>Applications</span>
        </Link>
        {loadError ? (
          <div role="alert" className="p-6 rounded-2xl bg-rose-50 border border-rose-200 space-y-2">
            <h1 className="text-sm font-semibold text-rose-900">Failed to load the audit log</h1>
            <p className="text-xs text-rose-700">{loadError}</p>
            <button
              type="button"
              onClick={() => setAttempt((n) => n + 1)}
              className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
            >
              Retry
            </button>
          </div>
        ) : (
          <p className="text-sm text-slate-500">Loading audit log...</p>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-[1600px] mx-auto px-6 lg:px-8 py-6 space-y-6">
      {/* Top Breadcrumb & Profile Header */}
      <div className="space-y-4">
        {/* Breadcrumb */}
        <div className="flex items-center gap-1.5 text-xs text-slate-500">
          <Link
            href="/review"
            className="flex items-center gap-1 hover:text-[#075E57] transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Applications</span>
          </Link>
          <span className="text-slate-300">/</span>
          <Link
            href={`/review/${id}`}
            className="font-mono text-slate-600 hover:text-[#075E57] transition-colors"
          >
            {id}
          </Link>
          <span className="text-slate-300">/</span>
          <span className="font-medium text-slate-900">Audit log</span>
        </div>

        {/* Applicant Profile Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-full bg-slate-100 text-slate-700 font-bold text-sm flex items-center justify-center shrink-0">
              {initials}
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                {applicantName}
              </h1>
              <p className="text-xs text-slate-500 font-mono mt-0.5">
                {id} · {businessName} · {plate}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {appData?.riskLevel === 'high' ? (
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium bg-rose-50 text-rose-700 border border-rose-200">
                <ShieldAlert className="w-3.5 h-3.5 text-rose-600" />
                <span>High risk</span>
              </span>
            ) : appData?.riskLevel === 'medium' ? (
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                <span>Medium risk</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>Low risk</span>
              </span>
            )}

            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium ${
              statusDisplay === 'Cleared'
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                : statusDisplay === 'Rejected'
                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                  : 'bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]'
            }`}>
              {statusDisplay === 'Cleared' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
              {statusDisplay === 'Rejected' && <ShieldAlert className="w-3.5 h-3.5 text-rose-600" />}
              {statusDisplay === 'Fix requested' && <AlertTriangle className="w-3.5 h-3.5 text-amber-700" />}
              <span>{statusDisplay}</span>
            </span>
          </div>
        </div>
      </div>

      {/* Page Title & Back to Application Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">
            Application audit log
          </h2>
          <p className="text-sm text-slate-500 mt-0.5">
            A chronological record of uploads, checks and human decisions.
          </p>
        </div>

        <Link
          href={`/review/${id}`}
          className="h-10 px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors self-start sm:self-auto"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to application</span>
        </Link>
      </div>

      {/* Two Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Timeline (col-span-8) */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
          {/* Header */}
          <div className="p-5 border-b border-slate-100 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2 font-semibold text-slate-800">
              <Calendar className="w-3.5 h-3.5 text-slate-500" />
              <span>{formatDate(appData?.createdAt, 'long')}</span>
            </div>
            <span className="text-slate-400">{timelineEvents.length} events · Oldest first</span>
          </div>

          {/* Timeline Events List */}
          <div className="p-6 relative space-y-6">
            {timelineEvents.length === 0 ? (
              <p className="text-center py-8 text-xs text-slate-400">
                No audit events recorded for this application.
              </p>
            ) : (
              timelineEvents.map((evt, idx) => {
              const IconComp = evt.icon;
              return (
                <div key={idx} className="relative flex items-start gap-4 group">
                  {/* Vertical Line Connector */}
                  {idx !== timelineEvents.length - 1 && (
                    <div className="absolute left-[88px] top-8 bottom-0 w-[2px] bg-slate-100 -mb-6" />
                  )}

                  {/* Timestamp */}
                  <div className="w-14 text-right shrink-0">
                    <span className="text-xs font-semibold text-slate-900 block leading-tight">
                      {evt.time}
                    </span>
                    <span className="text-[10px] text-slate-400 block leading-tight">
                      {evt.tz}
                    </span>
                  </div>

                  {/* Icon Node */}
                  <div
                    className={`relative z-10 w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${evt.iconBg}`}
                  >
                    <IconComp className="w-3.5 h-3.5" />
                  </div>

                  {/* Content & Actor */}
                  <div className="flex-1 space-y-1">
                    <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
                      <h4 className="text-xs font-bold text-slate-900">{evt.title}</h4>
                      <span className="text-[11px] text-slate-400 font-medium">
                        {evt.actor}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed">
                      {evt.description}
                    </p>

                    {evt.badge && (
                      <div className="pt-1.5">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]">
                          <Send className="w-3 h-3 text-amber-700" />
                          <span>{evt.badge}</span>
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              );
            }))}
          </div>

          {/* Timeline Security Notice Footer */}
          <div className="p-4 bg-slate-50/70 border-t border-slate-100 flex items-center gap-2 text-xs text-slate-500">
            <Lock className="w-3.5 h-3.5 text-slate-400" />
            <span>This record preserves who did what, and when.</span>
          </div>
        </div>

        {/* Right Column: Latest Decision & Document Outcome (col-span-4) */}
        <div className="lg:col-span-4 space-y-6">
          {/* Card 1: Latest decision */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">Latest decision</h3>
              <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-semibold border ${
                statusDisplay === 'Cleared'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : statusDisplay === 'Rejected'
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]'
              }`}>
                {statusDisplay === 'Cleared' && <CheckCircle2 className="w-3 h-3 text-emerald-600" />}
                {statusDisplay === 'Rejected' && <ShieldAlert className="w-3 h-3 text-rose-600" />}
                {statusDisplay === 'Fix requested' && <Send className="w-3 h-3 text-amber-700" />}
                <span>{statusDisplay}</span>
              </span>
            </div>

            <p className="text-xs text-slate-600">
              {appData?.decisionNote || (statusDisplay === 'Cleared' ? 'Approved by staff reviewer.' : statusDisplay === 'Rejected' ? 'Application rejected.' : 'No decision has been recorded yet.')}
            </p>

            <div className="space-y-0.5 pt-1">
              <p className="text-xs font-semibold text-slate-900">{latestReviewer ?? 'No reviewer yet'}</p>
              <p className="text-[11px] text-slate-400">
                {appData?.reviewedAt ? `${formatDateTime(appData.reviewedAt)} WAT` : '—'}
              </p>
            </div>

            {/* Waiting for the driver callout */}
            {statusDisplay === 'Fix requested' && (
              <div className="p-4 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0]/60 space-y-1">
                <h4 className="text-xs font-bold text-[#065F46]">Waiting for the applicant</h4>
                <p className="text-xs text-[#065F46]/80 leading-relaxed">
                  {appData?.applicant?.fullName || 'The applicant'} needs to upload the requested corrected documents before the review can continue.
                </p>
              </div>
            )}
          </div>

          {/* Card 2: Document outcome */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">Document outcome</h3>

            <div className="divide-y divide-slate-100 text-xs">
              {appData?.documents && appData.documents.length > 0 ? (
                appData.documents.map((doc) => {
                  const results = appData.checkResults.filter((c) => c.id.endsWith(`:${doc.id}`));
                  const outcome = results.some((c) => c.status === 'fail')
                    ? { text: 'Failed checks', style: 'text-rose-700', Icon: ShieldAlert }
                    : results.some((c) => c.status === 'warning')
                      ? { text: 'Needs a look', style: 'text-amber-700', Icon: AlertTriangle }
                      : results.length > 0
                        ? { text: 'Checks passed', style: 'text-emerald-700', Icon: CheckCircle2 }
                        : { text: 'Not checked', style: 'text-slate-500', Icon: UploadCloud };
                  return (
                    <div key={doc.id} className="py-2.5 flex items-center justify-between capitalize">
                      <span className="font-medium text-slate-700">
                        {DOCUMENT_TYPE_LABELS[doc.type]}
                      </span>
                      <span className={`${outcome.style} font-semibold flex items-center gap-1`}>
                        <outcome.Icon className="w-3 h-3" />
                        <span>{outcome.text}</span>
                      </span>
                    </div>
                  );
                })
              ) : (
                <p className="py-2.5 text-xs text-slate-400">No documents submitted.</p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Page Footer */}
      <div className="flex flex-col sm:flex-row items-center justify-between text-xs text-slate-400 pt-4 pb-8 gap-2">
        <span>All timestamps use West Africa Time (UTC+1).</span>
      </div>
    </div>
  );
}
