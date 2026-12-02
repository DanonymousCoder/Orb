'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  Inbox,
  ShieldCheck,
  Timer,
  Flag,
  Calendar,
  Search,
  SlidersHorizontal,
  ArrowUpRight,
  ShieldAlert,
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  CheckCircle2,
  XCircle,
  RefreshCw,
  UserPlus,
  Copy,
  ExternalLink,
  X,
} from 'lucide-react';
import { orbApiClient } from '@/lib/api-client';
import type { Application } from '@orb/shared';
import { formatDate, formatTime } from '@/lib/format';

interface QueueItem {
  id: string;
  name: string;
  initials: string;
  businessName: string;
  plate: string;
  risk: 'High' | 'Medium' | 'Low';
  flagsCount: number;
  submittedDate: string;
  submittedTime: string;
  status:
    | 'In review'
    | 'Needs review'
    | 'Awaiting applicant'
    | 'Needs fix'
    | 'Cleared'
    | 'Rejected'
    | 'Pre-check passed: ready to approve';
}

function formatMinutes(minutes: number): string {
  const totalSecs = Math.round(minutes * 60);
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;

  if (mins === 0) {
    return `${secs}s`;
  }
  if (mins < 60) {
    return `${mins}m ${secs}s`;
  }
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  return `${hours}h ${remMins}m`;
}

function computeAverageReviewerTime(apps: Application[]): string {
  const durations: number[] = [];

  for (const app of apps) {
    if (typeof app.reviewerMinutes === 'number' && !isNaN(app.reviewerMinutes)) {
      durations.push(app.reviewerMinutes);
      continue;
    }

    if (Array.isArray(app.auditLog)) {
      const openEvent = app.auditLog.find((e) => e.type === 'REVIEW_OPENED');
      const decisionEvent = [...app.auditLog].reverse().find((e) => e.type === 'STAFF_DECISION_RECORDED');
      if (openEvent && decisionEvent) {
        const start = new Date(openEvent.timestamp).getTime();
        const end = new Date(decisionEvent.timestamp).getTime();
        if (!isNaN(start) && !isNaN(end) && end >= start) {
          durations.push((end - start) / (1000 * 60));
        }
      }
    }
  }

  if (durations.length === 0) return '—';
  const avg = durations.reduce((sum, d) => sum + d, 0) / durations.length;
  return formatMinutes(avg);
}

function computeAverageTurnaround(apps: Application[]): string {
  const durations: number[] = [];

  for (const app of apps) {
    if (typeof app.turnaroundMinutes === 'number' && !isNaN(app.turnaroundMinutes)) {
      durations.push(app.turnaroundMinutes);
      continue;
    }

    if (Array.isArray(app.auditLog)) {
      const submitEvent = app.auditLog.find((e) => e.type === 'APPLICATION_SUBMITTED');
      const decisionEvent = [...app.auditLog].reverse().find(
        (e) => e.type === 'STAFF_DECISION_RECORDED',
      );
      if (submitEvent && decisionEvent) {
        const start = new Date(submitEvent.timestamp).getTime();
        const end = new Date(decisionEvent.timestamp).getTime();
        if (!isNaN(start) && !isNaN(end) && end >= start) {
          durations.push((end - start) / (1000 * 60));
        }
      }
    }
  }

  if (durations.length === 0) return '—';
  const avg = durations.reduce((sum, d) => sum + d, 0) / durations.length;
  return formatMinutes(avg);
}

function computePrecheckPassedPct(apps: Application[]): string {
  if (apps.length === 0) return '—';
  const precheckPassed = apps.filter((app) => {
    const hasPrecheckEvent = app.auditLog?.some(
      (e) => e.type === 'APPLICATION_PRECHECK_PASSED',
    );
    return app.status === 'precheck_passed' || hasPrecheckEvent;
  }).length;
  return `${Math.round((precheckPassed / apps.length) * 100)}%`;
}

