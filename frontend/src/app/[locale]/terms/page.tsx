import { getTranslations, setRequestLocale } from 'next-intl/server';
import { MarketingShell } from '@/components/MarketingShell';

export const dynamic = 'force-dynamic';

export default async function TermsPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Marketing');

  return (
    <MarketingShell title={t('termsTitle')} lede={t('termsLede')}>
      <p>{t('termsBody1')}</p>
      <p>{t('termsBody2')}</p>
      <p>{t('termsBody3')}</p>
      <p className="marketing-note">{t('termsNote')}</p>
    </MarketingShell>
  );
}
