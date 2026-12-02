import { getTranslations, setRequestLocale } from 'next-intl/server';
import { MarketingShell } from '@/components/MarketingShell';
import { Link } from '@/i18n/navigation';

export const dynamic = 'force-dynamic';

export default async function ForProvidersPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Marketing');

  return (
    <MarketingShell title={t('providersTitle')} lede={t('providersLede')}>
      <ul>
        <li>{t('providersPoint1')}</li>
        <li>{t('providersPoint2')}</li>
        <li>{t('providersPoint3')}</li>
      </ul>
      <div className="marketing-actions">
        <Link href="/join?intent=provider" className="button primary">
          {t('providersCta')}
        </Link>
        <Link href="/how-it-works" className="button ghost">
          {t('howTitle')}
        </Link>
      </div>
    </MarketingShell>
  );
}
