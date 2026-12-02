import { getTranslations, setRequestLocale } from 'next-intl/server';
import { MarketingShell } from '@/components/MarketingShell';

export const dynamic = 'force-dynamic';

export default async function FaqPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Marketing');

  return (
    <MarketingShell title={t('faqTitle')} lede={t('faqLede')}>
      <h2>{t('faq1Q')}</h2>
      <p>{t('faq1A')}</p>
      <h2>{t('faq2Q')}</h2>
      <p>{t('faq2A')}</p>
      <h2>{t('faq3Q')}</h2>
      <p>{t('faq3A')}</p>
      <h2>{t('faq4Q')}</h2>
      <p>{t('faq4A')}</p>
    </MarketingShell>
  );
}
