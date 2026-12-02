import { getTranslations, setRequestLocale } from 'next-intl/server';
import { getCategorySourcingRole } from '@blinkera/domain/categories';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listProposalsForOps } from '@blinkera/database/proposals';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { Link } from '@/i18n/navigation';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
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
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Admin');
  const query = await searchParams;
  await requirePlatformWorkspace('/admin/proposals');
  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/ops');
    throw new Error('Expected identity.');
  }

  let unavailable = false;
  let rows: ProposalRow[] = [];

  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    const result = await listProposalsForOps(database, { userId: identity.userId, limit: 200 });
    if (result.status === 'ok') {
      rows = result.rows as ProposalRow[];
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

      <section className="dash-action-banner">
        <div>
          <p className="dash-action-kicker">{t('nextReviewKicker')}</p>
          <h2 className="dash-action-title">{t('proposalsInboxTitle')}</h2>
          <p className="dash-action-copy">{t('proposalsInboxCopy', { count: rows.length })}</p>
        </div>
      </section>

      {packs.size === 0 ? (
        <p className="notice">{t('proposalsEmpty')}</p>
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
                      {categoryKey === 'uncategorized' ? t('notSet') : categoryKey}
                      {' · '}
                      {getCategorySourcingRole(categoryKey === 'uncategorized' ? null : categoryKey)}
                    </p>
                    <ul className="ops-card-list">
                      {offers.map((row) => (
                        <li key={row.id} className="ops-mini-card">
                          <div className="ops-work-card-head">
                            <div>
                              <p className="ops-status-pill is-warn">{row.status}</p>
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

      <div className="dash-action-buttons">
        <Link className="button ghost" href="/admin">{t('backOps')}</Link>
        <Link className="button ghost" href="/admin/opportunities">{t('allOpportunities')}</Link>
      </div>
    </DashboardShell>
  );
}
