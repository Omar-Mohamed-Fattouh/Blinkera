import { headers } from 'next/headers';
import { readAuthEnvironment } from '@blinkera/config/env';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { getAuth } from '@/lib/server/auth';

export async function MarketingShell({
  title,
  lede,
  children
}: {
  title: string;
  lede: string;
  children: React.ReactNode;
}) {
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
      <main className="marketing-page">
        <article className="marketing-article reveal">
          <header className="marketing-article-head">
            <h1 className="marketing-title">{title}</h1>
            <p className="marketing-lede">{lede}</p>
          </header>
          <div className="marketing-prose">{children}</div>
        </article>
      </main>
      <SiteFooter area="marketing" />
    </>
  );
}
