import { headers } from 'next/headers';
import { unstable_rethrow } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment, readAuthEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listUserOrganizations } from '@blinkera/database/access';
import { getCeoIntelligenceSnapshot } from '@blinkera/database/ceo-intelligence';
import { isPlatformOpsRole, resolvePlatformStaffNavMode } from '@blinkera/domain/authorization';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { FormField } from '@/components/FormField';
import { PasswordField } from '@/components/PasswordField';
import { PlatformCommandCharts } from '@/components/PlatformCommandCharts';
import { Link } from '@/i18n/navigation';
import { getAuth } from '@/lib/server/auth';
import { signInAction } from '@/lib/server/auth-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized, redirectWithMessage } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const localOwnerEmail = 'omar@blinkera.local';
const localOwnerPassword = 'BlinkeraPlatform1!';

export default async function PlatformPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('PlatformCommand');
  const tAuth = await getTranslations('Auth');
  const tCommon = await getTranslations('Common');
  const query = await searchParams;
  const showLocalPrefill = process.env.NODE_ENV !== 'production';

  if (readAuthEnvironment(process.env).status !== 'configured') {
    return (
      <AuthShell area="ops" title={t('signInTitle')} lede={t('signInLede')}>
        <p className="error" role="alert">{t('unconfigured')}</p>
      </AuthShell>
    );
  }

  let session: Awaited<ReturnType<ReturnType<typeof getAuth>['api']['getSession']>> = null;
  try {
    session = await getAuth().api.getSession({ headers: await headers() });
  } catch (error) {
    logServerError('platform.session_unavailable', 'ops', error);
  }

  if (!session?.user) {
    return (
      <AuthShell area="ops" title={t('signInTitle')} lede={t('signInLede')}>
        <FormMessage error={query.error} notice={query.notice} />
        {showLocalPrefill ? (
          <p className="auth-notice">
            {t('localPrefillHint', {
              email: localOwnerEmail,
              name: 'Omar Fattouh'
            })}
          </p>
        ) : null}
        <form action={signInAction} className="auth-form">
          <input type="hidden" name="next" value="/platform" />
          <FormField
            id="email"
            label={tCommon('email')}
            required
            inputProps={{
              name: 'email',
              type: 'email',
              autoComplete: 'username',
              maxLength: 254,
              defaultValue: showLocalPrefill ? localOwnerEmail : undefined,
              placeholder: tAuth('emailPlaceholder')
            }}
          />
          <PasswordField
            id="password"
            name="password"
            label={tCommon('password')}
            autoComplete="current-password"
            placeholder={tAuth('passwordPlaceholder')}
            defaultValue={showLocalPrefill ? localOwnerPassword : undefined}
          />
          <div className="auth-actions auth-actions-stack">
            <button className="primary auth-submit" type="submit">
              {tCommon('signIn')}
            </button>
          </div>
        </form>
      </AuthShell>
    );
  }

  const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  let memberships: Awaited<ReturnType<typeof listUserOrganizations>> = [];
  try {
    memberships = await listUserOrganizations(database, { userId: session.user.id });
  } catch (error) {
    logServerError('platform.memberships_failed', 'ops', error);
  }

  const platform = memberships.find((org) => org.kind === 'platform');
  if (!platform) {
    await redirectWithMessage('/account', 'error', 'flash.opsNotLinked');
    throw new Error('Platform membership required.');
  }

  if (!isPlatformOpsRole(platform.role)) {
    await redirectWithMessage('/blinkera-ceo', 'error', 'flash.opsAdminRequired');
    throw new Error('Platform owner role required.');
  }

  try {
    await getAuth().api.setActiveOrganization({
      body: { organizationId: platform.id },
      headers: await headers()
    });
  } catch (error) {
    unstable_rethrow(error);
    logServerError('platform.activate_failed', 'ops', error);
  }

  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/platform');
    throw new Error('Expected identity.');
  }

  const staffMode = resolvePlatformStaffNavMode(platform.role);
  let snapshot: Awaited<ReturnType<typeof getCeoIntelligenceSnapshot>> | { status: 'unavailable' };
  try {
    snapshot = await getCeoIntelligenceSnapshot(database, { userId: session.user.id });
  } catch (error) {
    logServerError('platform.snapshot_failed', 'ops', error);
    snapshot = { status: 'unavailable' };
  }

  const metrics = snapshot.status === 'ok' ? snapshot.metrics : null;
  const funnel = [
    { name: t('chartProjects'), value: metrics?.projects ?? 0 },
    { name: t('chartOpportunities'), value: metrics?.opportunities ?? 0 },
    { name: t('chartPublished'), value: metrics?.publishedOpportunities ?? 0 },
    { name: t('chartProposals'), value: metrics?.proposals ?? 0 },
    { name: t('chartAgreements'), value: metrics?.agreements ?? 0 }
  ];
  const organizationMix = [
    { name: t('chartCustomers'), value: metrics?.customerOrganizations ?? 0 },
    { name: t('chartProviders'), value: metrics?.providerOrganizations ?? 0 },
    { name: t('chartVerifiedProviders'), value: metrics?.verifiedProviders ?? 0 }
  ];

  const desks = [
    { href: '/admin', title: t('deskOps'), body: t('deskOpsBody') },
    { href: '/finance', title: t('deskFinance'), body: t('deskFinanceBody') },
    { href: '/ops/inbox', title: t('deskSupport'), body: t('deskSupportBody') },
    { href: '/blinkera-ceo', title: t('deskCeo'), body: t('deskCeoBody') },
    { href: '/admin/commerce', title: t('deskCommerce'), body: t('deskCommerceBody') },
    { href: '/admin/platform', title: t('deskDirectory'), body: t('deskDirectoryBody') }
  ] as const;

  return (
    <DashboardShell
      area="ops"
      staffMode={staffMode}
      title={t('title')}
      lede={t('lede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />

      <section className="platform-owner-banner">
        <p className="platform-owner-name">{identity.userName}</p>
        <p className="muted">{identity.userEmail}</p>
        <p className="notice">{t('ownerScope')}</p>
      </section>

      <section className="platform-metric-strip" aria-label={t('metricsLabel')}>
        <article>
          <strong>{metrics?.projects ?? 0}</strong>
          <span>{t('chartProjects')}</span>
        </article>
        <article>
          <strong>{metrics?.publishedOpportunities ?? 0}</strong>
          <span>{t('chartPublished')}</span>
        </article>
        <article>
          <strong>{metrics?.proposals ?? 0}</strong>
          <span>{t('chartProposals')}</span>
        </article>
        <article>
          <strong>{metrics?.recordedAgreements ?? 0}</strong>
          <span>{t('chartAgreements')}</span>
        </article>
      </section>

      <PlatformCommandCharts
        funnel={funnel}
        organizationMix={organizationMix}
        emptyLabel={t('chartsEmpty')}
      />

      <section className="platform-desk-grid" aria-labelledby="platform-desks-title">
        <h2 id="platform-desks-title">{t('desksTitle')}</h2>
        <div className="platform-desk-cards">
          {desks.map((desk) => (
            <Link key={desk.href} href={desk.href} className="platform-desk-card">
              <strong>{desk.title}</strong>
              <span>{desk.body}</span>
            </Link>
          ))}
        </div>
      </section>
    </DashboardShell>
  );
}
