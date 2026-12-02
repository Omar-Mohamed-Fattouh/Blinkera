import { headers } from 'next/headers';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { safeWorkspacePath } from '@blinkera/contracts/auth';
import { readAuthEnvironment } from '@blinkera/config/env';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { OrganizationCreateForm } from '@/components/OrganizationCreateForm';
import { getAuth } from '@/lib/server/auth';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { readSignupIntent } from '@/lib/server/signup-intent';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function NewOrganizationPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; kind?: string; next?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Org');
  const query = await searchParams;
  const intent = await readSignupIntent();
  const preferredKind =
    query.kind === 'provider' || (!query.kind && intent === 'provider')
      ? 'provider'
      : 'customer';
  const nextPath = safeWorkspacePath(query.next);

  if (readAuthEnvironment(process.env).status !== 'configured') {
    await redirectLocalized('/account');
  }

  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) {
    await redirectLocalized(`/login?next=${encodeURIComponent(`/organizations/new?kind=${preferredKind}`)}`);
    throw new Error('Expected authenticated session.');
  }
  if (!session.user.emailVerified) {
    await redirectLocalized('/account');
    throw new Error('Expected verified email.');
  }

  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/login');
    throw new Error('Expected identity.');
  }

  return (
    <DashboardShell
      area={preferredKind === 'provider' ? 'provider' : 'customer'}
      title={t('createTitle')}
      lede={preferredKind === 'customer' ? t('createBuyerLede') : t('createProviderLede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} />

      <section className="dash-action-banner">
        <div>
          <p className="dash-action-kicker">{t('journeyKicker')}</p>
          <h2 className="dash-action-title">
            {preferredKind === 'customer' ? t('buyerJourneyTitle') : t('providerJourneyTitle')}
          </h2>
          <p className="dash-action-copy">
            {preferredKind === 'customer' ? t('buyerJourneyCopy') : t('providerJourneyCopy')}
          </p>
        </div>
      </section>

      <OrganizationCreateForm preferredKind={preferredKind} lockedKind nextPath={nextPath} />
    </DashboardShell>
  );
}
