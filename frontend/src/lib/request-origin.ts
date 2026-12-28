export function isCrossSiteApiMutation(request: Request): boolean {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method.toUpperCase())) return false;
  const url = new URL(request.url);
  const path = url.pathname;
  if (!path.startsWith('/api/')) return false;

  // Webhooks authenticate signed payloads. Better Auth enforces its own trusted origins.
  if (
    path === '/api/payments/stripe/webhook' ||
    path === '/api/payments/sandbox/webhook' ||
    (path.startsWith('/api/auth/') && path !== '/api/auth/sign-in/google')
  ) {
    return false;
  }

  const fetchSite = request.headers.get('sec-fetch-site');
  if (fetchSite === 'cross-site') return true;

  const origin = request.headers.get('origin');
  if (!origin) return false;
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return true;
  }

  const allowed = new Set<string>([url.origin]);
  const host = request.headers.get('host');
  if (host) {
    allowed.add(`${url.protocol}//${host}`);
    const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
    if (forwardedProto === 'https' || forwardedProto === 'http') {
      allowed.add(`${forwardedProto}://${host}`);
    }
  }
  const configured = process.env.BETTER_AUTH_URL;
  if (configured) {
    try {
      allowed.add(new URL(configured).origin);
    } catch {
      // An invalid configuration does not add a trusted origin.
    }
  }
  return !allowed.has(parsed.origin);
}
