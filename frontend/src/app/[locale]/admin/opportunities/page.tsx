import { getTranslations, setRequestLocale } from 'next-intl/server';
import { isOpportunityStatus, opportunityStatuses } from '@blinkera/domain/opportunities';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listOpportunitiesForOps } from '@blinkera/database/opportunities';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { Link } from '@/i18n/navigation';
import {
  categoryLabel,
  categoryRoleLabel,
  opportunityStatusLabel
} from '@/lib/i18n/marketplace-labels';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { listOpsOpportunitiesViaMarketplaceApi } from '@/lib/server/marketplace-api';
import { OPS_LIST_PAGE_SIZE, opsListHref, parseOpsListPage } from '@/lib/ops-list-query';
import { requirePlatformWorkspace } from '@/lib/server/workspace-guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type OpportunityRow = {
  id: string;
  title: string;
  status: string;
  categorySlug: string | null;
  customerOrganizationName: string;
  projectId: string;
  projectName: string;
};

export default async function AdminOpportunitiesPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string; status?: string; page?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Admin');
  const tLabels = await getTranslations('MarketplaceLabels');
  const query = await searchParams;
  await requirePlatformWorkspace('/admin/opportunities');
  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/ops');
    throw new Error('Expected identity.');
  }

  const statusFilter = query.status && isOpportunityStatus(query.status) ? query.status : null;
  const { page, limit, offset } = parseOpsListPage(query.page, OPS_LIST_PAGE_SIZE);

  let unavailable = false;
  let rows: OpportunityRow[] = [];
  let total = 0;
  let dataSource: 'nest' | 'bff' = 'bff';

  try {
    const apiResult = await listOpsOpportunitiesViaMarketplaceApi({
      limit,
      offset,
      status: statusFilter
    });
    if (apiResult.status === 'ok') {
      rows = apiResult.rows as OpportunityRow[];
      total = apiResult.total;
      dataSource = 'nest';
    } else {
      const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
      const result = await listOpportunitiesForOps(database, {
        userId: identity.userId,
        limit,
        offset,
        status: statusFilter ?? undefined
      });
      if (result.status === 'ok') {
        rows = result.rows as OpportunityRow[];
        total = result.total;
        dataSource = 'bff';
      } else if (result.status === 'forbidden') {
        unavailable = true;
      }
    }
  } catch (error) {
    logServerError('admin.opportunities_list_failed', 'admin', error);
    unavailable = true;
  }

  const packs = new Map<string, {
    projectName: string;
    customerOrganizationName: string;
    opportunities: OpportunityRow[];
  }>();
  for (const row of rows) {
    const pack = packs.get(row.projectId) ?? {
      projectName: row.projectName,
      customerOrganizationName: row.customerOrganizationName,
      opportunities: []
    };
    pack.opportunities.push(row);
    packs.set(row.projectId, pack);
  }

  const draftCount = rows.filter((row) => row.status === 'draft').length;
  const publishedCount = rows.filter((row) => row.status === 'published').length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const hasPrev = page > 1;
  const hasNext = page < totalPages;

  return (
    <DashboardShell
      area="ops"
      title={t('allOpportunities')}
      lede={t('opportunitiesPackLede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />
      {unavailable ? <p className="error" role="alert">{t('listUnavailable')}</p> : null}
      {!unavailable ? (
        <p className="muted">
          {dataSource === 'nest' ? t('loadedViaApi') : t('loadedViaBff')}
        </p>
      ) : null}

      <form method="get" className="ops-req-form" aria-label={t('filterLabel')}>
        <label>
          <span>{t('filterStatus')}</span>
          <select name="status" defaultValue={statusFilter ?? ''}>
            <option value="">{t('filterAllStatuses')}</option>
            {opportunityStatuses.map((status) => (
              <option key={status} value={status}>{opportunityStatusLabel(tLabels, status)}</option>
            ))}
          </select>
        </label>
        <button className="ghost" type="submit">{t('applyFilters')}</button>
        {statusFilter ? (
          <Link className="button ghost" href="/admin/opportunities">{t('clearFilters')}</Link>
        ) : null}
      </form>

      <div className="dash-action-buttons" aria-label={t('quickFiltersLabel')}>
        <Link className={`button ghost${statusFilter === 'draft' ? ' is-active' : ''}`} href="/admin/opportunities?status=draft">
          {t('quickFilterDraft')}
        </Link>
        <Link className={`button ghost${statusFilter === 'published' ? ' is-active' : ''}`} href="/admin/opportunities?status=published">
          {t('quickFilterPublished')}
        </Link>
        <Link className="button ghost" href="/admin">{t('backOps')}</Link>
      </div>

      <section className="dash-metrics" aria-label={t('queueLabel')}>
        <article className="dash-metric-card">
          <p className="dash-metric-label">{t('metricTotal')}</p>
          <p className="dash-metric-value">{total}</p>
          <p className="dash-metric-hint">{t('metricPageHint', { page, totalPages })}</p>
        </article>
        <article className="dash-metric-card">
          <p className="dash-metric-label">{t('metricPacks')}</p>
          <p className="dash-metric-value">{packs.size}</p>
          <p className="dash-metric-hint">{t('metricPacksHint')}</p>
        </article>
        <article className="dash-metric-card">
          <p className="dash-metric-label">{t('metricDraft')}</p>
          <p className="dash-metric-value">{draftCount}</p>
        </article>
        <article className="dash-metric-card">
          <p className="dash-metric-label">{t('metricPublished')}</p>
          <p className="dash-metric-value">{publishedCount}</p>
        </article>
      </section>

      {packs.size === 0 ? (
        <section className="dash-panel" aria-live="polite">
          <h2>{statusFilter ? t('opportunitiesEmptyFilteredTitle') : t('opportunitiesEmptyTitle')}</h2>
          <p className="notice">
            {statusFilter
              ? t('opportunitiesEmptyFiltered', {
                status: opportunityStatusLabel(tLabels, statusFilter)
              })
              : t('opportunitiesEmpty')}
          </p>
          <div className="dash-action-buttons">
            {statusFilter ? (
              <Link className="button primary" href="/admin/opportunities">{t('clearFilters')}</Link>
            ) : (
              <Link className="button primary" href="/admin">{t('openPrepareQueue')}</Link>
            )}
          </div>
        </section>
      ) : (
        <div className="project-pack-list">
          {[...packs.entries()].map(([projectId, pack]) => (
            <section key={projectId} className="ops-work-card project-pack">
              <div className="ops-work-card-head">
                <div>
                  <p className="ops-work-kicker">{t('projectPackBadge')}</p>
                  <h2>{pack.projectName}</h2>
                  <p className="ops-work-meta">
                    {t('customer')}: {pack.customerOrganizationName}
                    {' · '}
                    {t('packNeedsCount', { count: pack.opportunities.length })}
                  </p>
                </div>
              </div>
              <ul className="ops-card-list">
                {pack.opportunities.map((opportunity) => (
                  <li key={opportunity.id} className="ops-mini-card">
                    <div className="ops-work-card-head">
                      <div>
                        <p className={`ops-status-pill is-${opportunity.status === 'draft' ? 'warn' : 'ok'}`}>
                          {opportunityStatusLabel(tLabels, opportunity.status)}
                        </p>
                        <strong>
                          {opportunity.categorySlug
                            ? categoryLabel(tLabels, opportunity.categorySlug)
                            : opportunity.title}
                        </strong>
                        <p className="ops-work-meta">
                          {categoryRoleLabel(tLabels, opportunity.categorySlug)}
                        </p>
                      </div>
                      <Link className="button primary" href={`/admin/opportunities/${opportunity.id}`}>
                        {opportunity.status === 'draft' ? t('openAndPublish') : t('openOpportunity')}
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      <nav className="dash-action-buttons" aria-label={t('paginationLabel')}>
        {hasPrev ? (
          <Link className="button ghost" href={opsListHref('/admin/opportunities', { page: page - 1, status: statusFilter })}>
            {t('previousPage')}
          </Link>
        ) : null}
        <span className="notice">{t('pageStatus', { page, totalPages, total })}</span>
        {hasNext ? (
          <Link className="button ghost" href={opsListHref('/admin/opportunities', { page: page + 1, status: statusFilter })}>
            {t('nextPage')}
          </Link>
        ) : null}
      </nav>

      <div className="dash-action-buttons">
        <Link className="button ghost" href="/admin">{t('backAdmin')}</Link>
        <Link className="button ghost" href="/admin/proposals">{t('allProposals')}</Link>
      </div>
    </DashboardShell>
  );
}
