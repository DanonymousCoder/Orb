import React from 'react';
import { StaffHeader } from '@/components/StaffHeader';

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col font-sans">
      <StaffHeader />
      <main className="flex-1">{children}</main>
    </div>
  );
}
