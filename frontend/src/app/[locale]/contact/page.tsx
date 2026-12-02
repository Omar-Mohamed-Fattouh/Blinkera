import { getTranslations, setRequestLocale } from 'next-intl/server';
import { MarketingShell } from '@/components/MarketingShell';
import { Link } from '@/i18n/navigation';

export const dynamic = 'force-dynamic';

export default async function ContactPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Marketing');

  return (
    <MarketingShell title={t('contactTitle')} lede={t('contactLede')}>
      <p>{t('contactBody')}</p>
      <div className="marketing-actions">
        <Link href="/support" className="button primary">
          {t('contactSupport')}
        </Link>
        <Link href="/join" className="button ghost">
          {t('contactJoin')}
        </Link>
      </div>
    </MarketingShell>
  );
}
