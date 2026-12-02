import { getTranslations, setRequestLocale } from 'next-intl/server';
import { isPlatformOpsRole } from '@blinkera/domain/authorization';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { getCeoIntelligenceSnapshot } from '@blinkera/database/ceo-intelligence';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { Link } from '@/i18n/navigation';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { requirePlatformWorkspace } from '@/lib/server/workspace-guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function pct(value: number | null): string {
  if (value == null) {
    return '—';
  }
  return `${Math.round(value * 1000) / 10}%`;
}

function barWidth(value: number, total: number): string {
  if (total <= 0) {
    return '0%';
  }
  return `${Math.max(0, Math.min(100, Math.round((value / total) * 100)))}%`;
}

export default async function BlinkeraCeoPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('CeoIntelligence');
  const query = await searchParams;
  const access = await requirePlatformWorkspace('/blinkera-ceo');
  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/login?next=%2Fblinkera-ceo');
    throw new Error('Expected identity.');
  }

  const staffMode = isPlatformOpsRole(access.role) ? 'ops' : 'ceo';

  let snapshot: Awaited<ReturnType<typeof getCeoIntelligenceSnapshot>> | { status: 'unavailable' };
  try {
    snapshot = await getCeoIntelligenceSnapshot(
      getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
      { userId: identity.userId }
    );
  } catch (error) {
    logServerError('ceo.snapshot_failed', 'admin', error);
    snapshot = { status: 'unavailable' };
  }

  if (snapshot.status === 'forbidden') {
    return (
      <DashboardShell
        area="ops"
        staffMode={staffMode}
        title={t('title')}
        lede={t('forbidden')}
        userName={identity.userName}
        userEmail={identity.userEmail}
        organizationName={identity.organizationName}
        unreadNotificationCount={identity.unreadNotificationCount}
      >
        <p className="notice">{t('forbidden')}</p>
      </DashboardShell>
    );
  }

  if (snapshot.status !== 'ok') {
    return (
      <DashboardShell
        area="ops"
        staffMode={staffMode}
        title={t('title')}
        lede={t('unavailable')}
        userName={identity.userName}
        userEmail={identity.userEmail}
        organizationName={identity.organizationName}
        unreadNotificationCount={identity.unreadNotificationCount}
      >
        <p className="error">{t('unavailable')}</p>
      </DashboardShell>
    );
  }

  const { metrics, funnel, breakdowns, ledger } = snapshot;
  const opportunityTotal = Object.values(breakdowns.opportunitiesByStatus).reduce((sum, value) => sum + value, 0);
  const proposalTotal = Object.values(breakdowns.proposalsByStatus).reduce((sum, value) => sum + value, 0);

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
      <p className="notice">{snapshot.honesty}</p>
      <p className="muted">{t('generatedAt')}: {snapshot.generatedAt}</p>

      <section className="dash-metrics" aria-label={t('metricsLabel')}>
        <article className="dash-metric-card">
          <p className="dash-metric-label">{t('customers')}</p>
          <p className="dash-metric-value">{metrics.customerOrganizations}</p>
        </article>
        <article className="dash-metric-card">
          <p className="dash-metric-label">{t('providers')}</p>
          <p className="dash-metric-value">{metrics.providerOrganizations}</p>
          <p className="dash-metric-hint">{t('listedVerified', { listed: metrics.listedProviders, verified: metrics.verifiedProviders })}</p>
        </article>
        <article className="dash-metric-card">
          <p className="dash-metric-label">{t('projects')}</p>
          <p className="dash-metric-value">{metrics.projects}</p>
        </article>
        <article className="dash-metric-card">
          <p className="dash-metric-label">{t('opportunities')}</p>
          <p className="dash-metric-value">{metrics.opportunities}</p>
          <p className="dash-metric-hint">{t('publishedCount', { count: metrics.publishedOpportunities })}</p>
        </article>
        <article className="dash-metric-card">
          <p className="dash-metric-label">{t('proposals')}</p>
          <p className="dash-metric-value">{metrics.proposals}</p>
        </article>
        <article className="dash-metric-card">
          <p className="dash-metric-label">{t('agreements')}</p>
          <p className="dash-metric-value">{metrics.agreements}</p>
          <p className="dash-metric-hint">{t('recordedCount', { count: metrics.recordedAgreements })}</p>
        </article>
        <article className="dash-metric-card">
          <p className="dash-metric-label">{t('reviews')}</p>
          <p className="dash-metric-value">{metrics.publishedReviews}</p>
        </article>
      </section>

      <section className="dash-panel mt-6">
        <h2>{t('funnelTitle')}</h2>
        <p className="notice">{funnel.honesty}</p>
        <ul className="summary-list">
          <li>{t('publishRate')}: {pct(funnel.publishRate)}</li>
          <li>{t('proposalCoverage')}: {pct(funnel.proposalCoverage)}</li>
          <li>{t('shortlistRate')}: {pct(funnel.shortlistRate)}</li>
          <li>{t('agreementRecordRate')}: {pct(funnel.agreementRecordRate)}</li>
        </ul>
      </section>

      <section className="dash-panel mt-6">
        <h2>{t('breakdownTitle')}</h2>
        <h3>{t('opportunitiesByStatus')}</h3>
        <div className="ceo-bar-list" aria-label={t('opportunitiesByStatus')}>
          {Object.entries(breakdowns.opportunitiesByStatus).map(([key, value]) => (
            <div key={key} className="ceo-bar-row">
              <span>{key}</span>
              <span>{value}</span>
              <span className="ceo-bar-track" aria-hidden="true">
                <span className="ceo-bar-fill" style={{ width: barWidth(value, opportunityTotal) }} />
              </span>
            </div>
          ))}
        </div>
        <h3>{t('proposalsByStatus')}</h3>
        <div className="ceo-bar-list" aria-label={t('proposalsByStatus')}>
          {Object.entries(breakdowns.proposalsByStatus).map(([key, value]) => (
            <div key={key} className="ceo-bar-row">
              <span>{key}</span>
              <span>{value}</span>
              <span className="ceo-bar-track" aria-hidden="true">
                <span className="ceo-bar-fill" style={{ width: barWidth(value, proposalTotal) }} />
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="dash-panel mt-6">
        <h2>{t('ledgerTitle')}</h2>
        <p className="notice">{ledger.honesty}</p>
        <h3>{t('earnedCommission')}</h3>
        {ledger.entryCount === 0 ? (
          <p className="muted">{t('ledgerEmpty')}</p>
        ) : (
          <ul className="summary-list">
            <li>{t('ledgerEntries')}: {ledger.entryCount}</li>
            {ledger.byCurrency.map((row) => (
              <li key={`earned-${row.currency}`}>
                {row.currency}: {row.totalAmount} ({row.entryCount} {t('ledgerEntries')})
              </li>
            ))}
          </ul>
        )}
        <h3>{t('recordedGmv')}</h3>
        {ledger.gmvByCurrency.length === 0 ? (
          <p className="muted">{t('gmvEmpty')}</p>
        ) : (
          <ul className="summary-list">
            {ledger.gmvByCurrency.map((row) => (
              <li key={`gmv-${row.currency}`}>
                {row.currency}: {row.totalAmount} ({row.entryCount} {t('ledgerEntries')})
              </li>
            ))}
          </ul>
        )}
        <h3>{t('collectedReceipts')}</h3>
        {ledger.collectedByCurrency.length === 0 ? (
          <p className="muted">{t('collectedEmpty')}</p>
        ) : (
          <ul className="summary-list">
            {ledger.collectedByCurrency.map((row) => (
              <li key={`collected-${row.currency}`}>
                {row.currency}: {row.totalAmount} ({row.entryCount} {t('ledgerEntries')})
              </li>
            ))}
          </ul>
        )}
        <p className="muted">{ledger.earnedVsCollectedNote}</p>
      </section>

      {snapshot.insights ? (
        <section className="dash-panel mt-6">
          <h2>{t('insightsTitle')}</h2>
          <p className="notice">{snapshot.insights.honesty}</p>
          <p className="muted">{t('adapter')}: {snapshot.insights.adapter}{snapshot.insights.fallbackReason ? ` · ${snapshot.insights.fallbackReason}` : ''}</p>
          <p>{snapshot.insights.narrative}</p>
          <h3>{t('observations')}</h3>
          <ul className="summary-list">
            {snapshot.insights.observations.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <h3>{t('attention')}</h3>
          <ul className="summary-list">
            {snapshot.insights.attentionItems.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {staffMode === 'ops' ? (
        <div className="dash-action-buttons mt-6">
          <Link href="/admin" className="button ghost">{t('backAdmin')}</Link>
          <Link href="/admin/verification" className="button ghost">{t('openVerification')}</Link>
        </div>
      ) : null}
    </DashboardShell>
  );
}
