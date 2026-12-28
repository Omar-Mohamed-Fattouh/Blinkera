import { resolve } from 'node:path';
import createNextIntlPlugin from 'next-intl/plugin';

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: [
    '@blinkera/ai',
    '@blinkera/auth',
    '@blinkera/config',
    '@blinkera/contracts',
    '@blinkera/database',
    '@blinkera/domain'
  ],
  turbopack: {
    root: resolve(import.meta.dirname, '../..'),
  },
  poweredByHeader: false,
  compress: true,
  async headers() {
    const common = [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      {
        key: 'Permissions-Policy',
        value: 'camera=(), microphone=(self), geolocation=(), payment=(self "https://js.stripe.com")'
      }
    ];
    if (process.env.NODE_ENV === 'production') {
      common.push({ key: 'Strict-Transport-Security', value: 'max-age=31536000' });
    }
    return [
      { source: '/:path*', headers: common },
      {
        // File responses define their own restrictive sandbox policy.
        source: '/((?!api/attachments/|api/provider-ecosystem/files/).*)',
        headers: [
          {
            key: 'Content-Security-Policy',
            value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'"
          }
        ]
      },
      {
        source: '/api/:path*',
        headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }]
      }
    ];
  }
};

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

export default withNextIntl(nextConfig);
