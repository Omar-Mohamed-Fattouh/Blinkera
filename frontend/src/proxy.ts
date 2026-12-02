import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import createMiddleware from 'next-intl/middleware';
import { routing } from './i18n/routing';

const intlMiddleware = createMiddleware(routing);

const DISCOVERY_HANDOFF_COOKIE = 'blinkera_from_discovery';
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default function proxy(request: NextRequest) {
  const response = intlMiddleware(request);
  const fromDiscovery = request.nextUrl.searchParams.get('fromDiscovery');
  if (fromDiscovery && UUID_RE.test(fromDiscovery)) {
    response.cookies.set(DISCOVERY_HANDOFF_COOKIE, fromDiscovery, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 6
    });
  }
  return response;
}

export const config = {
  matcher: '/((?!api|trpc|_next|_vercel|.*\\..*).*)'
};