function sortQueueItems(queueItems: QueueItem[]): QueueItem[] {
  return [...queueItems].sort((a, b) => {
    const isFlagged = (item: QueueItem) =>
      item.flagsCount > 0 ||
      item.status === 'In review' ||
      item.status === 'Needs fix';
    const isPrecheck = (item: QueueItem) =>
      item.status === 'Pre-check passed: ready to approve';

    const rankA = isFlagged(a) ? 0 : isPrecheck(a) ? 1 : 2;
    const rankB = isFlagged(b) ? 0 : isPrecheck(b) ? 1 : 2;

    return rankA - rankB;
  });
}

function mapAppToQueueItem(app: Application): QueueItem {
  const parts = (app.applicant.fullName || 'Applicant').trim().split(/\s+/);
  const initials =
    parts.length >= 2
      ? (parts[0][0] + parts[1][0]).toUpperCase()
      : (parts[0]?.[0] || 'A').toUpperCase();

  const businessNames: Record<string, string> = {
    wheelers: 'Wheelers',
    bux: 'Bux',
  };
  const businessName = businessNames[app.businessId] || app.businessId || 'Fleet Partner';

  const riskMap: Record<string, 'High' | 'Medium' | 'Low'> = {
    high: 'High',
    medium: 'Medium',
    low: 'Low',
  };
  const risk = riskMap[app.riskLevel] || 'Medium';

  const flagsCount = app.checkResults?.filter((c) => c.status !== 'pass').length || 0;

  const created = new Date(app.createdAt || Date.now());
  const submittedDate = formatDate(created.toISOString());
  const submittedTime = `${formatTime(created.toISOString())} WAT`;

  const statusMap: Record<string, QueueItem['status']> = {
    in_review: 'In review',
    needs_fix: 'Needs fix',
    cleared: 'Cleared',
    rejected: 'Rejected',
    submitted: 'Awaiting applicant',
    draft: 'Awaiting applicant',
    precheck_passed: 'Pre-check passed: ready to approve',
  };
  const status =
    statusMap[app.status] ||
    (app.status === 'precheck_passed' ? 'Pre-check passed: ready to approve' : 'In review');

  return {
    id: app.id,
    name: app.applicant.fullName,
    initials,
    businessName,
    plate: app.applicant.vehiclePlateNumber || 'N/A',
    risk,
    flagsCount,
    submittedDate,
    submittedTime,
    status,
  };
}

