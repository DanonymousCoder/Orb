import crypto from 'node:crypto';
import type { FastifyRequest } from 'fastify';
import { StaffUser, STAFF_SESSION_COOKIE } from '@orb/shared';
import { isRevoked, revokeSession } from './revocation.js';

const DEV_SESSION_SECRET = 'orb-dev-session-secret-change-in-prod-at-least-32-chars';
const PUBLIC_SECRETS = new Set([DEV_SESSION_SECRET, 'change-me-to-a-secure-random-secret-string']);
export const SESSION_TTL_SECONDS = 12 * 60 * 60;

/**
 * The key that signs staff sessions. Production refuses to run on a missing, short
 * or publicly known value; outside production a fixed development key is used.
 */
export function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (process.env.NODE_ENV === 'production') {
    if (!secret || secret.length < 32 || PUBLIC_SECRETS.has(secret)) {
      throw new Error(
        'SESSION_SECRET must be set in production to a private random value of at least 32 characters.',
      );
    }
    return secret;
  }
  return secret || DEV_SESSION_SECRET;
}

/**
 * Performs a timing-safe string comparison by hashing both strings with SHA-256 first.
 * This guarantees constant-time evaluation and avoids leaking input length or content.
 */
export function timingSafeEqualString(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

/**
 * Builds the Set-Cookie header for the staff session.
 * Ensures HttpOnly, Secure in production, SameSite configured for separate web and API origins, and expiry.
 */
export function buildSessionCookieHeader(
  token: string,
  maxAgeSeconds: number = SESSION_TTL_SECONDS,
): string {
  const isProd = process.env.NODE_ENV === 'production';
  // First-party session cookie proxied through /api on the web origin: SameSite=Lax
  const secure = isProd ? '; Secure' : '';
  const expires = new Date(Date.now() + maxAgeSeconds * 1000).toUTCString();
  return `${STAFF_SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAgeSeconds}; Expires=${expires}; HttpOnly; SameSite=Lax${secure}`;
}

/**
 * Builds the Set-Cookie header to clear the staff session on logout.
 */
export function buildClearCookieHeader(): string {
  const isProd = process.env.NODE_ENV === 'production';
  const secure = isProd ? '; Secure' : '';
  return `${STAFF_SESSION_COOKIE}=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Lax${secure}`;
}

/**
 * Signs a StaffUser payload, with an expiry, using HMAC-SHA256.
 * Returns base64url(payload).base64url(hmac)
 */
export function signSession(
  user: StaffUser,
  secret: string = getSessionSecret(),
  ttlSeconds: number = SESSION_TTL_SECONDS,
): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const sid = crypto.randomBytes(12).toString('base64url');
  const data = Buffer.from(JSON.stringify({ ...user, exp, sid }), 'utf8').toString('base64url');
  const signature = crypto.createHmac('sha256', secret).update(data).digest('base64url');
  return `${data}.${signature}`;
}

/**
 * Verifies a signed session string using HMAC-SHA256 and timing-safe comparison.
 * Returns the StaffUser, or null on a bad signature, malformed payload, expiry or sign-out.
 */
export function verifySession(
  tokenOrCookie: string,
  secret: string = getSessionSecret(),
): StaffUser | null {
  return readSession(tokenOrCookie, secret)?.user ?? null;
}

function readSession(
  tokenOrCookie: string,
  secret: string,
): { user: StaffUser; sid?: string; exp: number } | null {
  if (!tokenOrCookie || typeof tokenOrCookie !== 'string') return null;

  const parts = tokenOrCookie.trim().split('.');
  if (parts.length !== 2) return null;

  const [data, signature] = parts;
  if (!data || !signature) return null;

  const expectedSignature = crypto.createHmac('sha256', secret).update(data).digest('base64url');

  if (!timingSafeEqualString(signature, expectedSignature)) return null;

  try {
    const json = Buffer.from(data, 'base64url').toString('utf8');
    const payload = JSON.parse(json) as StaffUser & { exp?: unknown; sid?: unknown };
    if (!payload || typeof payload !== 'object' || !payload.name || !payload.email) {
      return null;
    }
    const { exp, sid, ...user } = payload;
    if (typeof exp !== 'number' || exp * 1000 <= Date.now()) return null;
    if (typeof sid === 'string' && isRevoked(sid)) return null;
    return { user, sid: typeof sid === 'string' ? sid : undefined, exp };
  } catch {
    return null;
  }
}

/** Whether a reviewer may see applications belonging to a business. */
export function canAccessBusiness(user: StaffUser, businessId: string): boolean {
  return !user.businessIds?.length || user.businessIds.includes(businessId);
}

function parseBusinessIds(value: unknown): string[] | undefined {
  const list = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [];
  const ids = list.map((v) => String(v).trim().toLowerCase()).filter(Boolean);
  return ids.length > 0 ? ids : undefined;
}

/** A badly encoded cookie is simply not a session; it must not fail the request. */
function decodeCookie(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return '';
  }
}

