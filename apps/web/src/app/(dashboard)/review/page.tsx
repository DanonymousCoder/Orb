'use client';

import React, { useState } from 'react';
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
} from 'lucide-react';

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
  status: 'In review' | 'Needs review' | 'Needs fix' | 'Cleared' | 'Rejected';
}

const QUEUE_DATA: QueueItem[] = [
  {
    id: 'ORB-2026-0148',
    name: 'Adaeze Okafor',
    initials: 'AO',
    businessName: 'Okafor Mobility',
    plate: 'ABC-123DE',
    risk: 'High',
    flagsCount: 3,
    submittedDate: '20 Oct 2026',
    submittedTime: '10:04 WAT',
    status: 'In review',
  },
  {
    id: 'ORB-2026-0147',
    name: 'Musa Bello',
    initials: 'MB',
    businessName: 'Bello Transport',
    plate: 'KJA-482FG',
    risk: 'Medium',
    flagsCount: 1,
    submittedDate: '20 Oct 2026',
    submittedTime: '09:58 WAT',
    status: 'Needs review',
  },
  {
    id: 'ORB-2026-0146',
    name: 'Tolulope Adebayo',
    initials: 'TA',
    businessName: 'Tolu Logistics',
    plate: 'LND-721HJ',
    risk: 'Medium',
    flagsCount: 2,
    submittedDate: '20 Oct 2026',
    submittedTime: '09:46 WAT',
    status: 'Needs fix',
  },
  {
    id: 'ORB-2026-0145',
    name: 'Chinedu Nwosu',
    initials: 'CN',
    businessName: 'Nwosu Transit',
    plate: 'EKY-305KL',
    risk: 'Low',
    flagsCount: 0,
    submittedDate: '20 Oct 2026',
    submittedTime: '09:41 WAT',
    status: 'Cleared',
  },
  {
    id: 'ORB-2026-0144',
    name: 'Zainab Yusuf',
    initials: 'ZY',
    businessName: 'Yusuf Fleet',
    plate: 'APP-649MN',
    risk: 'High',
    flagsCount: 4,
    submittedDate: '20 Oct 2026',
    submittedTime: '09:32 WAT',
    status: 'Rejected',
  },
  {
    id: 'ORB-2026-0143',
    name: 'Emeka Obi',
    initials: 'EO',
    businessName: 'Obi Express',
    plate: 'AAA-218PQ',
    risk: 'Low',
    flagsCount: 0,
    submittedDate: '20 Oct 2026',
    submittedTime: '09:26 WAT',
    status: 'Cleared',
  },
  {
    id: 'ORB-2026-0142',
    name: 'Funmilayo Balogun',
    initials: 'FB',
    businessName: 'Balogun Rides',
    plate: 'FST-907RS',
    risk: 'Medium',
    flagsCount: 1,
    submittedDate: '20 Oct 2026',
    submittedTime: '09:18 WAT',
    status: 'Needs review',
  },
  {
    id: 'ORB-2026-0141',
    name: 'Ibrahim Sani',
    initials: 'IS',
    businessName: 'Sani Mobility',
    plate: 'SMK-534TU',
    risk: 'High',
    flagsCount: 2,
    submittedDate: '20 Oct 2026',
    submittedTime: '09:09 WAT',
    status: 'In review',
  },
];

export default function ApplicationReviewQueuePage() {
  const [activeTab, setActiveTab] = useState<'All' | 'Needs review' | 'Needs fix' | 'Cleared'>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredItems = QUEUE_DATA.filter((item) => {
    // Tab filter
    if (activeTab === 'Needs review') {
      if (item.status !== 'Needs review' && item.status !== 'In review') return false;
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
  });

  return (
    <div className="max-w-[1600px] mx-auto px-6 lg:px-8 py-8 space-y-6">
      {/* Page Title & Timezone Indicator */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">
            Application queue
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            The exceptions need you. Review flags and keep drivers moving.
          </p>
        </div>

        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
          <Calendar className="w-3.5 h-3.5 text-slate-400" />
          <span>20 Oct 2026 · WAT</span>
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
          <div className="text-3xl font-bold text-slate-900 tracking-tight">24</div>
          <div className="text-xs text-slate-400">Ready for a human decision</div>
        </div>

        {/* Metric 2 */}
        <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm flex flex-col justify-between h-[134px]">
          <div className="flex items-center justify-between text-slate-600">
            <span className="text-xs font-medium">Cleared automatically %</span>
            <ShieldCheck className="w-4 h-4 text-[#075E57]" />
          </div>
          <div className="text-3xl font-bold text-slate-900 tracking-tight">82%</div>
          <div className="text-xs text-slate-400">Of applications checked today</div>
        </div>

        {/* Metric 3 */}
        <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm flex flex-col justify-between h-[134px]">
          <div className="flex items-center justify-between text-slate-600">
            <span className="text-xs font-medium">Average review time</span>
            <Timer className="w-4 h-4 text-[#075E57]" />
          </div>
          <div className="text-3xl font-bold text-slate-900 tracking-tight">2m 18s</div>
          <div className="text-xs text-slate-400">Across completed reviews today</div>
        </div>

        {/* Metric 4 */}
        <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm flex flex-col justify-between h-[134px]">
          <div className="flex items-center justify-between text-slate-600">
            <span className="text-xs font-medium">Flagged today</span>
            <Flag className="w-4 h-4 text-[#075E57]" />
          </div>
          <div className="text-3xl font-bold text-slate-900 tracking-tight">27</div>
          <div className="text-xs text-slate-400">Applications with one or more flags</div>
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
              <span className="text-[11px] font-semibold">24</span>
            </button>

            <button
              onClick={() => setActiveTab('Needs fix')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                activeTab === 'Needs fix'
                  ? 'bg-[#EDF6F4] text-[#075E57]'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              Needs fix
            </button>

            <button
              onClick={() => setActiveTab('Cleared')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                activeTab === 'Cleared'
                  ? 'bg-[#EDF6F4] text-[#075E57]'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              Cleared
            </button>

            <button
              onClick={() => setActiveTab('All')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                activeTab === 'All'
                  ? 'bg-[#EDF6F4] text-[#075E57]'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              All
            </button>
          </div>

          {/* Search & Filters */}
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
              {filteredItems.map((item) => (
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
                    {item.status === 'Needs review' && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
                        <AlertTriangle className="w-3 h-3" />
                        <span>Needs review</span>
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
              ))}
            </tbody>
          </table>
        </div>

        {/* Table Pagination Footer */}
        <div className="p-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-slate-100 text-xs text-slate-500">
          <div>Showing 1–8 of 148 applications</div>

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

            <span className="text-slate-400">of 19</span>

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
        <span>Sample workspace · All applicants are fictional</span>
      </div>
    </div>
  );
}
