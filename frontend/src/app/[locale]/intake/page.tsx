import { pageMetadata } from '@/lib/seo';
import { headers } from 'next/headers';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import RequirementStudio from '@/components/RequirementStudio';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { readAuthEnvironment } from '@blinkera/config/env';
import { getAuth } from '@/lib/server/auth';

export default async function IntakePage({
  params
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Intake');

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
      <SiteHeader area="customer" signedIn={signedIn} />
      <main className="page">
        <p className="kicker">{t('kicker')}</p>
        <h1 className="page-title">{t('title')}</h1>
        <p className="lede">{t('lede')}</p>
        <RequirementStudio />
      </main>
      <SiteFooter area="customer" />
    </>
  );
}

export const generateMetadata = pageMetadata('/intake');
