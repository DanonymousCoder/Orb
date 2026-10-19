import React from 'react';
import { StatusChip } from '@/components/StatusChip';
import { Button } from '@/components/Button';
import { Upload, FileCheck, Shield, AlertCircle, ArrowLeft } from 'lucide-react';
import Link from 'next/link';

interface ApplyPageProps {
  params: Promise<{ token: string }>;
}

export default async function ApplicantApplyPage({ params }: ApplyPageProps) {
  const { token } = await params;

  return (
    <div className="max-w-md mx-auto px-4 py-6 sm:py-10 space-y-6">
      {/* Back button */}
      <div>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs text-slate-500 hover:text-slate-800 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Overview</span>
        </Link>
      </div>

      {/* Header Card */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Applicant Onboarding
          </span>
          <StatusChip status="in_review" size="sm" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-slate-900">Upload Your Documents</h1>
          <p className="text-xs text-slate-500 mt-1">
            Verification link token:{' '}
            <code className="bg-slate-100 px-1 py-0.5 rounded font-mono">{token}</code>
          </p>
        </div>
        <div className="flex items-center gap-2 p-2.5 rounded-lg bg-emerald-50 text-emerald-800 text-xs">
          <Shield className="w-4 h-4 shrink-0" />
          <span>Documents are processed securely and verified against official registries.</span>
        </div>
      </div>

      {/* Upload Tasks */}
      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-700">Required Documents</h2>

        {/* Driver's Licence Item */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <FileCheck className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-medium text-slate-900">Driver's Licence</p>
              <p className="text-xs text-emerald-600 font-medium">
                Uploaded &amp; Fields Extracted
              </p>
            </div>
          </div>
          <Button variant="outline" size="sm">
            Replace
          </Button>
        </div>

        {/* Vehicle Papers Item */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
              <Upload className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-medium text-slate-900">Vehicle Papers / Reg</p>
              <p className="text-xs text-slate-500">Clear photo or PDF</p>
            </div>
          </div>
          <Button variant="primary" size="sm">
            Upload
          </Button>
        </div>

        {/* Proof of Insurance Item */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
              <Upload className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-medium text-slate-900">Insurance Certificate / Receipt</p>
              <p className="text-xs text-slate-500">Valid third-party or comprehensive</p>
            </div>
          </div>
          <Button variant="primary" size="sm">
            Upload
          </Button>
        </div>
      </div>

      {/* Notice */}
      <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-900">
        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
        <span>
          Ensure photos are well-lit, all corners are visible, and licence numbers are sharp and
          legible.
        </span>
      </div>

      {/* Submit Button */}
      <Button variant="primary" size="lg" className="w-full">
        Submit Verification
      </Button>
    </div>
  );
}
