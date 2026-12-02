import type { StaffUser } from '@orb/shared';
import { STAFF_SESSION_COOKIE } from '@orb/shared';

export type { StaffUser };
export { STAFF_SESSION_COOKIE };

const USER_KEY = 'orb_staff_user';
/** Written by earlier versions; removed whenever the session changes. */
const LEGACY_TOKEN_KEY = 'orb_staff_token';

/** Display details of the signed-in reviewer. Authority comes from the HttpOnly cookie alone. */
export function getStaffSession(): StaffUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const stored = localStorage.getItem(USER_KEY);
    if (stored) return JSON.parse(stored) as StaffUser;
  } catch {
    // ignore
  }
  return null;
}

export function setStaffSession(user: StaffUser): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    localStorage.removeItem(LEGACY_TOKEN_KEY);
  } catch {
    // ignore
  }
}

export function clearStaffSession(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem(LEGACY_TOKEN_KEY);
  } catch {
    // ignore
  }
}

/** Only same-site paths are followed after sign-in. */
export function safeRedirectPath(raw: string | null | undefined, fallback = '/review'): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return fallback;
  // Browsers treat backslashes as slashes and drop control characters, either of which
  // can turn a path into another site's address
  const unsafe = [...raw].some((c) => c === '\\' || c.charCodeAt(0) < 32);
  return unsafe ? fallback : raw;
}
