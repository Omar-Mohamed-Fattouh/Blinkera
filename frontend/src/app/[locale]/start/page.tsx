import { pageMetadata } from '@/lib/seo';
import { headers } from 'next/headers';
import { LockKeyhole } from 'lucide-react';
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
      <main className="page discovery-page pub-start">
        <div className="pub-start-hero">
          <div className="pub-start-copy">
            <h1 className="page-title">{t('title')}</h1>
            <p className="lede">{t('lede')}</p>
            <p className="pub-start-note"><LockKeyhole aria-hidden="true" />{t('honesty')}</p>
          </div>
        </div>
        <div className="pub-start-alternative">
          <div>
            <h2>{locale === 'ar' ? 'تفضّل أن تبدأ بمحادثة؟' : 'Prefer to start with a conversation?'}</h2>
            <p>{locale === 'ar' ? 'اشرح ما تفكر فيه بكلماتك واستكشف أفكار المشاريع.' : 'Describe what you have in mind in your own words and explore business ideas.'}</p>
          </div>
          <Link href="/discover" className="button primary">{t('aiDiscoveryCta')}</Link>
        </div>
        <div className="pub-start-guide">
          <BusinessDiscoveryGuide signedIn={signedIn} />
        </div>
      </main>
      <SiteFooter area="marketing" />
    </>
  );
}

export const generateMetadata = pageMetadata('/start');
