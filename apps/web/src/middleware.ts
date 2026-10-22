import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const STAFF_SESSION_COOKIE = 'orb_staff_session';
const SESSION_SECRET =
  process.env.SESSION_SECRET || 'orb-dev-session-secret-change-in-prod-at-least-32-chars';

async function verifyCookieSignature(token: string, secretStr: string = SESSION_SECRET): Promise<boolean> {
  if (!token || typeof token !== 'string') return false;
  const parts = token.trim().split('.');
  if (parts.length !== 2) return false;
  const [data, signature] = parts;
  if (!data || !signature) return false;

  try {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw',
      enc.encode(secretStr),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify', 'sign'],
    );

    const base64 = signature.replace(/-/g, '+').replace(/_/g, '/');
    const pad = base64.length % 4 === 0 ? '' : '='.repeat(4 - (base64.length % 4));
    const binary = atob(base64 + pad);
    const sigBytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      sigBytes[i] = binary.charCodeAt(i);
    }

    const dataBytes = enc.encode(data);
    return await crypto.subtle.verify('HMAC', key, sigBytes, dataBytes);
  } catch {
    return false;
  }
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Protect /review and all subpaths
  if (pathname === '/review' || pathname.startsWith('/review/')) {
    const session = request.cookies.get(STAFF_SESSION_COOKIE);
    if (!session || !session.value) {
      const signinUrl = new URL('/signin', request.url);
      signinUrl.searchParams.set('redirect', pathname);
      return NextResponse.redirect(signinUrl);
    }

    const isValid = await verifyCookieSignature(decodeURIComponent(session.value));
    if (!isValid) {
      const signinUrl = new URL('/signin', request.url);
      signinUrl.searchParams.set('redirect', pathname);
      return NextResponse.redirect(signinUrl);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/review', '/review/:path*'],
};
