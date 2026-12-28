import { pageMetadata } from '@/lib/seo';
import { setRequestLocale } from 'next-intl/server';
import { EmailVerification } from '@/components/EmailVerification';

export const dynamic = 'force-dynamic';

export default async function VerifyEmailPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <EmailVerification locale={locale} path="/account/verify-email" query={await searchParams} />;
}

export const generateMetadata = pageMetadata('/account/verify-email');
