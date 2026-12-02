import { getTranslations, setRequestLocale } from 'next-intl/server';
import { MarketingShell } from '@/components/MarketingShell';
import { Link } from '@/i18n/navigation';

export const dynamic = 'force-dynamic';

export default async function HowItWorksPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Marketing');

  return (
    <MarketingShell title={t('howTitle')} lede={t('howLede')}>
      <h2>{t('howStep1Title')}</h2>
      <p>{t('howStep1Body')}</p>
      <h2>{t('howStep2Title')}</h2>
      <p>{t('howStep2Body')}</p>
      <h2>{t('howStep3Title')}</h2>
      <p>{t('howStep3Body')}</p>
      <h2>{t('howStep4Title')}</h2>
      <p>{t('howStep4Body')}</p>
      <div className="marketing-actions">
        <Link href="/join?intent=customer" className="button primary">
          {t('howCtaBuyer')}
        </Link>
        <Link href="/join?intent=provider" className="button ghost">
          {t('howCtaProvider')}
        </Link>
      </div>
    </MarketingShell>
  );
}
