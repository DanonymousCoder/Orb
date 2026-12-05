'use client';

import React, { useState, useEffect, Suspense, useCallback } from 'react';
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
  RefreshCw,
  Copy,
} from 'lucide-react';
import { orbApiClient } from '@/lib/api-client';
import { staffAccess, type Application, type CheckResult, type DocumentType } from '@orb/shared';
import { formatDate, formatDateTime } from '@/lib/format';
import { getStaffSession, StaffUser } from '@/lib/auth';

const DOC_TYPE_LABELS: Record<string, string> = {
  hackney_permit: 'Hackney permit',
  vio_certificate: 'VIO certificate',
  drivers_licence: "Driver's licence",
  vehicle_papers: 'Vehicle papers',
  proof_of_ownership: 'Proof of ownership',
  receipt: 'Receipt',
  selfie: 'Selfie',
  national_id: 'National ID',
};

function ApplicationDetailContent() {
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const id = (params?.id as string) || '';

  // Auth & API State
  const [staff, setStaff] = useState<StaffUser | null>(null);
  const [appData, setAppData] = useState<Application | null>(null);
  const [isLoadingApp, setIsLoadingApp] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isStubMode, setIsStubMode] = useState(false);
  const [isSubmittingDecision, setIsSubmittingDecision] = useState(false);

  useEffect(() => {
    setStaff(getStaffSession());
  }, []);

  // State
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [imageError, setImageError] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(100);
  const [reviewNote, setReviewNote] = useState('');
  const [isFixModalOpen, setIsFixModalOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  // Draft fix message state
  const [draftMessage, setDraftMessage] = useState<string>('');
  const [draftSource, setDraftSource] = useState<'ai' | 'template' | null>(null);
  const [isDrafting, setIsDrafting] = useState<boolean>(false);
  const [isCopied, setIsCopied] = useState<boolean>(false);

  const loadDraftFixMessage = useCallback(async () => {
    setIsDrafting(true);
    try {
      const res = await orbApiClient.draftFixMessage(id);
      setDraftMessage(res.message);
      setDraftSource(res.source);
    } catch {
      const firstName = appData?.applicant?.fullName?.split(' ')[0] || 'driver';
      setDraftMessage(
        `Hi ${firstName},\n\nThanks for sending your documents. Please re-upload clear, valid copies of the requested items so we can complete your review.\n\nThank you!`,
      );
      setDraftSource('template');
    } finally {
      setIsDrafting(false);
    }
  }, [id, appData?.applicant?.fullName]);

  useEffect(() => {
    if (searchParams?.get('fix') === 'true') {
      setIsFixModalOpen(true);
    }
  }, [searchParams]);

  useEffect(() => {
    if (isFixModalOpen && !draftMessage) {
      loadDraftFixMessage();
    }
  }, [isFixModalOpen, draftMessage, loadDraftFixMessage]);

  useEffect(() => {
    if (!isFixModalOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setIsFixModalOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFixModalOpen]);

  // Editable fields state
  const [fieldEdits, setFieldEdits] = useState<Record<string, string>>({});
  const [editingField, setEditingField] = useState<string | null>(null);
  const [isSavingFields, setIsSavingFields] = useState(false);

  // Re-upload checklist in Request a Fix modal
  const [reuploadDocs, setReuploadDocs] = useState<Partial<Record<DocumentType, boolean>>>({});

  const selectedTypes = (Object.keys(reuploadDocs) as DocumentType[]).filter((k) => reuploadDocs[k]);
  const selectedCount = selectedTypes.length;

  const toggleDocSelection = (type: DocumentType) => {
    setReuploadDocs((prev) => ({ ...prev, [type]: !prev[type] }));
  };

  // Fetch live application
  const fetchApplication = useCallback(async () => {
    setIsLoadingApp(true);
    setError(null);
    try {
      const [app, health] = await Promise.all([
        orbApiClient.getApplication(id),
        orbApiClient.getHealth().catch(() => ({ status: 'ok', apiMode: 'stub' })),
      ]);
      if (health && health.apiMode === 'stub') {
        setIsStubMode(true);
      }
      if (app) {
        setAppData(app);
        // Record REVIEW_OPENED audit event the first time a signed-in reviewer opens this detail page
        orbApiClient.recordReviewOpened(id).catch(() => {});
        if (app.documents && app.documents.length > 0) {
          setSelectedDocId((prev) => prev || app.documents[0].id);
        }
      } else {
        throw new Error(`Application "${id}" not found`);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to load application details';
      setError(msg);
      setAppData(null);
    } finally {
      setIsLoadingApp(false);
    }
  }, [id]);

  useEffect(() => {
    fetchApplication();
  }, [fetchApplication]);

  const reviewerName = staff?.name || 'Staff Reviewer';

  // Decision actions. Success is shown only after the API confirms it.
  const recordDecision = async (
    decision: 'cleared' | 'needs_fix' | 'rejected',
    note: string,
    requested?: DocumentType[],
  ) => {
    setIsSubmittingDecision(true);
    setActionError(null);
    try {
      await orbApiClient.submitDecision(id, decision, note, requested);
      router.push(`/review/${id}/audit`);
    } catch (err) {
      setActionError(
        `The decision was not saved: ${err instanceof Error ? err.message : 'request failed'}`,
      );
      setIsSubmittingDecision(false);
    }
  };

  const handleApprove = () => recordDecision('cleared', reviewNote || 'Approved by staff reviewer');

  const handleReject = () => {
    if (!reviewNote.trim()) {
      setActionError('Add a reason in the review note before rejecting.');
      return;
    }
    return recordDecision('rejected', reviewNote);
  };

  const handleSendFixRequest = () => {
    const note = draftMessage.trim() || reviewNote.trim();
    if (!note && selectedTypes.length === 0) {
      setActionError('Write a message or choose a document to re-upload.');
      return;
    }
    return recordDecision('needs_fix', note, selectedTypes);
  };

  const handleRenewLink = async () => {
    setActionError(null);
    try {
      const res = await orbApiClient.renewLink(id);
      setAppData(res.application);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'The link could not be renewed');
    }
  };

  const handleSaveFields = async (documentId: string) => {
    const prefix = `${documentId}:`;
    const fields = Object.entries(fieldEdits)
      .filter(([key]) => key.startsWith(prefix))
      .map(([key, value]) => ({ name: key.slice(prefix.length), value }));
    setIsSavingFields(true);
    setActionError(null);
    try {
      const res = await orbApiClient.saveFields(id, documentId, fields);
      setAppData(res.application);
      setFieldEdits((prev) =>
        Object.fromEntries(Object.entries(prev).filter(([key]) => !key.startsWith(prefix))),
      );
      setEditingField(null);
      // Checks changed, so any earlier draft message is out of date
      setDraftMessage('');
    } catch (err) {
      setActionError(
        `Field changes were not saved: ${err instanceof Error ? err.message : 'request failed'}`,
      );
    } finally {
      setIsSavingFields(false);
    }
  };

  // Compute initials and flags
  const applicantName = appData?.applicant?.fullName || '—';
  const nameParts = applicantName === '—' ? [] : applicantName.split(/\s+/);
  const initials =
    nameParts.length >= 2
      ? `${nameParts[0][0]}${nameParts[1][0]}`.toUpperCase()
      : nameParts[0]?.[0]?.toUpperCase() || '—';
  const vehiclePlate = appData?.applicant?.vehiclePlateNumber || '—';
  const businessIdName = appData?.businessId === 'bux' ? 'Bux' : 'Wheelers';

  const currentDoc =
    appData?.documents.find((d) => d.id === selectedDocId) ||
    appData?.documents[0] ||
    null;

  const status = appData?.status;
  // The API enforces this; the page only avoids offering actions that would be refused
  const readOnly = staffAccess(staff?.role) === 'read';
  const awaitingDecision = status === 'in_review' || status === 'precheck_passed';
  const isUnderReview = awaitingDecision && !readOnly;
  const canReject = !readOnly && (awaitingDecision || status === 'needs_fix');
  const linkInUse = status === 'draft' || status === 'submitted' || status === 'needs_fix';
  const hasUnsavedEdits = Object.keys(fieldEdits).length > 0;
  const statusLabel = {
    draft: 'Awaiting applicant',
    submitted: 'Awaiting applicant',
    in_review: 'In review',
    precheck_passed: 'Pre-check passed: ready to approve',
    needs_fix: 'Fix requested',
    cleared: 'Cleared',
    rejected: 'Rejected',
  }[status ?? 'draft'];

  // Compute check results from real application only
  const checks: CheckResult[] = appData?.checkResults || [];

  const failCount = checks.filter((c) => c.status === 'fail').length;
  const warnCount = checks.filter((c) => c.status === 'warning').length;
  const passCount = checks.filter((c) => c.status === 'pass').length;
  const totalFlags = failCount + warnCount;

  if (isLoadingApp) {
    return (
      <div className="max-w-[1600px] mx-auto px-6 lg:px-8 py-16 flex flex-col items-center justify-center text-slate-500">
        <RefreshCw className="w-6 h-6 animate-spin text-[#075E57] mb-3" />
        <p className="text-sm font-medium">Loading application {id}...</p>
      </div>
    );
  }

  if (error && !appData) {
    return (
      <div className="max-w-[1600px] mx-auto px-6 lg:px-8 py-6 space-y-5">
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

        <div className="p-6 rounded-2xl bg-rose-50 border border-rose-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-6 h-6 text-rose-600 shrink-0" />
            <div>
              <h3 className="text-sm font-semibold text-rose-900">Failed to load application</h3>
              <p className="text-xs text-rose-700 mt-0.5">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={fetchApplication}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Retry</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[1600px] mx-auto px-6 lg:px-8 py-6 space-y-5">
      {/* Demo data banner */}
      {isStubMode && (
        <div className="flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm font-medium">
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-amber-200 text-amber-900 tracking-wide uppercase">
            Demo data
          </span>
          <span>The API is operating in stub mode. Displaying demo record.</span>
        </div>
      )}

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
              {initials}
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                {applicantName}
              </h1>
              <p className="text-xs text-slate-500 font-mono mt-0.5">
                {id} · {businessIdName} · {vehiclePlate}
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

            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium bg-blue-50 text-blue-700 border border-blue-200">
              <Clock className="w-3.5 h-3.5" />
              <span>{statusLabel}</span>
            </span>
          </div>
        </div>
      </div>

      {readOnly && (
        <p className="px-4 py-3 rounded-xl bg-slate-100 text-xs text-slate-600">
          Your role can view this application but not change it.
        </p>
      )}

      {actionError && (
        <div role="alert" className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {linkInUse && appData && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-white border border-slate-200 text-xs text-slate-600">
          <span>
            Waiting for the applicant. Their link expires {formatDateTime(appData.tokenExpiresAt)} WAT.
          </span>
          <button
            type="button"
            onClick={handleRenewLink}
            hidden={readOnly}
            className="h-8 px-3 rounded-lg border border-slate-200 hover:bg-slate-50 font-semibold text-slate-700"
          >
            Renew link for 7 days
          </button>
        </div>
      )}

      {/* Status / Warning Banner */}
      {checks.length === 0 ? null : totalFlags > 0 ? (
        <div className="bg-[#FEF3C7]/40 border border-[#FDE68A] rounded-xl px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-amber-900 font-medium">
            <Flag className="w-4 h-4 text-amber-700 fill-amber-700 shrink-0" />
            <span className="font-bold">{totalFlags} {totalFlags === 1 ? 'flag requires' : 'flags require'} review</span>
            <span className="text-amber-800/80 hidden sm:inline">
              {checks.filter((c) => c.status !== 'pass').map((c) => c.label).slice(0, 3).join(' · ')}
            </span>
          </div>
          <div className="text-amber-800/70 text-[11px]">
            Created {formatDate(appData?.createdAt)} · Reviewing: {reviewerName}
          </div>
        </div>
      ) : (
        <div className="bg-[#ECFDF5] border border-emerald-200 rounded-xl px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-emerald-900 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span className="font-bold">Pre-check passed: ready to approve</span>
            <span className="text-emerald-800/80 hidden sm:inline">
              All automated checks passed cleanly. Sign-in staff review decision required to clear.
            </span>
          </div>
          <div className="text-emerald-800/70 text-[11px]">
            Created {formatDate(appData?.createdAt)} · Reviewing: {reviewerName}
          </div>
        </div>
      )}

      {/* 3-Column Core Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Documents Preview (col-span-5) */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden flex flex-col">
          {/* Header & Tabs */}
          <div className="p-4 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900">Documents</h2>
            </div>
            <span className="text-xs text-slate-400">
              {appData?.documents?.length || 0} uploaded
            </span>
          </div>

          <div className="px-4 border-b border-slate-100 flex items-center gap-4 overflow-x-auto text-xs">
            {appData?.documents && appData.documents.length > 0 ? (
              appData.documents.map((doc) => {
                const label = DOC_TYPE_LABELS[doc.type] || doc.fileName || doc.type;
                const isSelected = (selectedDocId || appData.documents[0].id) === doc.id;
                return (
                  <button
                    key={doc.id}
                    onClick={() => {
                      setSelectedDocId(doc.id);
                      setImageError(false);
                    }}
                    className={`py-2.5 font-medium border-b-2 transition-colors whitespace-nowrap ${
                      isSelected
                        ? 'border-[#075E57] text-[#075E57]'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {label}
                  </button>
                );
              })
            ) : (
              <span className="py-2.5 text-slate-400">No documents</span>
            )}
          </div>

          {/* Document Preview Canvas */}
          <div className="bg-[#F1F5F9] p-6 min-h-[460px] flex items-center justify-center relative overflow-hidden">
            {currentDoc ? (
              imageError ? (
                <div className="flex flex-col items-center justify-center p-8 text-center text-slate-400 space-y-2">
                  <AlertTriangle className="w-10 h-10 text-slate-300" />
                  <p className="text-sm font-semibold text-slate-700">Image unavailable</p>
                  <p className="text-xs text-slate-400 max-w-xs">
                    Unable to load preview for {DOC_TYPE_LABELS[currentDoc.type] || currentDoc.fileName}.
                    {currentDoc.mimeType === 'image/heic' &&
                      ' Most browsers cannot display HEIC photos.'}
                  </p>
                  <a
                    href={`/api/applications/${id}/documents/${currentDoc.id}/file`}
                    download={currentDoc.fileName}
                    className="text-xs font-semibold text-[#075E57] underline"
                  >
                    Download original file
                  </a>
                </div>
              ) : (
                <div className="w-full flex items-center justify-center overflow-auto max-h-[560px]">
                  <img
                    src={`/api/applications/${id}/documents/${currentDoc.id}/file`}
                    alt={DOC_TYPE_LABELS[currentDoc.type] || currentDoc.fileName}
                    onError={() => setImageError(true)}
                    className="max-h-[500px] w-auto max-w-full object-contain rounded-lg shadow-sm border border-slate-200 transition-transform origin-center select-none"
                    style={{ transform: `scale(${zoomLevel / 100})` }}
                  />
                </div>
              )
            ) : (
              <div className="flex flex-col items-center justify-center p-8 text-center text-slate-400 space-y-2">
                <AlertTriangle className="w-10 h-10 text-slate-300" />
                <p className="text-sm font-semibold text-slate-700">Image unavailable</p>
                <p className="text-xs text-slate-400">No documents uploaded for this application.</p>
              </div>
            )}
          </div>

          {/* Canvas Bottom Toolbar */}
          <div className="p-3 bg-white border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
            <span className="text-[11px] text-slate-400 font-mono truncate max-w-[200px]">
              {currentDoc ? (DOC_TYPE_LABELS[currentDoc.type] || currentDoc.fileName) : 'No document selected'}
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setZoomLevel((z) => Math.max(50, z - 10))}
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
                onClick={() => setZoomLevel((z) => Math.min(250, z + 10))}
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
              <p className="text-xs text-slate-400">
                {currentDoc ? `${DOC_TYPE_LABELS[currentDoc.type] || currentDoc.fileName} · Editable` : 'AI-extracted · Editable'}
              </p>
            </div>

            {currentDoc?.extractedFields && currentDoc.extractedFields.length > 0 ? (
              currentDoc.extractedFields.map((field) => {
                const fieldKey = `${currentDoc.id}:${field.name}`;
                const currentValue = fieldEdits[fieldKey] !== undefined ? fieldEdits[fieldKey] : field.value;
                const isEditing = editingField === fieldKey;
                const isHigh = field.confidence >= 0.85;
                const isMed = field.confidence >= 0.7 && field.confidence < 0.85;

                return (
                  <div key={field.name} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700 capitalize">
                        {field.name.replace(/_/g, ' ')}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                          isHigh
                            ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                            : isMed
                              ? 'text-amber-800 bg-amber-50 border-amber-200'
                              : 'text-rose-700 bg-rose-50 border-rose-200'
                        }`}
                      >
                        {isHigh && <Check className="w-2.5 h-2.5" />}
                        {isMed && <AlertTriangle className="w-2.5 h-2.5" />}
                        {!isHigh && !isMed && <X className="w-2.5 h-2.5" />}
                        <span>
                          {isHigh ? 'High' : isMed ? 'Medium' : 'Low'} ({Math.round(field.confidence * 100)}%)
                        </span>
                      </span>
                    </div>
                    <div className="relative">
                      <input
                        type="text"
                        aria-label={field.name.replace(/_/g, ' ')}
                        value={currentValue}
                        onChange={(e) =>
                          setFieldEdits((prev) => ({ ...prev, [fieldKey]: e.target.value }))
                        }
                        disabled={!isEditing}
                        className={`w-full h-10 px-3 pr-8 rounded-lg text-xs font-medium border text-slate-900 transition-colors ${
                          isEditing
                            ? 'border-[#075E57] bg-white ring-1 ring-[#075E57]'
                            : 'border-slate-200 bg-slate-50/50'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setEditingField(isEditing ? null : fieldKey)}
                        disabled={!isUnderReview}
                        aria-label={`Edit ${field.name.replace(/_/g, ' ')}`}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="py-8 text-center text-xs text-slate-400">
                No extracted fields available for this document.
              </div>
            )}
          </div>

          {currentDoc &&
            Object.keys(fieldEdits).some((key) => key.startsWith(`${currentDoc.id}:`)) && (
              <button
                type="button"
                onClick={() => handleSaveFields(currentDoc.id)}
                disabled={isSavingFields}
                className="h-10 rounded-xl bg-[#075E57] hover:bg-[#054843] text-white text-xs font-semibold disabled:opacity-50"
              >
                {isSavingFields ? 'Saving...' : 'Save changes and re-run checks'}
              </button>
            )}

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
            <span className="text-xs text-slate-400">
              {failCount} fail · {warnCount} warning · {passCount} pass
            </span>
          </div>

          <div className="space-y-3">
            {checks.map((chk) => (
              <div
                key={chk.id}
                className={`p-3.5 rounded-xl border space-y-1 ${
                  chk.status === 'fail'
                    ? 'bg-[#FEF2F2]/60 border-rose-200'
                    : chk.status === 'warning'
                      ? 'bg-[#FEF3C7]/50 border-amber-200'
                      : 'bg-white border-slate-200'
                }`}
              >
                <div
                  className={`flex items-center gap-1.5 text-xs font-bold ${
                    chk.status === 'fail'
                      ? 'text-rose-700'
                      : chk.status === 'warning'
                        ? 'text-amber-800'
                        : 'text-emerald-700'
                  }`}
                >
                  {chk.status === 'fail' && <X className="w-3.5 h-3.5" />}
                  {chk.status === 'warning' && <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />}
                  {chk.status === 'pass' && <Check className="w-3.5 h-3.5" />}
                  <span>
                    {chk.status.toUpperCase()}
                  </span>
                </div>
                <h3 className="text-xs font-semibold text-slate-900">{chk.label}</h3>
                <p className="text-[11px] text-slate-500">{chk.reason}</p>
              </div>
            ))}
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
              aria-label="Review note"
              value={reviewNote}
              onChange={(e) => setReviewNote(e.target.value)}
              placeholder="Add a reason for your decision..."
              className="w-full h-10 px-3.5 rounded-xl border border-slate-200 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-[#075E57] focus:border-[#075E57]"
            />
          </div>

          {/* Right Action Buttons */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <span className="text-xs text-slate-500">
              {hasUnsavedEdits
                ? 'Save your field changes before deciding.'
                : !isUnderReview
                  ? statusLabel
                  : totalFlags > 0
                    ? `${totalFlags} ${totalFlags === 1 ? 'flag needs' : 'flags need'} your attention before a decision.`
                    : 'Pre-check passed: ready to approve.'}
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleApprove}
                disabled={isSubmittingDecision || !isUnderReview || hasUnsavedEdits}
                className="h-10 px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span>{isSubmittingDecision ? 'Saving...' : 'Approve'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActionError(null);
                  setIsFixModalOpen(true);
                }}
                disabled={isSubmittingDecision || !isUnderReview || hasUnsavedEdits}
                className="h-10 px-4 rounded-xl bg-[#075E57] hover:bg-[#054843] text-white text-xs font-medium flex items-center gap-1.5 transition-colors shadow-sm disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Request a fix</span>
              </button>

              <button
                type="button"
                onClick={handleReject}
                disabled={isSubmittingDecision || !canReject || hasUnsavedEdits}
                className="h-10 px-4 rounded-xl border border-rose-200 hover:bg-rose-50 text-rose-700 text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-50"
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
      {isFixModalOpen && isUnderReview && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Request a fix"
            className="bg-white rounded-2xl max-w-4xl w-full shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="p-6 border-b border-slate-100 flex items-start justify-between">
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-[#ECFDF5] text-[#075E57] flex items-center justify-center shrink-0">
                  <FileCheck2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-slate-900">Request a fix</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Ask {appData?.applicant?.fullName || 'the applicant'} to correct these documents. This is not a rejection.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsFixModalOpen(false)}
                aria-label="Close"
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
                  <span className="text-slate-500">
                    {selectedCount} of {new Set(appData?.documents.map((d) => d.type)).size} selected
                  </span>
                </div>

                <div className="space-y-2">
                  {appData?.documents && appData.documents.length > 0 ? (
                    [...new Map(appData.documents.map((d) => [d.type, d])).values()].map((doc) => {
                      const docLabel = DOC_TYPE_LABELS[doc.type] || doc.fileName || doc.type;
                      const isChecked = !!reuploadDocs[doc.type];
                      return (
                        <div
                          key={doc.id}
                          onClick={() => toggleDocSelection(doc.type)}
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
                              {docLabel}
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
                    })
                  ) : (
                    <p className="text-xs text-slate-400">No documents found.</p>
                  )}
                </div>
              </div>

              {/* Right Column: Live Message Preview */}
              <div className="md:col-span-7 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900">Driver message</span>
                    {draftSource && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                          draftSource === 'ai'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {draftSource === 'ai' ? 'AI-drafted' : 'Template'}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => loadDraftFixMessage()}
                      disabled={isDrafting}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-medium transition-colors disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3 h-3 ${isDrafting ? 'animate-spin' : ''}`} />
                      <span>{isDrafting ? 'Drafting...' : 'Redraft'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (draftMessage) {
                          navigator.clipboard.writeText(draftMessage);
                          setIsCopied(true);
                          setTimeout(() => setIsCopied(false), 2000);
                        }
                      }}
                      disabled={!draftMessage}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#075E57] hover:bg-[#054843] text-white text-[11px] font-medium transition-colors disabled:opacity-50"
                    >
                      <Copy className="w-3 h-3" />
                      <span>{isCopied ? 'Copied!' : 'Copy'}</span>
                    </button>
                  </div>
                </div>

                {/* Message Container Card */}
                <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm text-xs text-slate-700 space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <div className="flex items-center gap-1.5 font-bold tracking-wider text-slate-700 uppercase">
                      <Building2 className="w-3.5 h-3.5 text-slate-500" />
                      <span>WHATSAPP MESSAGE</span>
                    </div>
                    <span className="text-[11px] text-slate-400">Editable before sending</span>
                  </div>

                  <textarea
                    value={draftMessage}
                    onChange={(e) => setDraftMessage(e.target.value)}
                    rows={8}
                    className="w-full text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-xl p-3 focus:outline-none focus:ring-2 focus:ring-[#075E57] focus:bg-white leading-relaxed resize-y font-normal"
                    placeholder="Drafting message..."
                  />

                  <p className="text-[11px] text-slate-400">
                    Source: <strong className="text-slate-600">{draftSource === 'ai' ? 'AI (Gemini)' : 'Deterministic template'}</strong>. Review and copy to WhatsApp.
                  </p>
                </div>
              </div>
            </div>

            {actionError && (
              <p role="alert" className="px-6 py-2 text-xs font-medium text-rose-700 bg-rose-50">
                {actionError}
              </p>
            )}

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
                  disabled={isSubmittingDecision}
                  className="h-10 px-5 rounded-xl bg-[#075E57] hover:bg-[#054843] text-white font-medium flex items-center gap-1.5 transition-colors shadow-sm disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isSubmittingDecision ? 'Sending...' : 'Send fix request'}</span>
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

