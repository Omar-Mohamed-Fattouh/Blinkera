import type { MetadataRoute } from 'next';
import { routing } from '@/i18n/routing';
import { readSiteOrigin } from '@/lib/site-url';

/** Public marketing routes only — no auth-gated desks. */
const PUBLIC_PATHS = [
  '',
  '/how-it-works',
  '/for-buyers',
  '/for-providers',
  '/about',
  '/contact',
  '/faq',
  '/terms',
  '/privacy',
  '/login',
  '/register',
  '/start'
] as const;

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = readSiteOrigin();
  const lastModified = new Date();

  return routing.locales.flatMap((locale) =>
    PUBLIC_PATHS.map((path) => ({
      url: `${origin}/${locale}${path}`,
      lastModified,
      changeFrequency: path === '' ? 'weekly' : 'monthly',
      priority: path === '' ? 1 : path.startsWith('/how') || path.startsWith('/for-') ? 0.8 : 0.5
    }))
  );
}
