import type { StaffUser } from '@orb/shared';
import { STAFF_SESSION_COOKIE } from '@orb/shared';

export type { StaffUser };
export { STAFF_SESSION_COOKIE };

export const KNOWN_STAFF: Record<string, { name: string; role: string }> = {
  'reviewer@wheelers.ng': { name: 'Staff Reviewer', role: 'Senior Reviewer' },
  'adebayo.ogundipe@wheelers.ng': { name: 'Adebayo Ogundipe', role: 'Compliance Officer' },
  'zainab.yusuf@wheelers.ng': { name: 'Verification Specialist', role: 'Verification Specialist' },
};

export function deriveNameFromEmail(email: string): string {
  const trimmed = email.trim().toLowerCase();
  if (KNOWN_STAFF[trimmed]) {
    return KNOWN_STAFF[trimmed].name;
  }
  const local = trimmed.split('@')[0] || '';
  const parts = local.split(/[._-]/).filter(Boolean);
  if (parts.length >= 2) {
    return parts.map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(' ');
  }
  return parts[0] ? parts[0].charAt(0).toUpperCase() + parts[0].slice(1) : 'Staff Reviewer';
}

export function getStaffSession(): StaffUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const stored = localStorage.getItem('orb_staff_user');
    if (stored) return JSON.parse(stored) as StaffUser;
  } catch {
    // ignore
  }
  return null;
}

export function setStaffSession(user: StaffUser, token?: string): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem('orb_staff_user', JSON.stringify(user));
    if (token) {
      localStorage.setItem('orb_staff_token', token);
    }
  } catch {
    // ignore
  }
}

export function clearStaffSession(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem('orb_staff_user');
    localStorage.removeItem('orb_staff_token');
  } catch {
    // ignore
  }
}

