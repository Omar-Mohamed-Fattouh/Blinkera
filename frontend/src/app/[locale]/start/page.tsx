import { headers } from 'next/headers';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { readAuthEnvironment } from '@blinkera/config/env';
import { BusinessDiscoveryGuide } from '@/components/BusinessDiscoveryGuide';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { Link } from '@/i18n/navigation';
import { getAuth } from '@/lib/server/auth';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function StartPage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Discovery');

  let signedIn = false;
  if (readAuthEnvironment(process.env).status === 'configured') {
    try {
      signedIn = Boolean(await getAuth().api.getSession({ headers: await headers() }));
    } catch {
      signedIn = false;
    }
  }

  return (
    <>
      <SiteHeader area="marketing" signedIn={signedIn} />
      <main className="page discovery-page">
        <p className="kicker">{t('kicker')}</p>
        <h1 className="page-title">{t('title')}</h1>
        <p className="lede">{t('lede')}</p>
        <p className="notice">{t('honesty')}</p>
        <p className="notice">
          <Link href="/discover" className="button primary">{t('aiDiscoveryCta')}</Link>
        </p>
        <BusinessDiscoveryGuide signedIn={signedIn} />
      </main>
      <SiteFooter area="marketing" />
    </>
  );
}
