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

      <section className="dash-action-banner">
        <div>
          <p className="dash-action-kicker">{t('nextKicker')}</p>
          <h2 className="dash-action-title">
            {!profile ? t('nextStartOnboarding') : metrics.profileCompleteness < 70 ? t('nextContinueOnboarding') : t('nextOpportunities')}
          </h2>
          <p className="dash-action-copy">{t('nextCopy')}</p>
        </div>
        <div className="dash-action-buttons">
          <Link className="button primary" href="/provider/onboarding">{t('openOnboarding')}</Link>
          <Link className="button ghost" href="/provider/recommendations">{t('openRecommendations')}</Link>
          <Link className="button ghost" href="/opportunities">{t('openInbox')}</Link>
        </div>
      </section>

      <ul className="summary-list">
        <li><strong>{t('directory')}:</strong> {metrics.directoryStatus}</li>
        <li><strong>{t('portfolio')}:</strong> {metrics.portfolioItems}</li>
        <li><strong>{t('documents')}:</strong> {metrics.verificationDocuments}</li>
      </ul>

      <h2>{t('recentProposals')}</h2>
      {recentProposals.length === 0 ? (
        <p className="notice">{t('noProposals')}</p>
      ) : (
        <ul className="summary-list">
          {recentProposals.map((row) => (
            <li key={row.id}>
              <Link href={`/proposals/${row.id}`} className="text-link">{row.id.slice(0, 8)}…</Link>
              <span className="muted"> · {row.status} · v{row.currentVersion}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="dash-action-buttons mt-6">
        <Link href="/provider" className="button ghost">{t('openProfileEditor')}</Link>
        <Link href="/provider/portfolio" className="button ghost">{t('openPortfolio')}</Link>
        <Link href="/provider/documents" className="button ghost">{t('openDocuments')}</Link>
      </div>
    </DashboardShell>
  );
}
