'use client';

import React from 'react';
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

export default function ApplicationAuditLogPage() {
  const params = useParams();
  const id = (params?.id as string) || 'ORB-2026-0148';

  const events = [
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
      title: 'Reviewed by Chioma Eze',
      description: 'Opened the flagged application and reviewed the documents, extracted fields and checks.',
      actor: 'Chioma Eze · Reviewer',
      icon: UserCheck,
      iconBg: 'bg-blue-50 text-blue-700 border border-blue-200',
    },
    {
      time: '10:24',
      tz: 'WAT',
      title: 'Fix requested',
      description: 'Requested a current Hackney permit matching ABC-123DE and an original Receipt for this application.',
      actor: 'Chioma Eze · Reviewer',
      icon: Send,
      iconBg: 'bg-amber-50 text-amber-700 border border-amber-200',
      badge: 'Fix requested',
    },
  ];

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
              AO
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Adaeze Okafor
              </h1>
              <p className="text-xs text-slate-500 font-mono mt-0.5">
                {id} · Wheelers Lagos · ABC-123DE
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium bg-rose-50 text-rose-700 border border-rose-200">
              <ShieldAlert className="w-3.5 h-3.5 text-rose-600" />
              <span>High risk</span>
            </span>

            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-700" />
              <span>Fix requested</span>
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
            <span className="text-slate-400">6 events · Oldest first</span>
          </div>

          {/* Timeline Events List */}
          <div className="p-6 relative space-y-6">
            {events.map((evt, idx) => {
              const IconComp = evt.icon;
              return (
                <div key={idx} className="relative flex items-start gap-4 group">
                  {/* Vertical Line Connector */}
                  {idx !== events.length - 1 && (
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
              <p className="text-xs font-semibold text-slate-900">Chioma Eze</p>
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
