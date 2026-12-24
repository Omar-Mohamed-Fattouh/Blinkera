import {
  ArrowLeftIcon,
  ArrowRightIcon,
  BriefcaseIcon,
  CheckCircleIcon,
  DocumentTextIcon,
  FolderOpenIcon,
  FunnelIcon,
  SparklesIcon
} from '@heroicons/react/24/outline';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { isOpportunityStatus, opportunityStatuses } from '@blinkera/domain/opportunities';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listOpportunitiesForOps } from '@blinkera/database/opportunities';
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
      hero={false}
      pageHead={false}
    >
      <FormMessage error={query.error} notice={query.notice} />

      <ExecutiveHero
        eyebrow="Marketplace Sourcing"
        title={t('allOpportunities')}
        subtitle={t('opportunitiesPackLede')}
        actions={
          <>
            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/12 border border-white/20 px-4 py-2 text-[13px] font-semibold text-white no-underline hover:bg-white/20 transition"
            >
              {t('backOps')}
            </Link>
            <Link
              href="/admin/proposals"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-[13px] font-semibold text-[#18442e] no-underline shadow-xs hover:bg-emerald-50 transition"
            >
              <span>{t('allProposals')}</span>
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
          label={t('metricTotal')}
          value={total}
          hint={t('metricPageHint', { page, totalPages })}
          icon={<BriefcaseIcon className="h-4.5 w-4.5" />}
          tone="emerald"
        />
        <ExecutiveKpiCard
          label={t('metricPacks')}
          value={packs.size}
          hint={t('metricPacksHint')}
          icon={<FolderOpenIcon className="h-4.5 w-4.5" />}
          tone="indigo"
        />
        <ExecutiveKpiCard
          label={t('metricDraft')}
          value={draftCount}
          icon={<DocumentTextIcon className="h-4.5 w-4.5" />}
          tone={draftCount > 0 ? 'amber' : 'slate'}
        />
        <ExecutiveKpiCard
          label={t('metricPublished')}
          value={publishedCount}
          icon={<CheckCircleIcon className="h-4.5 w-4.5" />}
          tone="sky"
        />
      </div>

      <div className="mb-6 rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5" aria-label={t('quickFiltersLabel')}>
          <Link
            href="/admin/opportunities"
            className={`px-3 py-1.5 rounded-full text-xs font-semibold no-underline transition ${
              !statusFilter
                ? 'bg-[#18442e] text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
            }`}
          >
            {t('filterAllStatuses')}
          </Link>
          <Link
            href="/admin/opportunities?status=draft"
            className={`px-3 py-1.5 rounded-full text-xs font-semibold no-underline transition ${
              statusFilter === 'draft'
                ? 'bg-[#18442e] text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
            }`}
          >
            {t('quickFilterDraft')}
          </Link>
          <Link
            href="/admin/opportunities?status=published"
            className={`px-3 py-1.5 rounded-full text-xs font-semibold no-underline transition ${
              statusFilter === 'published'
                ? 'bg-[#18442e] text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
            }`}
          >
            {t('quickFilterPublished')}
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
            {opportunityStatuses.map((status) => (
              <option key={status} value={status}>
                {opportunityStatusLabel(tLabels, status)}
              </option>
            ))}
          </select>
          <button className="ghost !py-1.5 !px-3 !text-xs !rounded-xl" type="submit">
            {t('applyFilters')}
          </button>
          {statusFilter ? (
            <Link className="button ghost !py-1.5 !px-3 !text-xs !rounded-xl" href="/admin/opportunities">
              {t('clearFilters')}
            </Link>
          ) : null}
        </form>
      </div>

      {packs.size === 0 ? (
        <ExecutiveCard>
          <ExecutiveEmpty
            icon={<SparklesIcon className="h-5 w-5" />}
            title={statusFilter ? t('opportunitiesEmptyFilteredTitle') : t('opportunitiesEmptyTitle')}
            description={
              statusFilter
                ? t('opportunitiesEmptyFiltered', {
                    status: opportunityStatusLabel(tLabels, statusFilter)
                  })
                : t('opportunitiesEmpty')
            }
            action={
              statusFilter ? (
                <Link className="button primary" href="/admin/opportunities">
                  {t('clearFilters')}
                </Link>
              ) : (
                <Link className="button primary" href="/admin">
                  {t('openPrepareQueue')}
                </Link>
              )
            }
          />
        </ExecutiveCard>
      ) : (
        <div className="space-y-5">
          {[...packs.entries()].map(([projectId, pack]) => (
            <ExecutiveCard
              key={projectId}
              title={pack.projectName}
              subtitle={`${t('customer')}: ${pack.customerOrganizationName} · ${t('packNeedsCount', { count: pack.opportunities.length })}`}
              badge={pack.opportunities.length}
              icon={<FolderOpenIcon className="h-5 w-5" />}
              flush
            >
              <div className="divide-y divide-slate-100">
                {pack.opportunities.map((opportunity) => (
                  <div
                    key={opportunity.id}
                    className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 hover:bg-slate-50/60 transition"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <StatusPill
                          label={opportunityStatusLabel(tLabels, opportunity.status)}
                          tone={opportunity.status === 'draft' ? 'amber' : opportunity.status === 'published' ? 'emerald' : 'slate'}
                        />
                        <span className="text-[11.5px] font-medium text-slate-400">
                          {categoryRoleLabel(tLabels, opportunity.categorySlug)}
                        </span>
                      </div>
                      <h3 className="m-0 text-[15px] font-semibold text-slate-900">
                        {opportunity.categorySlug
                          ? categoryLabel(tLabels, opportunity.categorySlug)
                          : opportunity.title}
                      </h3>
                    </div>
                    <div className="shrink-0">
                      <Link
                        className="button primary !py-2 !px-4 !text-xs !rounded-xl"
                        href={`/admin/opportunities/${opportunity.id}`}
                      >
                        {opportunity.status === 'draft' ? t('openAndPublish') : t('openOpportunity')}
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </ExecutiveCard>
          ))}
        </div>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-5 py-3.5 text-xs text-slate-500">
        <span>
          {!unavailable ? (dataSource === 'nest' ? t('loadedViaApi') : t('loadedViaBff')) : ''}
        </span>
        <nav className="flex items-center gap-2" aria-label={t('paginationLabel')}>
          {hasPrev ? (
            <Link
              className="button ghost !py-1.5 !px-3 !text-xs !rounded-xl inline-flex items-center gap-1"
              href={opsListHref('/admin/opportunities', { page: page - 1, status: statusFilter })}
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
              href={opsListHref('/admin/opportunities', { page: page + 1, status: statusFilter })}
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
