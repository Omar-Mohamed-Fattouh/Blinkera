import type { MetadataRoute } from 'next';
import { readSiteOrigin } from '@/lib/site-url';

export default function robots(): MetadataRoute.Robots {
  const origin = readSiteOrigin();
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/en/', '/ar/'],
        disallow: [
          '/en/account',
          '/ar/account',
          '/en/admin',
          '/ar/admin',
          '/en/ops',
          '/ar/ops',
          '/en/finance',
          '/ar/finance',
          '/en/dev',
          '/ar/dev',
          '/en/messages',
          '/ar/messages',
          '/en/support',
          '/ar/support',
          '/en/transactions',
          '/ar/transactions',
          '/en/disputes',
          '/ar/disputes',
          '/en/blinkera-ceo',
          '/ar/blinkera-ceo'
        ]
      }
    ],
    sitemap: `${origin}/sitemap.xml`,
    host: origin
  };
}
