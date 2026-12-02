export interface StaffUser {
  id: string;
  name: string;
  email: string;
  role: string;
  /** Businesses this reviewer may access. Unset or empty means all of them. */
  businessIds?: string[];
}

export const STAFF_SESSION_COOKIE = 'orb_staff_session';
