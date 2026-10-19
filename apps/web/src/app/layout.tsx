import React from 'react';
import type { Metadata } from 'next';
import './globals.css';
import Link from 'next/link';
import { ShieldCheck, UserCheck, Layers } from 'lucide-react';

export const metadata: Metadata = {
  title: 'Orb — Document Verification for Nigerian Businesses',
  description:
    'Deterministic, AI-assisted document verification and fraud prevention for fleet and mobility operators.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-slate-200">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
            <Link href="/" className="flex items-center gap-2.5 group">
              <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center text-white shadow-sm group-hover:bg-emerald-500 transition-colors">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <span className="font-bold text-lg tracking-tight text-slate-900">Orb</span>
              <span className="text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-mono">
                Verification
              </span>
            </Link>

            <nav className="flex items-center gap-4 text-sm font-medium">
              <Link
                href="/review"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md hover:bg-slate-100 text-slate-700 transition-colors"
              >
                <UserCheck className="w-4 h-4 text-slate-500" />
                <span>Staff Review Queue</span>
              </Link>
              <Link
                href="/apply/tok_adaeze_okafor_001"
                className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-md hover:bg-slate-100 text-slate-700 transition-colors"
              >
                <Layers className="w-4 h-4 text-slate-500" />
                <span>Applicant Flow</span>
              </Link>
            </nav>
          </div>
        </header>

        <main>{children}</main>
      </body>
    </html>
  );
}
