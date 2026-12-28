import { NextResponse, type NextRequest } from 'next/server';
import { isCrossSiteApiMutation } from './lib/request-origin';
import createMiddleware from 'next-intl/middleware';
import { routing } from './i18n/routing';
import { isIndexablePath } from './lib/seo';

const intlMiddleware = createMiddleware(routing);

const DISCOVERY_HANDOFF_COOKIE = 'blinkera_from_discovery';
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default function proxy(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith('/api/')) {
    if (isCrossSiteApiMutation(request)) {
      return NextResponse.json(
        { error: 'Cross-site requests are not allowed.' },
        { status: 403, headers: { 'Cache-Control': 'no-store' } }
      );
    }
    const response = NextResponse.next();
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
    return response;
  }

  const response = intlMiddleware(request);
  if (request.nextUrl.pathname !== '/' && !isIndexablePath(request.nextUrl.pathname)) {
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  }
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
  matcher: ['/((?!api|trpc|_next|_vercel|.*\\..*).*)', '/api/:path*']
};
