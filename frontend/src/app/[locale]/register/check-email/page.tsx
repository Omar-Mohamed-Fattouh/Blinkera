import { pageMetadata } from '@/lib/seo';
import { setRequestLocale } from 'next-intl/server';
import { EmailVerification } from '@/components/EmailVerification';

export const dynamic = 'force-dynamic';

export default async function CheckEmailPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <EmailVerification locale={locale} path="/register/check-email" query={await searchParams} />;
}

export const generateMetadata = pageMetadata('/register/check-email');
