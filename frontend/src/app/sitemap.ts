import type { MetadataRoute } from 'next';
import { routing } from '@/i18n/routing';
import { readSiteOrigin } from '@/lib/site-url';
import { indexablePaths } from '@/lib/seo';

/** Public marketing routes only — no authentication or workspace pages. */
export default function sitemap(): MetadataRoute.Sitemap {
  const origin = readSiteOrigin();

  return routing.locales.flatMap((locale) =>
    indexablePaths.map((path) => ({
      url: `${origin}/${locale}${path}`,
      changeFrequency: path === '' ? 'weekly' as const : 'monthly' as const,
      priority: path === '' ? 1 : path.startsWith('/how') || path.startsWith('/for-') ? 0.8 : 0.5,
      alternates: {
        languages: {
          en: `${origin}/en${path}`,
          ar: `${origin}/ar${path}`,
          'x-default': `${origin}/en${path}`
        }
      }
    }))
  );
}
