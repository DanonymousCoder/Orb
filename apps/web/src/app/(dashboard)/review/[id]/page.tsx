'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useParams, useSearchParams } from 'next/navigation';
import {
  ChevronLeft,
  ShieldAlert,
  Clock,
  Flag,
  Check,
  X,
  Send,
  Pencil,
  AlertTriangle,
  ZoomIn,
  ZoomOut,
  Maximize2,
  FileCheck2,
  Building2,
  Info,
  CheckCircle2,
  History,
  Eye,
  RefreshCw,
} from 'lucide-react';

function ApplicationDetailContent() {
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const id = (params?.id as string) || 'ORB-2026-0148';

  // State
  const [selectedDoc, setSelectedDoc] = useState<'Licence' | 'Hackney permit' | 'VIO certificate' | 'Vehicle papers' | 'Receipt'>('Hackney permit');
  const [showOcrHighlights, setShowOcrHighlights] = useState(true);
  const [zoomLevel, setZoomLevel] = useState(100);
  const [reviewNote, setReviewNote] = useState('');
  const [isFixModalOpen, setIsFixModalOpen] = useState(false);
  const [decisionRecorded, setDecisionRecorded] = useState<string | null>(null);

  useEffect(() => {
    if (searchParams?.get('fix') === 'true') {
      setIsFixModalOpen(true);
    }
  }, [searchParams]);

  // Editable fields state
  const [fields, setFields] = useState({
    name: 'Adaeze Okafor',
    plate: 'ABC-128DE',
    expiry: '01 Nov 2026',
    insurance: 'Valid',
  });
  const [editingField, setEditingField] = useState<string | null>(null);

  // Re-upload checklist in Request a Fix modal
  const [reuploadDocs, setReuploadDocs] = useState<{ [key: string]: boolean }>({
    'Licence': false,
    'Hackney permit': true,
    'VIO certificate': false,
    'Vehicle papers': false,
    'Receipt': true,
  });

  const selectedCount = Object.values(reuploadDocs).filter(Boolean).length;

  const toggleDocSelection = (doc: string) => {
    setReuploadDocs((prev) => ({
      ...prev,
      [doc]: !prev[doc],
    }));
  };

  const handleSendFixRequest = () => {
    setIsFixModalOpen(false);
    setDecisionRecorded('Fix requested');
    // Navigate to audit log
    router.push(`/review/${id}/audit`);
  };

  return (
    <div className="max-w-[1600px] mx-auto px-6 lg:px-8 py-6 space-y-5">
      {/* Top Breadcrumb & Applicant Profile Header */}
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
          <span className="font-mono text-slate-700">{id}</span>
        </div>

        {/* Profile Card Header */}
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

            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200">
              <Clock className="w-3.5 h-3.5" />
              <span>{decisionRecorded ? decisionRecorded : 'In review'}</span>
            </span>
          </div>
        </div>
      </div>

      {/* Warning Banner */}
      <div className="bg-[#FEF3C7]/40 border border-[#FDE68A] rounded-xl px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-amber-900 font-medium">
          <Flag className="w-4 h-4 text-amber-700 fill-amber-700 shrink-0" />
          <span className="font-bold">3 flags require review</span>
          <span className="text-amber-800/80 hidden sm:inline">Plate mismatch · Reused receipt · Near expiry</span>
        </div>
        <div className="text-amber-800/70 text-[11px]">
          Submitted 20 Oct 2026, 10:04 WAT · Reviewing: Chioma Eze
        </div>
      </div>

      {/* 3-Column Core Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Documents Preview (col-span-5) */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
          {/* Header & Tabs */}
          <div className="p-4 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900">Documents</h2>
            </div>
            <span className="text-xs text-slate-400">5 uploaded</span>
          </div>

          <div className="px-4 border-b border-slate-100 flex items-center gap-4 overflow-x-auto text-xs">
            {(['Licence', 'Hackney permit', 'VIO certificate', 'Vehicle papers', 'Receipt'] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setSelectedDoc(tab)}
                className={`py-2.5 font-medium border-b-2 transition-colors whitespace-nowrap ${
                  selectedDoc === tab
                    ? 'border-[#075E57] text-[#075E57]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          {/* Document Preview Canvas */}
          <div className="bg-[#F1F5F9] p-6 min-h-[460px] flex items-center justify-center relative overflow-hidden">
            {/* The Document Sheet */}
            <div
              className="bg-white rounded-lg shadow-sm border border-slate-200 p-6 w-full max-w-[360px] space-y-4 text-center transition-transform"
              style={{ transform: `scale(${zoomLevel / 100})` }}
            >
              {/* Document Crest */}
              <div className="space-y-1">
                <div className="w-10 h-10 mx-auto rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600">
                  <Building2 className="w-5 h-5 text-slate-700" />
                </div>
                <div className="text-[11px] font-bold text-slate-800 tracking-wider uppercase">
                  LAGOS STATE GOVERNMENT
                </div>
                <div className="text-[9px] text-slate-500 uppercase">
                  Motor Vehicle Administration Agency
                </div>
              </div>

              {/* Title & Doc Number */}
              <div className="border-t border-b border-slate-100 py-2">
                <div className="text-sm font-extrabold text-slate-900 tracking-wider">
                  HACKNEY PERMIT
                </div>
                <div className="text-[9px] font-mono text-slate-400">
                  Permit no. LAS / HK / 2026 / 08421
                </div>
              </div>

              {/* OCR Highlight 1: Name */}
              <div
                className={`p-2.5 rounded-lg text-left transition-all ${
                  showOcrHighlights
                    ? 'border-2 border-[#075E57] bg-[#EDF6F4]/30'
                    : 'border border-slate-100 bg-slate-50/50'
                }`}
              >
                {showOcrHighlights && (
                  <span className="block text-[8px] font-bold tracking-wider text-[#075E57] uppercase">
                    NAME · OCR REGION
                  </span>
                )}
                <span className="text-xs font-semibold text-slate-900">
                  {fields.name}
                </span>
              </div>

              {/* Middle Row: Plate Number (Mismatch) & Vehicle Class */}
              <div className="grid grid-cols-2 gap-2 text-left">
                <div
                  className={`p-2 rounded-lg transition-all ${
                    showOcrHighlights
                      ? 'border-2 border-rose-500 bg-rose-50/40'
                      : 'border border-slate-100 bg-slate-50/50'
                  }`}
                >
                  {showOcrHighlights && (
                    <span className="block text-[8px] font-bold tracking-wider text-rose-600 uppercase">
                      PLATE NUMBER · MISMATCH
                    </span>
                  )}
                  <span className="text-xs font-bold text-slate-900 font-mono">
                    {fields.plate}
                  </span>
                </div>

                <div className="p-2 rounded-lg border border-slate-100 bg-slate-50/50">
                  <span className="block text-[8px] text-slate-400 uppercase">
                    VEHICLE CLASS
                  </span>
                  <span className="text-xs font-medium text-slate-800">
                    Commercial
                  </span>
                </div>
              </div>

              {/* Bottom Row: Date Issued & Expiry Date (Warning) */}
              <div className="grid grid-cols-2 gap-2 text-left">
                <div className="p-2 rounded-lg border border-slate-100 bg-slate-50/50">
                  <span className="block text-[8px] text-slate-400 uppercase">
                    DATE ISSUED
                  </span>
                  <span className="text-xs font-medium text-slate-800">
                    02 Nov 2025
                  </span>
                </div>

                <div
                  className={`p-2 rounded-lg transition-all ${
                    showOcrHighlights
                      ? 'border-2 border-amber-500 bg-amber-50/40'
                      : 'border border-slate-100 bg-slate-50/50'
                  }`}
                >
                  {showOcrHighlights && (
                    <span className="block text-[8px] font-bold tracking-wider text-amber-700 uppercase">
                      EXPIRY DATE · 12 DAYS LEFT
                    </span>
                  )}
                  <span className="text-xs font-bold text-slate-900 font-mono">
                    {fields.expiry}
                  </span>
                </div>
              </div>

              {/* Signatures & Footer */}
              <div className="pt-2 flex items-center justify-between text-[8px] text-slate-400 border-t border-slate-100">
                <span>Authorised signature</span>
                <span className="uppercase tracking-widest text-[7px] text-slate-300">
                  ILLUSTRATIVE DOCUMENT
                </span>
              </div>
            </div>
          </div>

          {/* Canvas Bottom Toolbar */}
          <div className="p-3 bg-white border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showOcrHighlights}
                onChange={(e) => setShowOcrHighlights(e.target.checked)}
                className="w-3.5 h-3.5 text-[#075E57] rounded border-slate-300 focus:ring-[#075E57]"
              />
              <span className="text-xs text-slate-600">Highlighted fields read by AI</span>
            </label>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setZoomLevel((z) => Math.max(70, z - 10))}
                className="w-6 h-6 rounded flex items-center justify-center text-slate-500 hover:bg-slate-100"
                title="Zoom out"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] font-mono text-slate-500 w-10 text-center">
                {zoomLevel}%
              </span>
              <button
                type="button"
                onClick={() => setZoomLevel((z) => Math.min(150, z + 10))}
                className="w-6 h-6 rounded flex items-center justify-center text-slate-500 hover:bg-slate-100"
                title="Zoom in"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoomLevel(100)}
                className="w-6 h-6 rounded flex items-center justify-center text-slate-500 hover:bg-slate-100 ml-1"
                title="Reset zoom"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Middle Column: Extracted Fields (col-span-3) */}
        <div className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4 flex flex-col justify-between">
          <div className="space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Extracted fields</h2>
              <p className="text-xs text-slate-400">AI-extracted · Editable</p>
            </div>

            {/* Field 1: Name */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700">Name</span>
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                  <Check className="w-2.5 h-2.5" />
                  <span>High</span>
                </span>
              </div>
              <div className="relative">
                <input
                  type="text"
                  value={fields.name}
                  onChange={(e) => setFields({ ...fields, name: e.target.value })}
                  disabled={editingField !== 'name'}
                  className={`w-full h-10 px-3 pr-8 rounded-lg text-xs font-medium border text-slate-900 transition-colors ${
                    editingField === 'name'
                      ? 'border-[#075E57] bg-white ring-1 ring-[#075E57]'
                      : 'border-slate-200 bg-slate-50/50'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setEditingField(editingField === 'name' ? null : 'name')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <Pencil className="w-3 h-3" />
                </button>
              </div>
              <p className="text-[11px] text-slate-400">Matches all uploaded documents</p>
            </div>

            {/* Field 2: Plate Number */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700">Plate number</span>
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                  <AlertTriangle className="w-2.5 h-2.5" />
                  <span>Medium</span>
                </span>
              </div>
              <div className="relative">
                <input
                  type="text"
                  value={fields.plate}
                  onChange={(e) => setFields({ ...fields, plate: e.target.value })}
                  disabled={editingField !== 'plate'}
                  className={`w-full h-10 px-3 pr-8 rounded-lg text-xs font-mono font-bold border transition-colors ${
                    editingField === 'plate'
                      ? 'border-[#075E57] bg-white ring-1 ring-[#075E57] text-slate-900'
                      : 'border-rose-300 bg-rose-50/30 text-rose-800'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setEditingField(editingField === 'plate' ? null : 'plate')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <Pencil className="w-3 h-3" />
                </button>
              </div>
              <p className="text-[11px] text-rose-600 font-medium">Vehicle papers show ABC-123DE</p>
            </div>

            {/* Field 3: Expiry Date */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700">Expiry date</span>
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                  <Check className="w-2.5 h-2.5" />
                  <span>High</span>
                </span>
              </div>
              <div className="relative">
                <input
                  type="text"
                  value={fields.expiry}
                  onChange={(e) => setFields({ ...fields, expiry: e.target.value })}
                  disabled={editingField !== 'expiry'}
                  className={`w-full h-10 px-3 pr-8 rounded-lg text-xs font-mono border text-slate-900 transition-colors ${
                    editingField === 'expiry'
                      ? 'border-[#075E57] bg-white ring-1 ring-[#075E57]'
                      : 'border-slate-200 bg-slate-50/50'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setEditingField(editingField === 'expiry' ? null : 'expiry')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <Pencil className="w-3 h-3" />
                </button>
              </div>
              <p className="text-[11px] text-slate-400">Hackney permit · Expires in 12 days</p>
            </div>

            {/* Field 4: Insurance */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700">Insurance</span>
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                  <Check className="w-2.5 h-2.5" />
                  <span>High</span>
                </span>
              </div>
              <div className="relative">
                <input
                  type="text"
                  value={fields.insurance}
                  onChange={(e) => setFields({ ...fields, insurance: e.target.value })}
                  disabled={editingField !== 'insurance'}
                  className={`w-full h-10 px-3 pr-8 rounded-lg text-xs font-medium border text-slate-900 transition-colors ${
                    editingField === 'insurance'
                      ? 'border-[#075E57] bg-white ring-1 ring-[#075E57]'
                      : 'border-slate-200 bg-slate-50/50'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setEditingField(editingField === 'insurance' ? null : 'insurance')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <Pencil className="w-3 h-3" />
                </button>
              </div>
              <p className="text-[11px] text-slate-400">Vehicle papers · Valid until 18 Mar 2027</p>
            </div>
          </div>

          {/* Confidence Note */}
          <div className="pt-3 border-t border-slate-100 flex items-start gap-1.5 text-[11px] text-slate-400">
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-400" />
            <span>Confidence describes the read, not whether a document passes checks.</span>
          </div>
        </div>

        {/* Right Column: Checks & Flags (col-span-4) */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Checks & flags</h2>
            <span className="text-xs text-slate-400">2 fail · 1 warning · 2 pass</span>
          </div>

          <div className="space-y-3">
            {/* Check 1: FAIL Plate mismatch */}
            <div className="p-3.5 rounded-xl bg-[#FEF2F2]/60 border border-rose-200 space-y-1">
              <div className="flex items-center gap-1.5 text-rose-700 text-xs font-bold">
                <X className="w-3.5 h-3.5" />
                <span>FAIL</span>
              </div>
              <h3 className="text-xs font-semibold text-slate-900">
                Plate number differs between hackney permit and vehicle papers
              </h3>
              <p className="text-[11px] text-slate-500">
                Hackney: ABC-128DE · Vehicle papers: ABC-123DE.
              </p>
            </div>

            {/* Check 2: FAIL Reused image */}
            <div className="p-3.5 rounded-xl bg-[#FEF2F2]/60 border border-rose-200 space-y-1">
              <div className="flex items-center gap-1.5 text-rose-700 text-xs font-bold">
                <X className="w-3.5 h-3.5" />
                <span>FAIL</span>
              </div>
              <h3 className="text-xs font-semibold text-slate-900">
                Receipt image matches one used by another applicant
              </h3>
              <p className="text-[11px] text-slate-500">
                An identical receipt appears on ORB-2026-0091. Request an original receipt for this application.
              </p>
            </div>

            {/* Check 3: WARNING Near expiry */}
            <div className="p-3.5 rounded-xl bg-[#FEF3C7]/50 border border-amber-200 space-y-1">
              <div className="flex items-center gap-1.5 text-amber-800 text-xs font-bold">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                <span>WARNING</span>
              </div>
              <h3 className="text-xs font-semibold text-slate-900">
                Hackney permit expires in 12 days
              </h3>
              <p className="text-[11px] text-slate-500">
                Expires 01 Nov 2026. Ask for a current permit and remind the driver to renew before expiry.
              </p>
            </div>

            {/* Check 4: PASS Name consistency */}
            <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1">
              <div className="flex items-center gap-1.5 text-emerald-700 text-xs font-bold">
                <Check className="w-3.5 h-3.5" />
                <span>PASS</span>
              </div>
              <h3 className="text-xs font-semibold text-slate-900">
                Name matches across documents
              </h3>
              <p className="text-[11px] text-slate-500">
                Adaeze Okafor is consistent across all five documents.
              </p>
            </div>

            {/* Check 5: PASS Prembly check */}
            <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1">
              <div className="flex items-center gap-1.5 text-emerald-700 text-xs font-bold">
                <Check className="w-3.5 h-3.5" />
                <span>PASS · SOURCE: PREMBLY</span>
              </div>
              <h3 className="text-xs font-semibold text-slate-900">
                Driver&apos;s licence verified by Prembly
              </h3>
              <p className="text-[11px] text-slate-500">
                Recorded check result · 20 Oct 2026, 10:05 WAT
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Sticky Bottom Review Decision Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Left Review Note Input */}
          <div className="flex-1 max-w-2xl space-y-1.5">
            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-slate-700">Review note</label>
              <span className="text-[10px] font-medium text-rose-700 bg-rose-50 border border-rose-200 px-1.5 py-0.2 rounded">
                * Required when rejecting
              </span>
            </div>
            <input
              type="text"
              value={reviewNote}
              onChange={(e) => setReviewNote(e.target.value)}
              placeholder="Add a reason for your decision..."
              className="w-full h-10 px-3.5 rounded-xl border border-slate-200 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-[#075E57] focus:border-[#075E57]"
            />
          </div>

          {/* Right Action Buttons */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <span className="text-xs text-slate-500">
              3 flags need your attention before a decision.
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setDecisionRecorded('Cleared');
                  router.push(`/review/${id}/audit`);
                }}
                className="h-10 px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium flex items-center gap-1.5 transition-colors"
              >
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span>Approve</span>
              </button>

              <button
                type="button"
                onClick={() => setIsFixModalOpen(true)}
                className="h-10 px-4 rounded-xl bg-[#075E57] hover:bg-[#054843] text-white text-xs font-medium flex items-center gap-1.5 transition-colors shadow-sm"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Request a fix</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!reviewNote.trim()) {
                    alert('Please provide a reason in the review note before rejecting.');
                    return;
                  }
                  setDecisionRecorded('Rejected');
                  router.push(`/review/${id}/audit`);
                }}
                className="h-10 px-4 rounded-xl border border-rose-200 hover:bg-rose-50 text-rose-700 text-xs font-medium flex items-center gap-1.5 transition-colors"
              >
                <X className="w-3.5 h-3.5" />
                <span>Reject</span>
              </button>
            </div>
          </div>
        </div>

        {/* Sub-bar footer */}
        <div className="flex items-center justify-between text-[11px] text-slate-400 pt-2 border-t border-slate-100">
          <span>Every decision is recorded with your name and timestamp.</span>
          <Link
            href={`/review/${id}/audit`}
            className="flex items-center gap-1 text-slate-600 hover:text-[#075E57] transition-colors font-medium"
          >
            <History className="w-3.5 h-3.5" />
            <span>View application audit log</span>
          </Link>
        </div>
      </div>

      {/* Screen 4: Request a Fix Confirmation Modal */}
      {isFixModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="p-6 border-b border-slate-100 flex items-start justify-between">
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-[#ECFDF5] text-[#075E57] flex items-center justify-center shrink-0">
                  <FileCheck2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-slate-900">Request a fix</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Ask Adaeze Okafor to correct these documents. This is not a rejection.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsFixModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 w-8 h-8 rounded-lg flex items-center justify-center transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body: 2 Columns */}
            <div className="p-6 grid grid-cols-1 md:grid-cols-12 gap-6 bg-slate-50/50">
              {/* Left Column: Documents to Re-upload */}
              <div className="md:col-span-5 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-900">Documents to re-upload</span>
                  <span className="text-slate-500">{selectedCount} of 5 selected</span>
                </div>

                <div className="space-y-2">
                  {[
                    { id: 'Licence', label: 'Licence' },
                    { id: 'Hackney permit', label: 'Hackney permit' },
                    { id: 'VIO certificate', label: 'VIO certificate' },
                    { id: 'Vehicle papers', label: 'Vehicle papers' },
                    { id: 'Receipt', label: 'Receipt' },
                  ].map((doc) => {
                    const isChecked = reuploadDocs[doc.id];
                    return (
                      <div
                        key={doc.id}
                        onClick={() => toggleDocSelection(doc.id)}
                        className={`p-3 rounded-xl border transition-all cursor-pointer select-none flex items-start gap-3 ${
                          isChecked
                            ? 'bg-[#EDF6F4]/40 border-[#075E57] shadow-sm'
                            : 'bg-white border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {}}
                          className="mt-0.5 w-4 h-4 text-[#075E57] rounded border-slate-300 focus:ring-[#075E57]"
                        />
                        <div className="space-y-0.5">
                          <span className="text-xs font-semibold text-slate-900 block">
                            {doc.label}
                          </span>
                          <span className="text-[11px] block">
                            {isChecked ? (
                              <span className="text-[#075E57] font-medium flex items-center gap-1">
                                <RefreshCw className="w-2.5 h-2.5" />
                                <span>Selected for re-upload</span>
                              </span>
                            ) : (
                              <span className="text-slate-400 flex items-center gap-1">
                                <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600" />
                                <span>Accepted · No re-upload needed</span>
                              </span>
                            )}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right Column: Live Message Preview */}
              <div className="md:col-span-7 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-900">Message preview</span>
                  <span className="text-slate-400 flex items-center gap-1">
                    <Eye className="w-3.5 h-3.5" />
                    <span>What the driver will see</span>
                  </span>
                </div>

                {/* Message Container Card */}
                <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm text-xs text-slate-700 space-y-3 leading-relaxed">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-slate-700 uppercase">
                    <Building2 className="w-3.5 h-3.5 text-slate-500" />
                    <span>WHEELERS LAGOS</span>
                  </div>

                  <h4 className="text-sm font-bold text-slate-900">
                    A couple of documents need a fix
                  </h4>

                  <p>Hi Adaeze,</p>

                  <p>
                    Thanks for sending your documents. Please re-upload the following so we can
                    continue reviewing application {id}:
                  </p>

                  <div className="space-y-2 bg-slate-50 p-3 rounded-xl border border-slate-100">
                    {reuploadDocs['Hackney permit'] && (
                      <p>
                        <span className="font-semibold text-slate-900">1. Hackney permit</span> — Please send a clear, current permit showing plate ABC-123DE, matching your vehicle papers. The permit you sent shows ABC-128DE.
                      </p>
                    )}
                    {reuploadDocs['Receipt'] && (
                      <p>
                        <span className="font-semibold text-slate-900">2. Receipt</span> — Please send an original receipt belonging to this application. The image uploaded matches a receipt on another application.
                      </p>
                    )}
                    {reuploadDocs['Licence'] && (
                      <p>
                        <span className="font-semibold text-slate-900">3. Licence</span> — Please upload a clear photo of your driver licence.
                      </p>
                    )}
                    {reuploadDocs['VIO certificate'] && (
                      <p>
                        <span className="font-semibold text-slate-900">4. VIO certificate</span> — Please re-upload a valid VIO certificate.
                      </p>
                    )}
                    {reuploadDocs['Vehicle papers'] && (
                      <p>
                        <span className="font-semibold text-slate-900">5. Vehicle papers</span> — Please provide vehicle papers matching your plate number.
                      </p>
                    )}
                  </div>

                  <p className="text-slate-500">
                    Your permit expires on 01 Nov 2026, in 12 days. Please remember to renew it before it expires.
                  </p>

                  <p className="text-slate-500">
                    Your other documents are accepted. Thank you for helping us complete your review.
                  </p>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 px-6 bg-white border-t border-slate-100 flex items-center justify-between text-xs">
              <div className="flex items-center gap-1.5 text-slate-500">
                <Info className="w-3.5 h-3.5 text-slate-400" />
                <span>Status will change to Fix requested.</span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsFixModalOpen(false)}
                  className="h-10 px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium transition-colors"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={handleSendFixRequest}
                  className="h-10 px-5 rounded-xl bg-[#075E57] hover:bg-[#054843] text-white font-medium flex items-center gap-1.5 transition-colors shadow-sm"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send fix request</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ApplicationDetailPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-slate-500 text-sm">Loading application...</div>}>
      <ApplicationDetailContent />
    </Suspense>
  );
}