export default function ApplicationReviewQueuePage() {
  const [items, setItems] = useState<QueueItem[]>([]);
  const [rawApplications, setRawApplications] = useState<Application[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isStubMode, setIsStubMode] = useState(false);
  const [activeTab, setActiveTab] = useState<
    'All' | 'Needs review' | 'Pre-check passed' | 'Needs fix' | 'Cleared'
  >('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Create invite modal state
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [inviteBusiness, setInviteBusiness] = useState<'wheelers' | 'bux'>('wheelers');
  const [inviteFullName, setInviteFullName] = useState('');
  const [invitePhone, setInvitePhone] = useState('');
  const [invitePlate, setInvitePlate] = useState('');
  const [isCreatingInvite, setIsCreatingInvite] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteResult, setInviteResult] = useState<{
    token: string;
    link: string;
    businessName: string;
    fullName: string;
  } | null>(null);
  const [hasCopiedLink, setHasCopiedLink] = useState(false);
  const [currentDateStr, setCurrentDateStr] = useState('');

  useEffect(() => {
    setCurrentDateStr(`${formatDate(new Date().toISOString())} · WAT`);
  }, []);

  const loadLiveApplications = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await orbApiClient.listApplications();
      if (res && Array.isArray(res.applications)) {
        setRawApplications(res.applications);
        setItems(sortQueueItems(res.applications.map(mapAppToQueueItem)));
        setIsStubMode(res.mode === 'stub');
      } else {
        throw new Error('Invalid response structure received from API');
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to connect to review service';
      setError(message);
      setItems([]);
      setRawApplications([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteFullName.trim() || !invitePhone.trim()) return;
    setIsCreatingInvite(true);
    setInviteError(null);

    try {
      const res = await orbApiClient.createApplication({
        businessId: inviteBusiness,
        fullName: inviteFullName.trim(),
        phoneNumber: invitePhone.trim(),
        vehiclePlateNumber: invitePlate.trim() || undefined,
      });

      const origin = typeof window !== 'undefined' ? window.location.origin : 'https://orb.ng';
      const link = `${origin}/apply/${res.token}`;
      const bizName = inviteBusiness === 'wheelers' ? 'Wheelers' : 'Bux';

      setInviteResult({
        token: res.token,
        link,
        businessName: bizName,
        fullName: res.applicant.fullName,
      });

      loadLiveApplications();
    } catch (err: unknown) {
      setInviteError(err instanceof Error ? err.message : 'Failed to create invitation');
    } finally {
      setIsCreatingInvite(false);
    }
  };

  const handleCopyLink = async () => {
    if (!inviteResult) return;
    try {
      await navigator.clipboard.writeText(inviteResult.link);
      setHasCopiedLink(true);
      setTimeout(() => setHasCopiedLink(false), 2000);
    } catch {
      // ignore
    }
  };

  const resetInviteForm = () => {
    setInviteResult(null);
    setInviteError(null);
    setInviteFullName('');
    setInvitePhone('');
    setInvitePlate('');
    setIsInviteModalOpen(false);
  };

  useEffect(() => {
    loadLiveApplications();
  }, [loadLiveApplications]);

  // Compute live metrics
  const hasRealData = rawApplications.length > 0;
  const waitingCount = !hasRealData
    ? '—'
    : items.filter(
        (item) =>
          item.status === 'In review' ||
          item.status === 'Needs review' ||
          item.status === 'Pre-check passed: ready to approve',
      ).length;
  const precheckPassedCount = items.filter(
    (item) => item.status === 'Pre-check passed: ready to approve',
  ).length;
  const clearedCount = items.filter((item) => item.status === 'Cleared').length;
  const needsFixCount = items.filter((item) => item.status === 'Needs fix').length;

  const avgReviewerTime = isStubMode
    ? 'Demo data'
    : hasRealData
      ? computeAverageReviewerTime(rawApplications)
      : '—';
  const avgTurnaround = isStubMode
    ? 'Demo data'
    : hasRealData
      ? computeAverageTurnaround(rawApplications)
      : '—';
  const precheckPassedPct = isStubMode
    ? 'Demo data'
    : hasRealData
      ? computePrecheckPassedPct(rawApplications)
      : '—';

  const filteredItems = sortQueueItems(
    items.filter((item) => {
      // Tab filter
      if (activeTab === 'Needs review') {
        if (
          item.status !== 'Needs review' &&
          item.status !== 'In review' &&
          item.status !== 'Pre-check passed: ready to approve'
        )
          return false;
      } else if (activeTab === 'Pre-check passed') {
        if (item.status !== 'Pre-check passed: ready to approve') return false;
      } else if (activeTab === 'Needs fix') {
        if (item.status !== 'Needs fix') return false;
      } else if (activeTab === 'Cleared') {
        if (item.status !== 'Cleared') return false;
      }

      // Search query
      if (searchQuery.trim() !== '') {
        const q = searchQuery.toLowerCase();
        return (
          item.name.toLowerCase().includes(q) ||
          item.plate.toLowerCase().includes(q) ||
          item.id.toLowerCase().includes(q) ||
          item.businessName.toLowerCase().includes(q)
        );
      }

      return true;
    }),
  );

  return (
    <div className="max-w-[1600px] mx-auto px-6 lg:px-8 py-8 space-y-6">
      {/* Demo data banner */}
      {isStubMode && (
        <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm font-medium">
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-amber-200 text-amber-900 tracking-wide uppercase">
            Demo data
          </span>
          <span>The API is operating in stub mode. Displaying demo records.</span>
        </div>
      )}

      {/* Error state alert */}
      {error && (
        <div className="p-4 sm:p-5 rounded-2xl bg-rose-50 border border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
            <div>
              <h3 className="text-sm font-semibold text-rose-900">Unable to load applications</h3>
              <p className="text-xs text-rose-700 mt-0.5">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={loadLiveApplications}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Page Title & Timezone Indicator with Create Invite */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">
            Application queue
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            The exceptions need you. Review flags and keep drivers moving.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500 mr-1">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <span>{currentDateStr || 'WAT'}</span>
          </div>

          <button
            type="button"
            onClick={() => setIsInviteModalOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#075E57] hover:bg-[#054843] text-white text-xs font-semibold shadow-xs transition-colors shrink-0"
          >
            <UserPlus className="w-4 h-4" />
            <span>Create invite</span>
          </button>
        </div>
      </div>

      {/* 4 KPI / Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Metric 1 */}
        <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm flex flex-col justify-between h-[134px]">
          <div className="flex items-center justify-between text-slate-600">
            <span className="text-xs font-medium">Waiting for review</span>
            <Inbox className="w-4 h-4 text-[#075E57]" />
          </div>
          <div className="text-3xl font-bold text-slate-900 tracking-tight">{waitingCount}</div>
          <div className="text-xs text-slate-400">Ready for a human decision</div>
        </div>

        {/* Metric 2 */}
        <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm flex flex-col justify-between h-[134px]">
          <div className="flex items-center justify-between text-slate-600">
            <span className="text-xs font-medium">Average reviewer time (human reviews only)</span>
            <Timer className="w-4 h-4 text-[#075E57]" />
          </div>
          <div
            className={`font-bold tracking-tight ${
              isStubMode ? 'text-2xl text-slate-600' : 'text-3xl text-slate-900'
            }`}
          >
            {avgReviewerTime}
          </div>
          <div className="text-xs text-slate-400">
            {isStubMode ? 'Stub mode active' : 'Time from detail view to decision'}
          </div>
        </div>

        {/* Metric 3 */}
        <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm flex flex-col justify-between h-[134px]">
          <div className="flex items-center justify-between text-slate-600">
            <span className="text-xs font-medium">Average turnaround</span>
            <Clock className="w-4 h-4 text-[#075E57]" />
          </div>
          <div
            className={`font-bold tracking-tight ${
              isStubMode ? 'text-2xl text-slate-600' : 'text-3xl text-slate-900'
            }`}
          >
            {avgTurnaround}
          </div>
          <div className="text-xs text-slate-400">
            {isStubMode ? 'Stub mode active' : 'Submit-to-decision time'}
          </div>
        </div>

        {/* Metric 4 */}
        <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm flex flex-col justify-between h-[134px]">
          <div className="flex items-center justify-between text-slate-600">
            <span className="text-xs font-medium">Pre-check passed %</span>
            <ShieldCheck className="w-4 h-4 text-[#075E57]" />
          </div>
          <div
            className={`font-bold tracking-tight ${
              isStubMode ? 'text-2xl text-slate-600' : 'text-3xl text-slate-900'
            }`}
          >
            {precheckPassedPct}
          </div>
          <div className="text-xs text-slate-400">
            {isStubMode ? 'Stub mode active' : 'Passed pre-check without flags'}
          </div>
        </div>
      </div>

      {/* Main Table Card */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        {/* Table Top Controls: Tabs, Search & Filters */}
        <div className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100">
          {/* Tabs */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              onClick={() => setActiveTab('Needs review')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 ${
                activeTab === 'Needs review'
                  ? 'bg-[#EDF6F4] text-[#075E57]'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <span>Needs review</span>
              <span className="text-[11px] font-semibold">{waitingCount}</span>
            </button>

            <button
              onClick={() => setActiveTab('Pre-check passed')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 ${
                activeTab === 'Pre-check passed'
                  ? 'bg-[#EDF6F4] text-[#075E57]'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <span>Pre-check passed</span>
              {precheckPassedCount > 0 && (
                <span className="text-[11px] font-semibold">{precheckPassedCount}</span>
              )}
            </button>

            <button
              onClick={() => setActiveTab('Needs fix')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 ${
                activeTab === 'Needs fix'
                  ? 'bg-[#EDF6F4] text-[#075E57]'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <span>Needs fix</span>
              {needsFixCount > 0 && <span className="text-[11px] font-semibold">{needsFixCount}</span>}
            </button>

            <button
              onClick={() => setActiveTab('Cleared')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 ${
                activeTab === 'Cleared'
                  ? 'bg-[#EDF6F4] text-[#075E57]'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <span>Cleared</span>
              {clearedCount > 0 && <span className="text-[11px] font-semibold">{clearedCount}</span>}
            </button>

            <button
              onClick={() => setActiveTab('All')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5 ${
                activeTab === 'All'
                  ? 'bg-[#EDF6F4] text-[#075E57]'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <span>All</span>
              <span className="text-[11px] font-semibold text-slate-400">{items.length}</span>
            </button>
          </div>

          {/* Search, Sync & Filters */}
          <div className="flex items-center gap-3">
            <div className="relative w-full sm:w-80">
              <input
                type="text"
                placeholder="Search name, plate or application"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-9 pl-9 pr-3.5 rounded-lg border border-slate-200 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-[#075E57] focus:border-[#075E57]"
              />
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            </div>

            <button
              type="button"
              onClick={loadLiveApplications}
              disabled={isLoading}
              title={!error ? 'Refresh queue' : 'Retry connecting to API'}
              className="h-9 px-3 rounded-lg border border-slate-200 hover:border-slate-300 bg-white text-xs font-medium text-slate-700 flex items-center gap-1.5 transition-colors shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${isLoading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <button
              type="button"
              className="h-9 px-3 rounded-lg border border-slate-200 hover:border-slate-300 bg-white text-xs font-medium text-slate-700 flex items-center gap-1.5 transition-colors shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
              <span>Filters</span>
            </button>
          </div>
        </div>

        {/* Data Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] font-semibold text-slate-400 tracking-wider">
                <th className="py-3 px-6">Applicant</th>
                <th className="py-3 px-6">Business</th>
                <th className="py-3 px-6">Risk</th>
                <th className="py-3 px-6">Flags</th>
                <th className="py-3 px-6">Submitted ↓</th>
                <th className="py-3 px-6">Status</th>
                <th className="py-3 px-6 text-right"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-[#075E57]" />
                    <span>Loading applications...</span>
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    <AlertTriangle className="w-6 h-6 text-rose-500 mx-auto mb-2" />
                    <p className="font-semibold text-slate-800">Unable to load applications</p>
                    <p className="text-xs text-slate-400 mt-1 mb-4">{error}</p>
                    <button
                      type="button"
                      onClick={loadLiveApplications}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#075E57] text-white text-xs font-semibold hover:bg-[#064e48] transition-colors"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Retry</span>
                    </button>
                  </td>
                </tr>
              ) : rawApplications.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-16 text-center text-slate-500">
                    <Inbox className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                    <p className="text-base font-semibold text-slate-800">No applications yet</p>
                    <p className="text-xs text-slate-500 mt-1 mb-4">Create an invite to get started.</p>
                    <button
                      type="button"
                      onClick={() => setIsInviteModalOpen(true)}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#075E57] hover:bg-[#054843] text-white text-xs font-semibold shadow-xs transition-colors"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>Create invite</span>
                    </button>
                  </td>
                </tr>
              ) : filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    No applications match your filter.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => (
                  <tr
                    key={item.id}
                    className="hover:bg-slate-50/70 transition-colors group"
                  >
                    {/* Applicant */}
                    <td className="py-4 px-6">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-slate-100 text-slate-600 font-semibold text-xs flex items-center justify-center shrink-0">
                          {item.initials}
                        </div>
                        <div>
                          <Link
                            href={`/review/${item.id}`}
                            className="font-semibold text-slate-900 hover:text-[#075E57] text-sm block"
                          >
                            {item.name}
                          </Link>
                          <span className="text-[11px] text-slate-400 font-mono">
                            {item.id}
                          </span>
                        </div>
                      </div>
                    </td>

                    {/* Business */}
                    <td className="py-4 px-6">
                      <div>
                        <div className="font-medium text-slate-800 text-xs">{item.businessName}</div>
                        <div className="text-[11px] text-slate-400 font-mono">{item.plate}</div>
                      </div>
                    </td>

                    {/* Risk Badge */}
                    <td className="py-4 px-6">
                      {item.risk === 'High' && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-medium bg-rose-50 text-rose-700 border border-rose-200">
                          <ShieldAlert className="w-3 h-3 text-rose-600" />
                          <span>High</span>
                        </span>
                      )}
                      {item.risk === 'Medium' && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
                          <AlertTriangle className="w-3 h-3 text-amber-600" />
                          <span>Medium</span>
                        </span>
                      )}
                      {item.risk === 'Low' && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-medium bg-emerald-50 text-emerald-800 border border-emerald-200">
                          <ShieldCheck className="w-3 h-3 text-emerald-600" />
                          <span>Low</span>
                        </span>
                      )}
                    </td>

                    {/* Flags Count */}
                    <td className="py-4 px-6">
                      {item.flagsCount > 0 ? (
                        <div className="flex items-center gap-1.5 font-medium text-slate-800">
                          <Flag className="w-3.5 h-3.5 text-amber-700 fill-amber-700" />
                          <span>{item.flagsCount}</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 font-medium text-slate-500">
                          <Check className="w-3.5 h-3.5 text-slate-400" />
                          <span>0</span>
                        </div>
                      )}
                    </td>

                    {/* Submitted */}
                    <td className="py-4 px-6">
                      <div>
                        <div className="text-slate-800 font-medium text-xs">{item.submittedDate}</div>
                        <div className="text-[11px] text-slate-400">{item.submittedTime}</div>
                      </div>
                    </td>

                    {/* Status */}
                    <td className="py-4 px-6">
                      {item.status === 'In review' && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-blue-50 text-blue-700 border border-blue-200">
                          <Clock className="w-3 h-3" />
                          <span>In review</span>
                        </span>
                      )}
                      {item.status === 'Awaiting applicant' && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-600 border border-slate-200">
                          <Clock className="w-3.5 h-3.5" />
                          <span>Awaiting applicant</span>
                        </span>
                      )}
                      {item.status === 'Needs review' && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
                          <AlertTriangle className="w-3 h-3" />
                          <span>Needs review</span>
                        </span>
                      )}
                      {item.status === 'Pre-check passed: ready to approve' && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-800 border border-emerald-200">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Pre-check passed: ready to approve</span>
                        </span>
                      )}
                      {item.status === 'Needs fix' && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
                          <AlertTriangle className="w-3 h-3" />
                          <span>Needs fix</span>
                        </span>
                      )}
                      {item.status === 'Cleared' && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-800 border border-emerald-200">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Cleared</span>
                        </span>
                      )}
                      {item.status === 'Rejected' && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-rose-50 text-rose-700 border border-rose-200">
                          <XCircle className="w-3 h-3" />
                          <span>Rejected</span>
                        </span>
                      )}
                    </td>

                    {/* Row Navigation Link */}
                    <td className="py-4 px-6 text-right">
                      <Link
                        href={`/review/${item.id}`}
                        className="inline-flex items-center justify-center w-7 h-7 rounded-lg text-slate-400 hover:text-[#075E57] hover:bg-teal-50 transition-colors"
                        title={`Open application ${item.id}`}
                      >
                        <ArrowUpRight className="w-4 h-4" />
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Table Pagination Footer */}
        <div className="p-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-slate-100 text-xs text-slate-500">
          <div>Showing {filteredItems.length} application{filteredItems.length === 1 ? '' : 's'}</div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 flex items-center gap-1 transition-colors text-xs font-medium"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Previous</span>
            </button>

            <span className="w-7 h-7 rounded-md bg-[#EDF6F4] text-[#075E57] font-semibold flex items-center justify-center">
              1
            </span>

            <span className="text-slate-400">
              of {Math.max(1, Math.ceil(filteredItems.length / 20))}
            </span>

            <button
              type="button"
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 flex items-center gap-1 transition-colors text-xs font-medium"
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Page Footer */}
      <div className="flex flex-col sm:flex-row items-center justify-between text-xs text-slate-400 pt-4 pb-8 gap-2">
        <span>AI reads. Rules check. Your team decides.</span>
      </div>

      {/* Create Invite Modal */}
      {isInviteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2 text-slate-900 font-semibold text-base">
                <UserPlus className="w-4 h-4 text-[#075E57]" />
                <span>Create Applicant Invite</span>
              </div>
              <button
                type="button"
                onClick={resetInviteForm}
                className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6">
              {inviteResult ? (
                <div className="space-y-4 text-center">
                  <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 mx-auto flex items-center justify-center">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>

                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      {inviteResult.businessName} Invite Created
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Share this unique onboarding link with {inviteResult.fullName}.
                    </p>
                  </div>

                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-left space-y-1.5">
                    <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                      Applicant Link
                    </span>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={inviteResult.link}
                        className="w-full text-xs font-mono bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700 select-all"
                      />
                      <button
                        type="button"
                        onClick={handleCopyLink}
                        className="px-3 py-1.5 rounded-lg bg-[#075E57] hover:bg-[#054843] text-white text-xs font-medium flex items-center gap-1.5 shrink-0 transition-colors"
                      >
                        {hasCopiedLink ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Copied!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="pt-2 flex items-center justify-between gap-3">
                    <a
                      href={inviteResult.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs text-[#075E57] hover:underline font-medium"
                    >
                      <span>Open link</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={resetInviteForm}
                      className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-medium"
                    >
                      Done
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleCreateInvite} className="space-y-4">
                  {inviteError && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>{inviteError}</span>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Business Fleet
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setInviteBusiness('wheelers')}
                        className={`py-2 px-3 rounded-xl border text-xs font-medium text-center transition-all ${
                          inviteBusiness === 'wheelers'
                            ? 'bg-[#075E57] text-white border-[#075E57]'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        Wheelers
                      </button>
                      <button
                        type="button"
                        onClick={() => setInviteBusiness('bux')}
                        className={`py-2 px-3 rounded-xl border text-xs font-medium text-center transition-all ${
                          inviteBusiness === 'bux'
                            ? 'bg-[#075E57] text-white border-[#075E57]'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        Bux
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Applicant Full Name
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Babatunde Balogun"
                      value={inviteFullName}
                      onChange={(e) => setInviteFullName(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#075E57]/20 focus:border-[#075E57]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      required
                      placeholder="e.g. +234 803 123 4567"
                      value={invitePhone}
                      onChange={(e) => setInvitePhone(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#075E57]/20 focus:border-[#075E57]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Vehicle Plate Number (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. LAG-402-AA"
                      value={invitePlate}
                      onChange={(e) => setInvitePlate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#075E57]/20 focus:border-[#075E57]"
                    />
                  </div>

                  <div className="pt-2 flex items-center justify-end gap-2.5">
                    <button
                      type="button"
                      onClick={resetInviteForm}
                      className="px-3.5 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-medium"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isCreatingInvite}
                      className="px-4 py-2 rounded-xl bg-[#075E57] hover:bg-[#054843] text-white text-xs font-semibold shadow-xs disabled:opacity-50 transition-colors"
                    >
                      {isCreatingInvite ? 'Generating...' : 'Generate Invite Link'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
