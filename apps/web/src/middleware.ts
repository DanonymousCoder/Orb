import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const STAFF_SESSION_COOKIE = 'orb_staff_session';

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Protect /review and all subpaths
  if (pathname === '/review' || pathname.startsWith('/review/')) {
    const session = request.cookies.get(STAFF_SESSION_COOKIE);
    if (!session || !session.value) {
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
