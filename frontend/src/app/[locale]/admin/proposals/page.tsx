import { getTranslations, setRequestLocale } from 'next-intl/server';
import { isProposalStatus, proposalStatuses } from '@blinkera/domain/proposals';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listProposalsForOps } from '@blinkera/database/proposals';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { Link } from '@/i18n/navigation';
import {
  categoryLabel,
  categoryRoleLabel,
  proposalStatusLabel
} from '@/lib/i18n/marketplace-labels';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { listOpsProposalsViaMarketplaceApi } from '@/lib/server/marketplace-api';
import { OPS_LIST_PAGE_SIZE, opsListHref, parseOpsListPage } from '@/lib/ops-list-query';
import { requirePlatformWorkspace } from '@/lib/server/workspace-guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type ProposalRow = {
  id: string;
  status: string;
  currentVersion: number;
  opportunityId: string;
  opportunityTitle: string;
  categorySlug: string | null;
  projectId: string;
  projectName: string;
  providerName: string;
};

export default async function AdminProposalsPage({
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
  await requirePlatformWorkspace('/admin/proposals');
  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/ops');
    throw new Error('Expected identity.');
  }

  const statusFilter = query.status && isProposalStatus(query.status) ? query.status : null;
  const { page, limit, offset } = parseOpsListPage(query.page, OPS_LIST_PAGE_SIZE);

  let unavailable = false;
  let rows: ProposalRow[] = [];
  let total = 0;
  let dataSource: 'nest' | 'bff' = 'bff';

  try {
    const apiResult = await listOpsProposalsViaMarketplaceApi({
      limit,
      offset,
      status: statusFilter
    });
    if (apiResult.status === 'ok') {
      rows = apiResult.rows as ProposalRow[];
      total = apiResult.total;
      dataSource = 'nest';
    } else {
      const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
      const result = await listProposalsForOps(database, {
        userId: identity.userId,
        limit,
        offset,
        status: statusFilter ?? undefined
      });
      if (result.status === 'ok') {
        rows = result.rows as ProposalRow[];
        total = result.total;
        dataSource = 'bff';
      } else if (result.status === 'forbidden') {
        unavailable = true;
      }
    }
  } catch (error) {
    logServerError('admin.proposals_list_failed', 'admin', error);
    unavailable = true;
  }

  const packs = new Map<string, { projectName: string; proposals: ProposalRow[] }>();
  for (const row of rows) {
    const pack = packs.get(row.projectId) ?? { projectName: row.projectName, proposals: [] };
    pack.proposals.push(row);
    packs.set(row.projectId, pack);
  }

  const totalPages = Math.max(1, Math.ceil(total / limit));
  const hasPrev = page > 1;
  const hasNext = page < totalPages;

  return (
    <DashboardShell
      area="ops"
      title={t('proposalsTitle')}
      lede={t('proposalsPackLede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />
      {unavailable ? <p className="error" role="alert">{t('listUnavailable')}</p> : null}
      {!unavailable ? (
        <p className="muted">
          {dataSource === 'nest' ? t('proposalsLoadedViaApi') : t('proposalsLoadedViaBff')}
        </p>
      ) : null}

      <form method="get" className="ops-req-form" aria-label={t('filterLabel')}>
        <label>
          <span>{t('filterStatus')}</span>
          <select name="status" defaultValue={statusFilter ?? ''}>
            <option value="">{t('filterAllStatuses')}</option>
            {proposalStatuses.map((status) => (
              <option key={status} value={status}>{proposalStatusLabel(tLabels, status)}</option>
            ))}
          </select>
        </label>
        <button className="ghost" type="submit">{t('applyFilters')}</button>
        {statusFilter ? (
          <Link className="button ghost" href="/admin/proposals">{t('clearFilters')}</Link>
        ) : null}
      </form>

      <div className="dash-action-buttons" aria-label={t('quickFiltersLabel')}>
        <Link className={`button ghost${statusFilter === 'submitted' ? ' is-active' : ''}`} href="/admin/proposals?status=submitted">
          {t('quickFilterSubmitted')}
        </Link>
        <Link className={`button ghost${statusFilter === 'under_review' ? ' is-active' : ''}`} href="/admin/proposals?status=under_review">
          {t('quickFilterUnderReview')}
        </Link>
        <Link className={`button ghost${statusFilter === 'shortlisted' ? ' is-active' : ''}`} href="/admin/proposals?status=shortlisted">
          {t('quickFilterShortlisted')}
        </Link>
        <Link className="button ghost" href="/admin">{t('backOps')}</Link>
      </div>

      <section className="dash-action-banner">
        <div>
          <p className="dash-action-kicker">{t('nextReviewKicker')}</p>
          <h2 className="dash-action-title">{t('proposalsInboxTitle')}</h2>
          <p className="dash-action-copy">{t('proposalsInboxCopy', { count: total })}</p>
        </div>
      </section>

      {packs.size === 0 ? (
        <section className="dash-panel" aria-live="polite">
          <h2>{statusFilter ? t('proposalsEmptyFilteredTitle') : t('proposalsEmptyTitle')}</h2>
          <p className="notice">
            {statusFilter
              ? t('proposalsEmptyFiltered', {
                status: proposalStatusLabel(tLabels, statusFilter)
              })
              : t('proposalsEmpty')}
          </p>
          <div className="dash-action-buttons">
            {statusFilter ? (
              <Link className="button primary" href="/admin/proposals">{t('clearFilters')}</Link>
            ) : (
              <Link className="button primary" href="/admin/opportunities?status=published">{t('openPublishedOpportunities')}</Link>
            )}
          </div>
        </section>
      ) : (
        <div className="project-pack-list">
          {[...packs.entries()].map(([projectId, pack]) => {
            const byCategory = new Map<string, ProposalRow[]>();
            for (const proposal of pack.proposals) {
              const key = proposal.categorySlug ?? 'uncategorized';
              const list = byCategory.get(key) ?? [];
              list.push(proposal);
              byCategory.set(key, list);
            }
            return (
              <section key={projectId} className="ops-work-card project-pack">
                <div className="ops-work-card-head">
                  <div>
                    <p className="ops-work-kicker">{t('projectPackBadge')}</p>
                    <h2>{pack.projectName}</h2>
                    <p className="ops-work-meta">
                      {t('packOffersCount', { count: pack.proposals.length })}
                      {' · '}
                      {t('packNeedsCount', { count: byCategory.size })}
                    </p>
                  </div>
                </div>
                {[...byCategory.entries()].map(([categoryKey, offers]) => (
                  <div key={categoryKey} className="pack-category-block">
                    <p className="ops-analysis-kicker">
                      {categoryKey === 'uncategorized'
                        ? t('notSet')
                        : categoryLabel(tLabels, categoryKey, t('notSet'))}
                      {' · '}
                      {categoryRoleLabel(tLabels, categoryKey === 'uncategorized' ? null : categoryKey)}
                    </p>
                    <ul className="ops-card-list">
                      {offers.map((row) => (
                        <li key={row.id} className="ops-mini-card">
                          <div className="ops-work-card-head">
                            <div>
                              <p className="ops-status-pill is-warn">{proposalStatusLabel(tLabels, row.status)}</p>
                              <strong>{row.providerName}</strong>
                              <p className="ops-work-meta">
                                {row.opportunityTitle} · v{row.currentVersion}
                              </p>
                            </div>
                            <div className="dash-action-buttons">
                              <Link className="button ghost" href={`/admin/opportunities/${row.opportunityId}`}>
                                {t('openOpportunity')}
                              </Link>
                              <Link className="button primary" href={`/admin/proposals/${row.id}`}>
                                {t('reviewOneProposal')}
                              </Link>
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </section>
            );
          })}
        </div>
      )}

      <nav className="dash-action-buttons" aria-label={t('paginationLabel')}>
        {hasPrev ? (
          <Link className="button ghost" href={opsListHref('/admin/proposals', { page: page - 1, status: statusFilter })}>
            {t('previousPage')}
          </Link>
        ) : null}
        <span className="notice">{t('pageStatus', { page, totalPages, total })}</span>
        {hasNext ? (
          <Link className="button ghost" href={opsListHref('/admin/proposals', { page: page + 1, status: statusFilter })}>
            {t('nextPage')}
          </Link>
        ) : null}
      </nav>

      <div className="dash-action-buttons">
        <Link className="button ghost" href="/admin">{t('backOps')}</Link>
        <Link className="button ghost" href="/admin/opportunities">{t('allOpportunities')}</Link>
      </div>
    </DashboardShell>
  );
}
