/**
 * Canonical public origin for SEO assets (sitemap, OG, robots).
 * Prefer BETTER_AUTH_URL (already the app origin); fall back to Vercel / local.
 */
export function readSiteOrigin(environment: Partial<NodeJS.ProcessEnv> = process.env): string {
  const configured = environment.BETTER_AUTH_URL?.trim()
    || environment.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {
      // fall through
    }
  }

  const vercel = environment.VERCEL_URL?.trim();
  if (vercel) {
    const host = vercel.replace(/^https?:\/\//, '');
    return `https://${host}`;
  }

  return 'http://localhost:3000';
}
