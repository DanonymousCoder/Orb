'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { OrbLogo } from './OrbLogo';
import {
  Building2,
  ChevronDown,
  Layers,
  History,
  HelpCircle,
  LogOut,
  User,
} from 'lucide-react';
import { getStaffSession, clearStaffSession, StaffUser } from '../lib/auth';

interface StaffHeaderProps {
  currentWorkspace?: string;
}

export const StaffHeader: React.FC<StaffHeaderProps> = ({
  currentWorkspace: _currentWorkspace = 'Wheelers Lagos',
}) => {
  const pathname = usePathname();
  const router = useRouter();
  const [workspaceMenuOpen, setWorkspaceMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [staff, setStaff] = useState<StaffUser | null>(null);

  useEffect(() => {
    setStaff(getStaffSession());
  }, []);

  const handleSignOut = () => {
    clearStaffSession();
    setUserMenuOpen(false);
    router.push('/signin');
  };

  const displayName = staff?.name || 'Staff Reviewer';
  const displayEmail = staff?.email || 'staff@wheelers.ng';
  const displayRole = staff?.role || 'Reviewer';
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || 'ST';

  const isAuditActive = pathname?.includes('/audit');
  const isApplicationsActive = !isAuditActive && (pathname === '/review' || pathname?.startsWith('/review/'));

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-slate-200">
      <div className="max-w-[1600px] mx-auto px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Left Section: Logo, Workspace Selector & Main Nav Tabs */}
        <div className="flex items-center gap-6">
          <Link href="/review" className="flex items-center hover:opacity-90 transition-opacity">
            <OrbLogo size={26} />
          </Link>

          {/* Workspace Selector */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setWorkspaceMenuOpen(!workspaceMenuOpen)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 hover:border-slate-300 bg-white text-sm transition-colors text-slate-800"
            >
              <Building2 className="w-4 h-4 text-slate-500" />
              <span className="font-semibold text-slate-900">Wheelers</span>
              <span className="text-slate-500 font-normal">Lagos</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 ml-0.5" />
            </button>

            {workspaceMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setWorkspaceMenuOpen(false)}
                />
                <div className="absolute left-0 mt-1.5 w-52 bg-white rounded-xl shadow-lg border border-slate-200 py-1.5 z-20 text-sm">
                  <div className="px-3 py-1 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                    Workspaces
                  </div>
                  <button
                    className="w-full text-left px-3 py-1.5 font-medium text-[#075E57] bg-[#EDF6F4] flex items-center justify-between"
                    onClick={() => setWorkspaceMenuOpen(false)}
                  >
                    <span>Wheelers Lagos</span>
                    <span className="text-xs bg-[#075E57] text-white px-1.5 py-0.2 rounded">Active</span>
                  </button>
                  <button
                    className="w-full text-left px-3 py-1.5 text-slate-700 hover:bg-slate-50"
                    onClick={() => setWorkspaceMenuOpen(false)}
                  >
                    Wheelers Abuja
                  </button>
                  <button
                    className="w-full text-left px-3 py-1.5 text-slate-700 hover:bg-slate-50"
                    onClick={() => setWorkspaceMenuOpen(false)}
                  >
                    Wheelers Port Harcourt
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Navigation Tabs */}
          <nav className="flex items-center gap-2">
            <Link
              href="/review"
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                isApplicationsActive
                  ? 'bg-[#EDF6F4] text-[#075E57]'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Layers className="w-4 h-4" />
              <span>Applications</span>
            </Link>

            <Link
              href="/review/ORB-2026-0148/audit"
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                isAuditActive
                  ? 'bg-[#EDF6F4] text-[#075E57]'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <History className="w-4 h-4" />
              <span>Audit log</span>
            </Link>
          </nav>
        </div>

        {/* Right Section: Help & Reviewer Profile */}
        <div className="flex items-center gap-4">
          <button
            type="button"
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-600 transition-colors"
            title="Help & documentation"
          >
            <HelpCircle className="w-4 h-4" />
          </button>

          {/* Reviewer Profile */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setUserMenuOpen(!userMenuOpen)}
              className="flex items-center gap-2.5 p-1 rounded-lg hover:bg-slate-50 transition-colors text-left"
            >
              <div className="w-8 h-8 rounded-full bg-[#E2E8F0] text-slate-700 font-semibold text-xs flex items-center justify-center">
                {initials}
              </div>
              <div className="flex flex-col">
                <span className="text-xs font-semibold text-slate-900 leading-tight">{displayName}</span>
                <span className="text-[11px] text-slate-500 leading-tight">{displayRole}</span>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>

            {userMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-10"
                  onClick={() => setUserMenuOpen(false)}
                />
                <div className="absolute right-0 mt-1.5 w-48 bg-white rounded-xl shadow-lg border border-slate-200 py-1.5 z-20 text-sm">
                  <div className="px-3 py-1.5 border-b border-slate-100">
                    <p className="text-xs font-semibold text-slate-900">{displayName}</p>
                    <p className="text-[11px] text-slate-500">{displayEmail}</p>
                  </div>
                  <Link
                    href="/review"
                    className="flex items-center gap-2 px-3 py-2 text-slate-700 hover:bg-slate-50"
                    onClick={() => setUserMenuOpen(false)}
                  >
                    <User className="w-4 h-4 text-slate-400" />
                    <span>My profile</span>
                  </Link>
                  <button
                    type="button"
                    className="w-full text-left flex items-center gap-2 px-3 py-2 text-rose-600 hover:bg-rose-50"
                    onClick={handleSignOut}
                  >
                    <LogOut className="w-4 h-4 text-rose-500" />
                    <span>Sign out</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
