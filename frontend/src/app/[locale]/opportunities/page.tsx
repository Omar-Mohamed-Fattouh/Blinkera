import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listMatchedOpportunitiesForProvider } from '@blinkera/database/opportunities';
import { getProviderProfile } from '@blinkera/database/providers';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { Link } from '@/i18n/navigation';
import {
  categoryLabel,
  categoryRoleLabel,
  providerProfileStatusLabel
} from '@/lib/i18n/marketplace-labels';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { listOpportunitiesViaMarketplaceApi } from '@/lib/server/marketplace-api';
import { readActiveOrganization } from '@/lib/server/organization-session';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function ProviderOpportunitiesPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Opportunities');
  const tLabels = await getTranslations('MarketplaceLabels');
  const query = await searchParams;
  const access = await readActiveOrganization();
  if (access.status === 'anonymous') {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }
  if (access.status !== 'ready') {
    return <WorkspaceNotice title={t('title')} status={access.status} area="provider" />;
  }

  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }

  let unavailable = false;
  let forbidden = false;
  let listSource: 'nest' | 'bff' = 'bff';
  let profileStatus: string | null = null;
  let categoryLabels: string[] = [];
  let rows: Array<{
    id: string;
    title: string;
    publicBrief: string;
    categorySlug: string | null;
    matchStatus: string;
    publishedAt: Date | null;
    eligibilityReason: string;
  }> = [];

  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    const [apiResult, profileResult] = await Promise.all([
      listOpportunitiesViaMarketplaceApi({ limit: 50 }),
      getProviderProfile(database, {
        userId: access.userId,
        organizationId: access.organizationId
      })
    ]);

    if (apiResult.status === 'ok') {
      listSource = 'nest';
      rows = apiResult.rows.map((row) => ({
        id: row.id,
        title: row.title,
        publicBrief: row.publicBrief,
        categorySlug: row.categorySlug,
        matchStatus: row.matchStatus,
        publishedAt: row.publishedAt ? new Date(row.publishedAt) : null,
        eligibilityReason: row.eligibilityReason
      }));
    } else if (apiResult.status === 'forbidden') {
      forbidden = true;
    } else {
      const result = await listMatchedOpportunitiesForProvider(database, {
        userId: access.userId,
        organizationId: access.organizationId,
        limit: 50
      });
      if (result.status === 'forbidden') {
        forbidden = true;
      } else {
        rows = result.rows;
      }
    }

    if (profileResult.status === 'ok') {
      profileStatus = profileResult.profile.status;
      categoryLabels = profileResult.categories;
    } else if (profileResult.status === 'missing') {
      profileStatus = null;
    }
  } catch (error) {
    logServerError('opportunity.provider_list_failed', 'opportunities', error);
    unavailable = true;
  }

  const needsListing = profileStatus !== 'listed';

  return (
    <DashboardShell
      area="provider"
      title={t('title')}
      lede={t('lede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />
      {unavailable ? <p className="error" role="alert">{t('listUnavailable')}</p> : null}
      {forbidden ? <p className="error" role="alert">{t('listForbidden')}</p> : null}
      {!unavailable && !forbidden && listSource === 'nest' ? (
        <p className="muted" role="status">{t('loadedViaApi')}</p>
      ) : !unavailable && !forbidden ? (
        <p className="muted" role="status">{t('loadedViaBff')}</p>
      ) : null}

      <section className="dash-metrics" aria-label={t('queueLabel')}>
        <article className="dash-metric-card">
          <p className="dash-metric-label">{t('metricMatches')}</p>
          <p className="dash-metric-value">{rows.length}</p>
          <p className="dash-metric-hint">{t('metricMatchesHint')}</p>
        </article>
        <article className="dash-metric-card">
          <p className="dash-metric-label">{t('metricProfile')}</p>
          <p className="dash-metric-value">
            {profileStatus
              ? providerProfileStatusLabel(tLabels, profileStatus)
              : t('profileMissing')}
          </p>
          <p className="dash-metric-hint">
            {categoryLabels.length > 0
              ? categoryLabels.map((slug) => categoryLabel(tLabels, slug)).join(' · ')
              : t('noCategoriesYet')}
          </p>
        </article>
      </section>

      {needsListing && !forbidden ? (
        <section className="dash-next-strip is-warn">
          <div>
            <p className="dash-next-strip-kicker">{t('listNeededKicker')}</p>
            <h2 className="dash-next-strip-title">{t('listNeededTitle')}</h2>
            <p className="dash-next-strip-copy">{t('listNeededCopy')}</p>
          </div>
          <div className="dash-feed-actions">
            <Link className="button primary" href="/provider">{t('openProfile')}</Link>
          </div>
        </section>
      ) : null}

      {!forbidden && rows.length === 0 ? (
        <p className="notice">
          {needsListing ? t('emptyNeedsList') : t('emptyListed')}
        </p>
      ) : null}

      {rows.length > 0 ? (
        <ul className="dash-feed">
          {rows.map((row) => (
            <li key={row.id} className="dash-feed-item">
              <div>
                <span className="dash-status is-ok">
                  {t.has(`match.${row.matchStatus}`)
                    ? t(`match.${row.matchStatus}`)
                    : row.matchStatus.replaceAll('_', ' ')}
                </span>
                <h3 className="dash-feed-title">
                  {row.categorySlug
                    ? categoryLabel(tLabels, row.categorySlug)
                    : row.title}
                </h3>
                <p className="dash-feed-meta">
                  <span>{categoryRoleLabel(tLabels, row.categorySlug)}</span>
                  {row.publishedAt ? (
                    <span>
                      {new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(
                        row.publishedAt instanceof Date
                          ? row.publishedAt
                          : new Date(row.publishedAt)
                      )}
                    </span>
                  ) : null}
                </p>
                <p className="dash-feed-meta line-clamp-2">{row.publicBrief}</p>
              </div>
              <div className="dash-feed-actions">
                <Link className="button primary" href={`/opportunities/${row.id}`}>
                  {t('openOpportunity')}
                </Link>
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="dash-feed-actions">
        <Link className="button ghost" href="/provider">{t('openProfile')}</Link>
        <Link className="button ghost" href="/proposals">{t('viewProposals')}</Link>
      </div>
    </DashboardShell>
  );
}
