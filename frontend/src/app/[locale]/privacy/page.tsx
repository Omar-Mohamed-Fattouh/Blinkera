import { getTranslations, setRequestLocale } from 'next-intl/server';
import { MarketingShell } from '@/components/MarketingShell';

export const dynamic = 'force-dynamic';

export default async function PrivacyPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Marketing');

  return (
    <MarketingShell title={t('privacyTitle')} lede={t('privacyLede')}>
      <p>{t('privacyBody1')}</p>
      <p>{t('privacyBody2')}</p>
      <p>{t('privacyBody3')}</p>
      <p className="marketing-note">{t('privacyNote')}</p>
    </MarketingShell>
  );
}
