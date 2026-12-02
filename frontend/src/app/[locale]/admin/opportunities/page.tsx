import { getTranslations, setRequestLocale } from 'next-intl/server';
import { getCategorySourcingRole } from '@blinkera/domain/categories';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listOpportunitiesForOps } from '@blinkera/database/opportunities';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { Link } from '@/i18n/navigation';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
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
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Admin');
  const query = await searchParams;
  await requirePlatformWorkspace('/admin/opportunities');
  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/ops');
    throw new Error('Expected identity.');
  }

  let unavailable = false;
  let rows: OpportunityRow[] = [];

  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    const result = await listOpportunitiesForOps(database, {
      userId: identity.userId,
      limit: 200
    });
    if (result.status === 'ok') {
      rows = result.rows as OpportunityRow[];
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

      <section className="dash-metrics" aria-label={t('queueLabel')}>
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
        <p className="notice">{t('opportunitiesEmpty')}</p>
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
                          {opportunity.status}
                        </p>
                        <strong>{opportunity.title}</strong>
                        <p className="ops-work-meta">
                          {opportunity.categorySlug ?? t('notSet')}
                          {' · '}
                          {getCategorySourcingRole(opportunity.categorySlug)}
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

      <div className="dash-action-buttons">
        <Link className="button ghost" href="/admin">{t('backAdmin')}</Link>
        <Link className="button ghost" href="/admin/proposals">{t('allProposals')}</Link>
      </div>
    </DashboardShell>
  );
}
