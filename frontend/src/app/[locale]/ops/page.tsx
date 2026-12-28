import { pageMetadata } from '@/lib/seo';
import { setRequestLocale } from 'next-intl/server';
import { redirectLocalized } from '@/lib/server/locale-redirect';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/** Legacy ops entry — platform command center is canonical at /platform. */
export default async function OpsPortalPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  await redirectLocalized('/platform');
}

export const generateMetadata = pageMetadata('/ops');
