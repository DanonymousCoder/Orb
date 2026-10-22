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
  RefreshCw,
} from 'lucide-react';
import { orbApiClient } from '@/lib/api-client';
import type { Application, AuditEvent } from '@orb/shared';
import { getStaffSession, StaffUser } from '@/lib/auth';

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

const DEFAULT_EVENTS: TimelineEvent[] = [
  {
    time: '09:52',
    tz: 'WAT',
    title: 'Application link opened',
    description: 'Opened the Wheelers Lagos document submission link.',
    actor: 'Adaeze Okafor · Applicant',
    icon: LinkIcon,
    iconBg: 'bg-slate-100 text-slate-600',
  },
  {
    time: '10:04',
    tz: 'WAT',
    title: 'Documents uploaded',
    description: 'Licence, Hackney permit, VIO certificate, Vehicle papers and Receipt uploaded.',
    actor: 'Adaeze Okafor · Applicant',
    icon: UploadCloud,
    iconBg: 'bg-slate-100 text-slate-600',
  },
  {
    time: '10:05',
    tz: 'WAT',
    title: 'Checks run',
    description: 'Fields extracted and document rules evaluated. Licence result recorded from Prembly.',
    actor: 'Orb · Automated checks',
    icon: SlidersHorizontal,
    iconBg: 'bg-slate-100 text-slate-600',
  },
  {
    time: '10:05',
    tz: 'WAT',
    title: 'Application flagged',
    description: '3 flags: plate mismatch, reused receipt and Hackney permit near expiry.',
    actor: 'Orb · Rules engine',
    icon: Flag,
    iconBg: 'bg-amber-50 text-amber-700 border border-amber-200',
  },
  {
    time: '10:18',
    tz: 'WAT',
    title: 'Reviewed by staff',
    description: 'Opened the flagged application and reviewed the documents, extracted fields and checks.',
    actor: 'Staff Reviewer · Reviewer',
    icon: UserCheck,
    iconBg: 'bg-blue-50 text-blue-700 border border-blue-200',
  },
  {
    time: '10:24',
    tz: 'WAT',
    title: 'Fix requested',
    description: 'Requested a current Hackney permit matching ABC-123DE and an original Receipt for this application.',
    actor: 'Staff Reviewer · Reviewer',
    icon: Send,
    iconBg: 'bg-amber-50 text-amber-700 border border-amber-200',
    badge: 'Fix requested',
  },
];

function formatEventTime(isoString: string): { time: string; tz: string } {
  try {
    const d = new Date(isoString);
    const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    return { time, tz: 'WAT' };
  } catch {
    return { time: '10:00', tz: 'WAT' };
  }
}

