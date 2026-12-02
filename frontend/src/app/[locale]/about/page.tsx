import { getTranslations, setRequestLocale } from 'next-intl/server';
import { MarketingShell } from '@/components/MarketingShell';

export const dynamic = 'force-dynamic';

export default async function AboutPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Marketing');

  return (
    <MarketingShell title={t('aboutTitle')} lede={t('aboutLede')}>
      <p>{t('aboutBody1')}</p>
      <p>{t('aboutBody2')}</p>
    </MarketingShell>
  );
}
