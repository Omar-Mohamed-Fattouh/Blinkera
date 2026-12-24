import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckBadgeIcon,
  ClockIcon,
  DocumentDuplicateIcon,
  FolderOpenIcon,
  FunnelIcon,
  SparklesIcon
} from '@heroicons/react/24/outline';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { isProposalStatus, proposalStatuses } from '@blinkera/domain/proposals';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listProposalsForOps } from '@blinkera/database/proposals';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import {
  ExecutiveCard,
  ExecutiveEmpty,
  ExecutiveHero,
  ExecutiveKpiCard,
  StatusPill
} from '@/components/executive/ExecutiveUi';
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

  const submittedCount = rows.filter((r) => r.status === 'submitted').length;
  const shortlistedCount = rows.filter((r) => r.status === 'shortlisted').length;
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
      hero={false}
      pageHead={false}
    >
      <FormMessage error={query.error} notice={query.notice} />

      <ExecutiveHero
        eyebrow="Provider Bid Evaluation"
        title={t('proposalsTitle')}
        subtitle={t('proposalsPackLede')}
        actions={
          <>
            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/12 border border-white/20 px-4 py-2 text-[13px] font-semibold text-white no-underline hover:bg-white/20 transition"
            >
              {t('backOps')}
            </Link>
            <Link
              href="/admin/opportunities"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-[13px] font-semibold text-[#18442e] no-underline shadow-xs hover:bg-emerald-50 transition"
            >
              <span>{t('allOpportunities')}</span>
            </Link>
          </>
        }
      />

      {unavailable ? (
        <p className="error auth-alert" role="alert">
          {t('listUnavailable')}
        </p>
      ) : null}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <ExecutiveKpiCard
          label={t('proposalsInboxTitle')}
          value={total}
          hint={t('proposalsInboxCopy', { count: total })}
          icon={<DocumentDuplicateIcon className="h-4.5 w-4.5" />}
          tone="emerald"
        />
        <ExecutiveKpiCard
          label={t('metricPacks')}
          value={packs.size}
          icon={<FolderOpenIcon className="h-4.5 w-4.5" />}
          tone="indigo"
        />
        <ExecutiveKpiCard
          label={t('quickFilterSubmitted')}
          value={submittedCount}
          icon={<ClockIcon className="h-4.5 w-4.5" />}
          tone={submittedCount > 0 ? 'amber' : 'slate'}
        />
        <ExecutiveKpiCard
          label={t('quickFilterShortlisted')}
          value={shortlistedCount}
          icon={<CheckBadgeIcon className="h-4.5 w-4.5" />}
          tone="sky"
        />
      </div>

      <div className="mb-6 rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5" aria-label={t('quickFiltersLabel')}>
          <Link
            href="/admin/proposals"
            className={`px-3 py-1.5 rounded-full text-xs font-semibold no-underline transition ${
              !statusFilter
                ? 'bg-[#18442e] text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
            }`}
          >
            {t('filterAllStatuses')}
          </Link>
          <Link
            href="/admin/proposals?status=submitted"
            className={`px-3 py-1.5 rounded-full text-xs font-semibold no-underline transition ${
              statusFilter === 'submitted'
                ? 'bg-[#18442e] text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
            }`}
          >
            {t('quickFilterSubmitted')}
          </Link>
          <Link
            href="/admin/proposals?status=under_review"
            className={`px-3 py-1.5 rounded-full text-xs font-semibold no-underline transition ${
              statusFilter === 'under_review'
                ? 'bg-[#18442e] text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
            }`}
          >
            {t('quickFilterUnderReview')}
          </Link>
          <Link
            href="/admin/proposals?status=shortlisted"
            className={`px-3 py-1.5 rounded-full text-xs font-semibold no-underline transition ${
              statusFilter === 'shortlisted'
                ? 'bg-[#18442e] text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
            }`}
          >
            {t('quickFilterShortlisted')}
          </Link>
        </div>

        <form method="get" className="flex flex-wrap items-center gap-2" aria-label={t('filterLabel')}>
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <FunnelIcon className="h-3.5 w-3.5" />
            <span>{t('filterStatus')}</span>
          </div>
          <select
            name="status"
            defaultValue={statusFilter ?? ''}
            className="!w-auto !min-w-[160px] !py-1.5 !px-3 !text-xs !rounded-xl"
          >
            <option value="">{t('filterAllStatuses')}</option>
            {proposalStatuses.map((status) => (
              <option key={status} value={status}>
                {proposalStatusLabel(tLabels, status)}
              </option>
            ))}
          </select>
          <button className="ghost !py-1.5 !px-3 !text-xs !rounded-xl" type="submit">
            {t('applyFilters')}
          </button>
          {statusFilter ? (
            <Link className="button ghost !py-1.5 !px-3 !text-xs !rounded-xl" href="/admin/proposals">
              {t('clearFilters')}
            </Link>
          ) : null}
        </form>
      </div>

      {packs.size === 0 ? (
        <ExecutiveCard>
          <ExecutiveEmpty
            icon={<SparklesIcon className="h-5 w-5" />}
            title={statusFilter ? t('proposalsEmptyFilteredTitle') : t('proposalsEmptyTitle')}
            description={
              statusFilter
                ? t('proposalsEmptyFiltered', {
                    status: proposalStatusLabel(tLabels, statusFilter)
                  })
                : t('proposalsEmpty')
            }
            action={
              statusFilter ? (
                <Link className="button primary" href="/admin/proposals">
                  {t('clearFilters')}
                </Link>
              ) : (
                <Link className="button primary" href="/admin/opportunities?status=published">
                  {t('openPublishedOpportunities')}
                </Link>
              )
            }
          />
        </ExecutiveCard>
      ) : (
        <div className="space-y-5">
          {[...packs.entries()].map(([projectId, pack]) => {
            const byCategory = new Map<string, ProposalRow[]>();
            for (const proposal of pack.proposals) {
              const key = proposal.categorySlug ?? 'uncategorized';
              const list = byCategory.get(key) ?? [];
              list.push(proposal);
              byCategory.set(key, list);
            }
            return (
              <ExecutiveCard
                key={projectId}
                title={pack.projectName}
                subtitle={`${t('packOffersCount', { count: pack.proposals.length })} · ${t('packNeedsCount', { count: byCategory.size })}`}
                badge={pack.proposals.length}
                icon={<FolderOpenIcon className="h-5 w-5" />}
                flush
              >
                <div className="divide-y divide-slate-100">
                  {[...byCategory.entries()].map(([categoryKey, offers]) => (
                    <div key={categoryKey} className="p-5">
                      <div className="mb-3 flex items-center gap-2">
                        <span className="inline-flex items-center rounded-lg bg-slate-100 px-2.5 py-1 text-[11.5px] font-semibold text-slate-700">
                          {categoryKey === 'uncategorized'
                            ? t('notSet')
                            : categoryLabel(tLabels, categoryKey, t('notSet'))}
                        </span>
                        <span className="text-xs text-slate-400">
                          {categoryRoleLabel(tLabels, categoryKey === 'uncategorized' ? null : categoryKey)}
                        </span>
                      </div>

                      <div className="space-y-2.5">
                        {offers.map((row) => (
                          <div
                            key={row.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/75 bg-slate-50/40 px-4 py-3 hover:bg-white hover:border-slate-300/80 transition"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2 mb-0.5">
                                <StatusPill label={proposalStatusLabel(tLabels, row.status)} />
                                <span className="rounded-md bg-slate-200/70 px-1.5 py-0.5 text-[10.5px] font-bold text-slate-600 tabular-nums">
                                  v{row.currentVersion}
                                </span>
                              </div>
                              <h3 className="m-0 text-[14.5px] font-bold text-slate-900">
                                {row.providerName}
                              </h3>
                              <p className="m-0 text-xs text-slate-500">{row.opportunityTitle}</p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <Link
                                className="button ghost !py-1.5 !px-3 !text-xs !rounded-xl"
                                href={`/admin/opportunities/${row.opportunityId}`}
                              >
                                {t('openOpportunity')}
                              </Link>
                              <Link
                                className="button primary !py-1.5 !px-3.5 !text-xs !rounded-xl"
                                href={`/admin/proposals/${row.id}`}
                              >
                                {t('reviewOneProposal')}
                              </Link>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </ExecutiveCard>
            );
          })}
        </div>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-5 py-3.5 text-xs text-slate-500">
        <span>
          {!unavailable ? (dataSource === 'nest' ? t('proposalsLoadedViaApi') : t('proposalsLoadedViaBff')) : ''}
        </span>
        <nav className="flex items-center gap-2" aria-label={t('paginationLabel')}>
          {hasPrev ? (
            <Link
              className="button ghost !py-1.5 !px-3 !text-xs !rounded-xl inline-flex items-center gap-1"
              href={opsListHref('/admin/proposals', { page: page - 1, status: statusFilter })}
            >
              <ArrowLeftIcon className="h-3.5 w-3.5" />
              <span>{t('previousPage')}</span>
            </Link>
          ) : null}
          <span className="px-2 font-medium text-slate-700">
            {t('pageStatus', { page, totalPages, total })}
          </span>
          {hasNext ? (
            <Link
              className="button ghost !py-1.5 !px-3 !text-xs !rounded-xl inline-flex items-center gap-1"
              href={opsListHref('/admin/proposals', { page: page + 1, status: statusFilter })}
            >
              <span>{t('nextPage')}</span>
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </Link>
          ) : null}
        </nav>
      </div>
    </DashboardShell>
  );
}
