'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { OrbLogo } from './OrbLogo';
import { ChevronDown, Layers, LogOut } from 'lucide-react';
import { getStaffSession, StaffUser } from '../lib/auth';
import { orbApiClient } from '../lib/api-client';

export const StaffHeader: React.FC = () => {
  const router = useRouter();
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const [staff, setStaff] = useState<StaffUser | null>(null);

  useEffect(() => {
    setStaff(getStaffSession());
  }, []);

  const handleSignOut = async () => {
    setSignOutError(null);
    try {
      await orbApiClient.logout();
      router.replace('/signin');
      router.refresh();
    } catch {
      setSignOutError('Sign out failed. You are still signed in; please try again.');
    }
  };

  const displayName = staff?.name || 'Staff Reviewer';
  const displayRole = staff?.role || 'Reviewer';
  const initials =
    displayName
      .split(' ')
      .filter(Boolean)
      .map((n) => n[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || 'ST';

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-slate-200">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <div className="flex items-center gap-6">
          <Link href="/review" className="flex items-center hover:opacity-90 transition-opacity">
            <OrbLogo size={26} />
          </Link>
          <nav className="flex items-center gap-2">
            <Link
              href="/review"
              className="flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-sm font-medium bg-[#EDF6F4] text-[#075E57]"
            >
              <Layers className="w-4 h-4" />
              <span>Applications</span>
            </Link>
          </nav>
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => setUserMenuOpen(!userMenuOpen)}
            className="flex items-center gap-2.5 p-1 rounded-lg hover:bg-slate-50 transition-colors text-left"
          >
            <div className="w-8 h-8 rounded-full bg-[#E2E8F0] text-slate-700 font-semibold text-xs flex items-center justify-center">
              {initials}
            </div>
            <div className="hidden sm:flex flex-col">
              <span className="text-xs font-semibold text-slate-900 leading-tight">{displayName}</span>
              <span className="text-[11px] text-slate-500 leading-tight">{displayRole}</span>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
          </button>

          {userMenuOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setUserMenuOpen(false)} />
              <div className="absolute right-0 mt-1.5 w-56 bg-white rounded-xl shadow-lg border border-slate-200 py-1.5 z-20 text-sm">
                <div className="px-3 py-1.5 border-b border-slate-100">
                  <p className="text-xs font-semibold text-slate-900">{displayName}</p>
                  <p className="text-[11px] text-slate-500">{staff?.email}</p>
                </div>
                <button
                  type="button"
                  className="w-full text-left flex items-center gap-2 px-3 py-2 text-rose-600 hover:bg-rose-50"
                  onClick={handleSignOut}
                >
                  <LogOut className="w-4 h-4 text-rose-500" />
                  <span>Sign out</span>
                </button>
                {signOutError && (
                  <p role="alert" className="px-3 py-1.5 text-[11px] text-rose-700">
                    {signOutError}
                  </p>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
};
