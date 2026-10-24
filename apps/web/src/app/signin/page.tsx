'use client';

import React, { useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { OrbLogo } from '@/components/OrbLogo';
import {
  Scan,
  SlidersHorizontal,
  UserCheck,
  ShieldCheck,
  Building2,
  Lock,
  Mail,
  Eye,
  EyeOff,
  ArrowRight,
  ShieldAlert,
  AlertCircle,
} from 'lucide-react';
import { setStaffSession } from '@/lib/auth';
import { orbApiClient } from '@/lib/api-client';
import { getActiveBusinessConfig } from '@orb/config';

function StaffSignInContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const activeBusiness = getActiveBusinessConfig();
  const displayName = activeBusiness.displayName || activeBusiness.name;
  const applicantLabel = activeBusiness.applicantLabel || 'drivers';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) return;
    setLoading(true);
    setErrorMessage(null);

    try {
      const res = await orbApiClient.login(email.trim(), password.trim());
      if (res?.user) {
        setStaffSession(res.user, res.token);
        const destination = searchParams?.get('redirect') || '/review';
        router.push(destination);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Invalid email or password';
      setErrorMessage(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col lg:flex-row bg-white font-sans">
      {/* Left Column: Brand & Value Prop */}
      <div className="lg:w-[46%] xl:w-[44%] bg-[#075E57] text-white p-8 lg:p-14 flex flex-col justify-between relative overflow-hidden">
        {/* Top Logo */}
        <div className="flex items-center">
          <OrbLogo
            textColor="text-white"
            symbolColor="text-white"
            size={30}
          />
        </div>

        {/* Middle Feature Highlights */}
        <div className="my-12 lg:my-0 max-w-lg space-y-10">
          <div className="space-y-4">
            <span className="text-[12px] tracking-[0.16em] font-bold uppercase text-teal-200">
              DOCUMENT VERIFICATION, WITH CLARITY
            </span>
            <h1 className="text-4xl lg:text-5xl font-bold tracking-tight text-white leading-[1.15]">
              Confidence in every application.
            </h1>
            <p className="text-white/80 text-base lg:text-lg font-normal leading-relaxed pt-1">
              A clearer picture of every document. A considered decision from your team.
            </p>
          </div>

          <div className="space-y-6 pt-2">
            {/* Feature 1 */}
            <div className="flex items-start gap-4">
              <div className="w-11 h-11 rounded-xl bg-white/10 flex items-center justify-center shrink-0 text-white">
                <Scan className="w-5 h-5 text-teal-200" />
              </div>
              <div className="space-y-0.5">
                <h3 className="text-base font-semibold text-white">AI reads the documents</h3>
                <p className="text-sm text-white/70">Key details extracted, ready to check.</p>
              </div>
            </div>

            {/* Feature 2 */}
            <div className="flex items-start gap-4">
              <div className="w-11 h-11 rounded-xl bg-white/10 flex items-center justify-center shrink-0 text-white">
                <SlidersHorizontal className="w-5 h-5 text-teal-200" />
              </div>
              <div className="space-y-0.5">
                <h3 className="text-base font-semibold text-white">Rules surface what matters</h3>
                <p className="text-sm text-white/70">Mismatches and expiring documents, flagged.</p>
              </div>
            </div>

            {/* Feature 3 */}
            <div className="flex items-start gap-4">
              <div className="w-11 h-11 rounded-xl bg-white/10 flex items-center justify-center shrink-0 text-white">
                <UserCheck className="w-5 h-5 text-teal-200" />
              </div>
              <div className="space-y-0.5">
                <h3 className="text-base font-semibold text-white">Your team makes the decision</h3>
                <p className="text-sm text-white/70">Human review where it matters most.</p>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Tagline */}
        <div className="flex items-center gap-2.5 text-sm text-white/70">
          <ShieldCheck className="w-4 h-4 text-teal-300" />
          <span>A private workspace for {displayName} staff</span>
        </div>
      </div>

      {/* Right Column: Sign In Form */}
      <div className="flex-1 bg-white p-8 lg:p-14 flex flex-col justify-between">
        {/* Top Header Badge */}
        <div className="flex justify-end items-center">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <Building2 className="w-4 h-4 text-slate-400" />
            <span>{displayName} workspace</span>
          </div>
        </div>

        {/* Center Form Box */}
        <div className="w-full max-w-[440px] mx-auto py-8">
          <div className="w-12 h-12 rounded-xl bg-[#ECFDF5] text-[#075E57] flex items-center justify-center mb-6">
            <Lock className="w-5 h-5" />
          </div>

          <h2 className="text-3xl font-bold tracking-tight text-slate-900 mb-2">
            Welcome back
          </h2>
          <p className="text-slate-500 text-sm mb-6">
            Sign in to review {displayName} {applicantLabel} applications.
          </p>

          {/* Demo reviewer credentials badge / quick-fill */}
          <div className="mb-6 p-3.5 rounded-xl bg-teal-50/70 border border-teal-100 flex items-center justify-between text-xs">
            <div className="text-slate-600 leading-relaxed">
              <span className="font-semibold text-slate-800">Demo staff account:</span>
              <br />
              <span className="font-mono text-[11px] text-teal-900 font-medium">adebayo.ogundipe@wheelers.ng</span>
              <span className="mx-1 text-slate-400">/</span>
              <span className="font-mono text-[11px] text-teal-900 font-medium">password</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setEmail('adebayo.ogundipe@wheelers.ng');
                setPassword('password');
              }}
              className="ml-3 px-3 py-1.5 rounded-lg bg-[#075E57] hover:bg-[#054843] active:bg-[#043d39] text-white text-[11px] font-semibold transition-colors shrink-0 shadow-sm"
            >
              Fill demo
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {errorMessage && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Work email
              </label>
              <div className="relative">
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  placeholder="name@wheelers.ng"
                  className="w-full h-12 px-3.5 pr-10 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#075E57]/20 focus:border-[#075E57] text-slate-900 text-sm transition-all"
                />
                <Mail className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  placeholder="••••••••••••"
                  className="w-full h-12 px-3.5 pr-10 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#075E57]/20 focus:border-[#075E57] text-slate-900 text-sm transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="flex justify-end pt-0.5">
              <button
                type="button"
                className="text-xs font-medium text-[#075E57] hover:underline"
              >
                Forgot password?
              </button>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full h-12 rounded-xl bg-[#075E57] hover:bg-[#054843] active:bg-[#043d39] text-white font-medium text-sm flex items-center justify-center gap-2 transition-colors shadow-sm disabled:opacity-60"
            >
              <ArrowRight className="w-4 h-4" />
              <span>{loading ? 'Signing in...' : 'Sign in'}</span>
            </button>

            {/* Compliance Callout */}
            <div className="mt-6 p-4 rounded-xl bg-slate-50 border border-slate-100 flex items-start gap-3 text-xs text-slate-600">
              <ShieldAlert className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
              <span>
                Authorised staff only. Your review activity is recorded in the application audit log.
              </span>
            </div>
          </form>
        </div>

        {/* Bottom Footer */}
        <div className="flex flex-col sm:flex-row items-center justify-between text-xs text-slate-400 pt-6 border-t border-slate-100 gap-2">
          <span>© 2026 Orb</span>
          <Link href="#" className="hover:text-slate-600 transition-colors">
            Need access? Contact your administrator
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function StaffSignInPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-white" />}>
      <StaffSignInContent />
    </Suspense>
  );
}

