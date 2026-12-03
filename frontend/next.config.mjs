import { resolve } from 'node:path';
import createNextIntlPlugin from 'next-intl/plugin';

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  serverActions: {
    bodySizeLimit: '3mb'
  },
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
};

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

export default withNextIntl(nextConfig);
