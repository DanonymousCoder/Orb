import React from 'react';
import Link from 'next/link';
import { Button } from '@/components/Button';
import { StatusChip } from '@/components/StatusChip';
import { OrbLogo } from '@/components/OrbLogo';
import { Shield, ArrowRight, FileText, Users, LogIn } from 'lucide-react';

export default function HomePage() {
  return (
    <div className="min-h-screen bg-slate-50 font-sans">
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <OrbLogo size={26} />
            <span className="text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-mono">
              Verification
            </span>
          </Link>

          <nav className="flex items-center gap-3 sm:gap-4 text-sm font-medium">
            <Link
              href="/signin"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md hover:bg-slate-100 text-slate-700 transition-colors"
            >
              <LogIn className="w-4 h-4 text-slate-500" />
              <span>Staff Sign In</span>
            </Link>
            <Link
              href="/review"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-md hover:bg-slate-100 text-slate-700 transition-colors"
            >
              <Users className="w-4 h-4 text-slate-500" />
              <span>Review Queue</span>
            </Link>
            <Link
              href="/apply/tok_adaeze_okafor_001"
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#075E57] text-white hover:bg-[#054843] transition-colors"
            >
              <FileText className="w-4 h-4" />
              <span>Applicant Flow</span>
            </Link>
          </nav>
        </div>
      </header>

      <div className="max-w-4xl mx-auto px-4 py-12 sm:py-16 space-y-12">
        {/* Hero section */}
        <div className="text-center space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
            <Shield className="w-3.5 h-3.5 text-[#075E57]" />
            <span>AI Reads. Plain Code Decides. Humans Review.</span>
          </div>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900">
            Document Verification for Nigerian Businesses
          </h1>
          <p className="max-w-2xl mx-auto text-base sm:text-lg text-slate-600">
            Automated extraction with Gemini Vision, deterministic Nigerian business rules, and a
            clean staff review queue for exceptions.
          </p>
        </div>

        {/* Quick Launch Cards */}
        <div className="grid sm:grid-cols-3 gap-6">
          <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-4 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="w-10 h-10 rounded-xl bg-teal-50 text-[#075E57] flex items-center justify-center">
                <LogIn className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-lg font-bold text-slate-900">Staff Sign In</h2>
                <p className="text-xs text-slate-500">
                  Wheelers Lagos internal SME portal for compliance officers and reviewers.
                </p>
              </div>
            </div>
            <div className="pt-2">
              <Link href="/signin">
                <Button variant="outline" size="sm" rightIcon={<ArrowRight className="w-4 h-4" />}>
                  Open Sign In
                </Button>
              </Link>
            </div>
          </div>

          <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-4 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <Users className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-lg font-bold text-slate-900">Review Dashboard</h2>
                <p className="text-xs text-slate-500">
                  Inspect flagged applicants, examine rule checks (mismatches, expiring permits), and record decisions.
                </p>
              </div>
            </div>
            <div className="pt-2">
              <Link href="/review">
                <Button variant="primary" size="sm" rightIcon={<ArrowRight className="w-4 h-4" />}>
                  Open Queue
                </Button>
              </Link>
            </div>
          </div>

          <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-4 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <FileText className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h2 className="text-lg font-bold text-slate-900">Applicant Upload Flow</h2>
                <p className="text-xs text-slate-500">
                  Mobile-first upload flow for drivers uploading licences, vehicle papers, and receipts.
                </p>
              </div>
            </div>
            <div className="pt-2">
              <Link href="/apply/tok_adaeze_okafor_001">
                <Button variant="outline" size="sm" rightIcon={<ArrowRight className="w-4 h-4" />}>
                  Test Flow
                </Button>
              </Link>
            </div>
          </div>
        </div>

        {/* Status preview banner */}
        <div className="p-5 rounded-xl bg-slate-100 border border-slate-200/80 space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Scaffolded Status Design Tokens
          </h3>
          <div className="flex flex-wrap gap-2.5 items-center">
            <StatusChip status="cleared" />
            <StatusChip status="needs_fix" />
            <StatusChip status="rejected" />
            <StatusChip status="in_review" />
            <StatusChip status="submitted" />
            <StatusChip status="draft" />
          </div>
        </div>
      </div>
    </div>
  );
}
