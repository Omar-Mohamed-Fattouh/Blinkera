import { headers } from 'next/headers';
import RequirementStudio from '@/components/RequirementStudio';
import { SiteFooter } from '@/components/SiteFooter';
import { SiteHeader } from '@/components/SiteHeader';
import { readAuthEnvironment } from '@blinkera/config/env';
import { getAuth } from '@/lib/server/auth';

export default async function IntakePage() {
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
        <p className="kicker">Customer workspace</p>
        <h1 className="page-title">Describe the business outcome</h1>
        <p className="lede">
          This draft tool validates input and stores unpublished request drafts. It is not live AI matching and does not publish opportunities.
        </p>
        <RequirementStudio />
      </main>
      <SiteFooter area="customer" />
    </>
  );
}
