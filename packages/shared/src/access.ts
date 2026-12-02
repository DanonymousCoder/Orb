/**
 * What a staff role may do. `read` can look but not change anything, `review` can work
 * applications, and `admin` can also wipe stored data.
 */
export type StaffAccess = 'read' | 'review' | 'admin';

const READ_ONLY_ROLES = new Set(['viewer', 'auditor', 'read only', 'read-only']);
const ADMIN_ROLES = new Set(['admin', 'administrator']);

/** Role names are matched ignoring case. Any role not listed here is a reviewer. */
export function staffAccess(role: string | undefined): StaffAccess {
  const name = (role ?? '').trim().toLowerCase();
  if (READ_ONLY_ROLES.has(name)) return 'read';
  return ADMIN_ROLES.has(name) ? 'admin' : 'review';
}
