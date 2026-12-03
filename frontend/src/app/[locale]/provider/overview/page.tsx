import { getTranslations, setRequestLocale } from 'next-intl/server';
import { unstable_rethrow } from 'next/navigation';
import { verificationBadgeLabel } from '@blinkera/domain/provider-types';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { getProviderWorkspaceOverview } from '@blinkera/database/provider-overview';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { Link } from '@/i18n/navigation';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { readActiveOrganization } from '@/lib/server/organization-session';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function ProviderOverviewPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('ProviderWorkspace');
  const query = await searchParams;
  const access = await readActiveOrganization();
  if (access.status === 'anonymous') {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }
  if (access.status !== 'ready') {
    return <WorkspaceNotice title={t('overviewTitle')} status={access.status} area="provider" />;
  }
  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }

  let overview: Awaited<ReturnType<typeof getProviderWorkspaceOverview>> | { status: 'unavailable' };
  try {
    overview = await getProviderWorkspaceOverview(
      getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
      { userId: access.userId, organizationId: access.organizationId }
    );
  } catch (error) {
    unstable_rethrow(error);
    logServerError('provider.overview_failed', 'provider', error);
    overview = { status: 'unavailable' };
  }

  if (overview.status === 'forbidden') {
    return (
      <DashboardShell
        area="provider"
        title={t('overviewTitle')}
        lede={t('forbidden')}
        userName={identity.userName}
        userEmail={identity.userEmail}
        organizationName={identity.organizationName}
        unreadNotificationCount={identity.unreadNotificationCount}
      >
        <Link href="/account">{t('openAccount')}</Link>
      </DashboardShell>
    );
  }
  if (overview.status !== 'ok') {
    return (
      <DashboardShell
        area="provider"
        title={t('overviewTitle')}
        lede={t('unavailable')}
        userName={identity.userName}
        userEmail={identity.userEmail}
        organizationName={identity.organizationName}
        unreadNotificationCount={identity.unreadNotificationCount}
      >
        <p className="error" role="alert">{t('unavailable')}</p>
      </DashboardShell>
    );
  }

  const { metrics, recentProposals, profile } = overview;

  return (
    <DashboardShell
      area="provider"
      title={t('overviewTitle')}
      lede={t('overviewLede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />

      <div className="dash-layout-split">
        <div className="dash-layout-main">
          <section className="dash-next-strip">
            <div>
              <p className="dash-next-strip-kicker">{t('nextKicker')}</p>
              <h2 className="dash-next-strip-title">
                {!profile
                  ? t('nextStartOnboarding')
                  : metrics.profileCompleteness < 70
                    ? t('nextContinueOnboarding')
                    : t('nextOpportunities')}
              </h2>
              <p className="dash-next-strip-copy">{t('nextCopy')}</p>
            </div>
            <div className="dash-feed-actions">
              <Link className="button primary" href="/provider/onboarding">{t('openOnboarding')}</Link>
              <Link className="button ghost" href="/opportunities">{t('openInbox')}</Link>
            </div>
          </section>

          <section className="dash-metrics" aria-label={t('metricsLabel')}>
            <article className="dash-metric-card">
              <p className="dash-metric-label">{t('completeness')}</p>
              <p className="dash-metric-value">{metrics.profileCompleteness}%</p>
            </article>
            <article className="dash-metric-card">
              <p className="dash-metric-label">{t('matches')}</p>
              <p className="dash-metric-value">{metrics.matchedOpportunities}</p>
            </article>
            <article className="dash-metric-card">
              <p className="dash-metric-label">{t('proposals')}</p>
              <p className="dash-metric-value">{metrics.proposals}</p>
              <p className="dash-metric-hint">{t('pendingProposals', { count: metrics.pendingProposals })}</p>
            </article>
            <article className="dash-metric-card">
              <p className="dash-metric-label">{t('verification')}</p>
              <p className="dash-metric-value" style={{ fontSize: '1rem' }}>
                {verificationBadgeLabel(metrics.verificationStatus as 'unverified')}
              </p>
            </article>
          </section>

          <section className="dash-section">
            <div className="dash-section-head">
              <h2>{t('recentProposals')}</h2>
            </div>
            {recentProposals.length === 0 ? (
              <p className="notice">{t('noProposals')}</p>
            ) : (
              <ul className="dash-feed">
                {recentProposals.map((row) => (
                  <li key={row.id} className="dash-feed-item">
                    <div>
                      <span className="dash-status is-neutral">{row.status}</span>
                      <h3 className="dash-feed-title">{row.id.slice(0, 8)}…</h3>
                      <p className="dash-feed-meta">
                        <span>v{row.currentVersion}</span>
                      </p>
                    </div>
                    <div className="dash-feed-actions">
                      <Link href={`/proposals/${row.id}`} className="button primary">
                        {t('openInbox')}
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="dash-layout-aside">
          <div className="dash-aside-card">
            <h2>{t('directory')}</h2>
            <p>{metrics.directoryStatus}</p>
            <p>{t('portfolio')}: {metrics.portfolioItems}</p>
            <p>{t('documents')}: {metrics.verificationDocuments}</p>
            <ul className="dash-aside-links">
              <li><Link href="/provider">{t('openProfileEditor')}</Link></li>
              <li><Link href="/provider/portfolio">{t('openPortfolio')}</Link></li>
              <li><Link href="/provider/documents">{t('openDocuments')}</Link></li>
              <li><Link href="/provider/recommendations">{t('openRecommendations')}</Link></li>
            </ul>
          </div>
        </aside>
      </div>
    </DashboardShell>
  );
}
