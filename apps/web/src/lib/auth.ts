export interface StaffUser {
  id: string;
  name: string;
  email: string;
  role: string;
}

export const STAFF_SESSION_COOKIE = 'orb_staff_session';

export const KNOWN_STAFF: Record<string, { name: string; role: string }> = {
  'chioma.eze@wheelers.ng': { name: 'Chioma Eze', role: 'Senior Reviewer' },
  'adebayo.ogundipe@wheelers.ng': { name: 'Adebayo Ogundipe', role: 'Compliance Officer' },
  'zainab.yusuf@wheelers.ng': { name: 'Zainab Yusuf', role: 'Verification Specialist' },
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
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(new RegExp(`(^|;\\s*)(${STAFF_SESSION_COOKIE})=([^;]*)`));
  if (!match) return null;
  try {
    return JSON.parse(decodeURIComponent(match[3]));
  } catch {
    return null;
  }
}

export function setStaffSession(user: StaffUser): void {
  if (typeof document === 'undefined') return;
  const value = encodeURIComponent(JSON.stringify(user));
  document.cookie = `${STAFF_SESSION_COOKIE}=${value}; path=/; max-age=604800; SameSite=Lax`;
}

export function clearStaffSession(): void {
  if (typeof document === 'undefined') return;
  document.cookie = `${STAFF_SESSION_COOKIE}=; path=/; max-age=0; SameSite=Lax`;
}
