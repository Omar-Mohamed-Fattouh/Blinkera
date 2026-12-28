import type { MetadataRoute } from 'next';
import { readSiteOrigin } from '@/lib/site-url';

export default function robots(): MetadataRoute.Robots {
  const origin = readSiteOrigin();
  return {
    rules: [
      {
        userAgent: '*',
        // Private pages remain crawlable so search engines can read their noindex
        // directives. Authentication on the server protects the underlying data.
        allow: '/',
        disallow: ['/api/']
      }
    ],
    sitemap: `${origin}/sitemap.xml`,
    host: origin
  };
}