/**
 * Extracts session token from Cookie header, Authorization: Bearer, or x-staff-session header,
 * and verifies it.
 */
export function extractAndVerifySession(
  req: FastifyRequest,
  secret: string = getSessionSecret(),
): StaffUser | null {
  for (const token of presentedTokens(req)) {
    const user = verifySession(token, secret);
    if (user) return user;
  }
  return null;
}

/** Session strings on a request, in order of preference: cookie, bearer token, custom header. */
function presentedTokens(req: FastifyRequest): string[] {
  const tokens: string[] = [];
  const cookie = req.headers.cookie?.match(
    new RegExp(`(^|;\\s*)(${STAFF_SESSION_COOKIE})=([^;]*)`),
  )?.[3];
  if (cookie) tokens.push(decodeCookie(cookie));
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) tokens.push(authHeader.slice(7).trim());
  const custom = req.headers['x-staff-session'];
  if (typeof custom === 'string' && custom) tokens.push(custom);
  return tokens;
}

/** Ends every valid session on the request, so a copy of the token stops working too. */
export async function revokePresentedSessions(
  req: FastifyRequest,
  secret: string = getSessionSecret(),
): Promise<void> {
  for (const token of presentedTokens(req)) {
    const session = readSession(token, secret);
    if (session?.sid) await revokeSession(session.sid, session.exp);
  }
}

/**
 * Asserts that staff authentication is properly configured in environment variables.
 * Throws an explicit error if neither STAFF_USERS nor both STAFF_EMAIL and STAFF_PASSWORD are set.
 */
export function assertStaffAuthConfigured(): void {
  const staffUsersEnv = process.env.STAFF_USERS;
  const staffEmail = process.env.STAFF_EMAIL;
  const staffPassword = process.env.STAFF_PASSWORD;

  const hasStaffUsers = Boolean(staffUsersEnv && staffUsersEnv.trim().length > 0);
  const hasSingleStaff = Boolean(
    staffEmail &&
    staffEmail.trim().length > 0 &&
    staffPassword &&
    staffPassword.trim().length > 0,
  );

  if (!hasStaffUsers && !hasSingleStaff) {
    throw new Error(
      'Missing required staff authentication configuration. Either STAFF_USERS or both STAFF_EMAIL and STAFF_PASSWORD environment variables must be set.',
    );
  }
}

/**
 * Verifies credentials strictly from environment variables.
 * No hard-coded credentials or identities exist in code.
 */
export function verifyStaffCredentials(email: string, password: string): StaffUser | null {
  if (!email || !password) return null;
  const cleanEmail = email.trim().toLowerCase();

  // 1. Check STAFF_EMAIL and STAFF_PASSWORD env vars
  const envEmail = process.env.STAFF_EMAIL ? process.env.STAFF_EMAIL.trim().toLowerCase() : '';
  const envPassword = process.env.STAFF_PASSWORD || '';

  if (envEmail && envPassword) {
    if (timingSafeEqualString(cleanEmail, envEmail) && timingSafeEqualString(password, envPassword)) {
      return {
        id: `staff:${cleanEmail.split('@')[0] || 'user'}`,
        name: process.env.STAFF_NAME || cleanEmail.split('@')[0] || 'Staff Reviewer',
        email: cleanEmail,
        role: process.env.STAFF_ROLE || 'Reviewer',
        businessIds: parseBusinessIds(process.env.STAFF_BUSINESSES),
      };
    }
  }

  // 2. Check STAFF_USERS JSON or formatted list from env vars
  const staffUsersEnv = process.env.STAFF_USERS;
  if (staffUsersEnv) {
    try {
      const parsed = JSON.parse(staffUsersEnv);
      if (Array.isArray(parsed)) {
        const found = parsed.find(
          (u) =>
            typeof u === 'object' &&
            timingSafeEqualString((u.email || '').toLowerCase(), cleanEmail) &&
            timingSafeEqualString(u.password || '', password),
        );
        if (found) {
          return {
            id: `staff:${cleanEmail.split('@')[0]}`,
            name: found.name || 'Staff Reviewer',
            email: cleanEmail,
            role: found.role || 'Reviewer',
            businessIds: parseBusinessIds(found.businesses),
          };
        }
      }
    } catch {
      // If not JSON, try email:password:name:role:business,business;...
      const entries = staffUsersEnv.split(';');
      for (const entry of entries) {
        const [uEmail, uPass, uName, uRole, uBusinesses] = entry.split(':');
        if (
          timingSafeEqualString((uEmail || '').trim().toLowerCase(), cleanEmail) &&
          timingSafeEqualString(uPass || '', password)
        ) {
          return {
            id: `staff:${cleanEmail.split('@')[0]}`,
            name: uName || 'Staff Reviewer',
            email: cleanEmail,
            role: uRole || 'Reviewer',
            businessIds: parseBusinessIds(uBusinesses),
          };
        }
      }
    }
  }

  return null;
}
