import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const STAFF_SESSION_COOKIE = 'orb_staff_session';

/**
 * Asks the API whether the session cookie is valid, so signing keys and expiry live
 * in one place. Any failure to confirm counts as signed out.
 */
async function hasValidSession(token: string): Promise<boolean> {
  const apiOrigin =
    process.env.INTERNAL_API_URL || process.env.API_ORIGIN || 'http://localhost:3001';
  try {
    const response = await fetch(`${apiOrigin.replace(/\/+$/, '')}/auth/me`, {
      headers: { cookie: `${STAFF_SESSION_COOKIE}=${encodeURIComponent(token)}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export async function middleware(request: NextRequest) {
  const session = request.cookies.get(STAFF_SESSION_COOKIE)?.value;
  if (session && (await hasValidSession(session))) {
    return NextResponse.next();
  }

  const signinUrl = new URL('/signin', request.url);
  signinUrl.searchParams.set('redirect', request.nextUrl.pathname);
  return NextResponse.redirect(signinUrl);
}

export const config = {
  matcher: ['/review', '/review/:path*'],
};
