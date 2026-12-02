import { getTranslations, setRequestLocale } from 'next-intl/server';
import { MarketingShell } from '@/components/MarketingShell';
import { Link } from '@/i18n/navigation';

export const dynamic = 'force-dynamic';

export default async function ForBuyersPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Marketing');

  return (
    <MarketingShell title={t('buyersTitle')} lede={t('buyersLede')}>
      <ul>
        <li>{t('buyersPoint1')}</li>
        <li>{t('buyersPoint2')}</li>
        <li>{t('buyersPoint3')}</li>
      </ul>
      <div className="marketing-actions">
        <Link href="/join?intent=customer" className="button primary">
          {t('buyersCta')}
        </Link>
        <Link href="/how-it-works" className="button ghost">
          {t('howTitle')}
        </Link>
      </div>
    </MarketingShell>
  );
}