function mapAuditEventToTimeline(event: AuditEvent, app: Application): TimelineEvent {
  const { time, tz } = formatEventTime(event.timestamp);
  const detail = (typeof event.detail === 'object' && event.detail !== null ? event.detail : {}) as Record<string, unknown>;

  switch (event.type) {
    case 'APPLICATION_CREATED':
      return {
        time,
        tz,
        title: 'Application link opened',
        description: `Opened the ${app.businessId || 'partner'} document submission link.`,
        actor: `${app.applicant.fullName} · Applicant`,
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
          : 'Documents uploaded and encrypted.',
        actor: `${app.applicant.fullName} · Applicant`,
        icon: UploadCloud,
        iconBg: 'bg-slate-100 text-slate-600',
      };
    case 'APPLICATION_SUBMITTED':
      return {
        time,
        tz,
        title: 'Checks run',
        description: 'Fields extracted and document rules evaluated. Verification engine executed.',
        actor: 'Orb · Automated checks',
        icon: SlidersHorizontal,
        iconBg: 'bg-slate-100 text-slate-600',
      };
    case 'APPLICATION_FLAGGED_FOR_REVIEW':
      return {
        time,
        tz,
        title: 'Application flagged',
        description: `${detail.failed || 1} failed check(s), ${detail.warnings || 0} warning(s) flagged for staff review.`,
        actor: 'Orb · Rules engine',
        icon: Flag,
        iconBg: 'bg-amber-50 text-amber-700 border border-amber-200',
      };
    case 'APPLICATION_CLEARED_AUTOMATICALLY':
      return {
        time,
        tz,
        title: 'Application cleared',
        description: 'All automated verification checks passed cleanly without human intervention.',
        actor: 'Orb · Rules engine',
        icon: CheckCircle2,
        iconBg: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
        badge: 'Cleared',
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
  const id = (params?.id as string) || 'ORB-2026-0148';
  const [staffUser, setStaffUser] = useState<StaffUser | null>(null);
  const [appData, setAppData] = useState<Application | null>(null);
  const [timelineEvents, setTimelineEvents] = useState<TimelineEvent[]>(DEFAULT_EVENTS);

  useEffect(() => {
    setStaffUser(getStaffSession());
  }, []);

  useEffect(() => {
    let isMounted = true;
    async function fetchAudit() {
      try {
        const app = await orbApiClient.getApplication(id);
        if (isMounted && app) {
          setAppData(app);
          if (app.auditLog && app.auditLog.length > 0) {
            const mapped = app.auditLog.map((ev) => mapAuditEventToTimeline(ev, app));
            setTimelineEvents(mapped);
          }
        }
      } catch {
        // Fallback to default
      }
    }
    fetchAudit();
    return () => {
      isMounted = false;
    };
  }, [id]);

  const applicantName = appData?.applicant?.fullName || 'Adaeze Okafor';
  const parts = applicantName.split(/\s+/);
  const initials = parts.length >= 2 ? `${parts[0][0]}${parts[1][0]}`.toUpperCase() : parts[0][0].toUpperCase();
  const plate = appData?.applicant?.vehiclePlateNumber || 'ABC-123DE';
  const businessName = appData?.businessId === 'bux' ? 'Bux' : 'Wheelers';
  const statusDisplay = appData?.status === 'cleared'
    ? 'Cleared'
    : appData?.status === 'rejected'
      ? 'Rejected'
      : appData?.status === 'needs_fix'
        ? 'Fix requested'
        : 'In review';

  const latestDecisionEvent = appData?.auditLog
    ? [...appData.auditLog].reverse().find((e) => e.type === 'STAFF_DECISION_RECORDED')
    : null;
  const latestReviewer = latestDecisionEvent?.actor || appData?.reviewedBy || staffUser?.name || 'Staff Reviewer';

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
              <span>20 October 2026</span>
            </div>
            <span className="text-slate-400">{timelineEvents.length} events · Oldest first</span>
          </div>

          {/* Timeline Events List */}
          <div className="p-6 relative space-y-6">
            {timelineEvents.map((evt, idx) => {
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
            })}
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
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-semibold bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]">
                <Send className="w-3 h-3 text-amber-700" />
                <span>Fix requested</span>
              </span>
            </div>

            <p className="text-xs text-slate-600">Corrections requested, not rejected.</p>

            <div className="space-y-0.5 pt-1">
              <p className="text-xs font-semibold text-slate-900">{latestReviewer}</p>
              <p className="text-[11px] text-slate-400">20 Oct 2026 at 10:24 WAT</p>
            </div>

            {/* Waiting for the driver callout */}
            <div className="p-4 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0]/60 space-y-1">
              <h4 className="text-xs font-bold text-[#065F46]">Waiting for the driver</h4>
              <p className="text-xs text-[#065F46]/80 leading-relaxed">
                Adaeze needs to upload two corrected documents before the review can continue.
              </p>
            </div>
          </div>

          {/* Card 2: Document outcome */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
            <h3 className="text-sm font-semibold text-slate-900">Document outcome</h3>

            <div className="divide-y divide-slate-100 text-xs">
              <div className="py-2.5 flex items-center justify-between">
                <span className="font-medium text-slate-700">Licence</span>
                <span className="text-emerald-700 font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Accepted</span>
                </span>
              </div>

              <div className="py-2.5 flex items-center justify-between">
                <span className="font-medium text-slate-700">Hackney permit</span>
                <span className="text-amber-800 font-semibold flex items-center gap-1">
                  <RefreshCw className="w-3 h-3" />
                  <span>Re-upload requested</span>
                </span>
              </div>

              <div className="py-2.5 flex items-center justify-between">
                <span className="font-medium text-slate-700">VIO certificate</span>
                <span className="text-emerald-700 font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Accepted</span>
                </span>
              </div>

              <div className="py-2.5 flex items-center justify-between">
                <span className="font-medium text-slate-700">Vehicle papers</span>
                <span className="text-emerald-700 font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Accepted</span>
                </span>
              </div>

              <div className="py-2.5 flex items-center justify-between">
                <span className="font-medium text-slate-700">Receipt</span>
                <span className="text-amber-800 font-semibold flex items-center gap-1">
                  <RefreshCw className="w-3 h-3" />
                  <span>Re-upload requested</span>
                </span>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-start gap-1.5 text-xs text-amber-800">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
              <span>Permit renewal reminder included: expires 01 Nov 2026.</span>
            </div>
          </div>
        </div>
      </div>

      {/* Page Footer */}
      <div className="flex flex-col sm:flex-row items-center justify-between text-xs text-slate-400 pt-4 pb-8 gap-2">
        <span>All timestamps use West Africa Time (UTC+1).</span>
        <span>Sample workspace · All applicants are fictional</span>
      </div>
    </div>
  );
}
