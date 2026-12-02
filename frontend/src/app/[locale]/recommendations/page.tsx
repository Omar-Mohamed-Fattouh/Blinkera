import { getTranslations, setRequestLocale } from 'next-intl/server';
import { getCategorySourcingRole } from '@blinkera/domain/categories';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listCustomerRecommendations } from '@blinkera/database/proposals';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { Link } from '@/i18n/navigation';
import { submitAiFeedbackAction } from '@/lib/server/ai-platform-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { readActiveOrganization } from '@/lib/server/organization-session';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function parseRisks(value: string | null): string[] {
  if (!value) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

type RecommendationRow = {
  proposalId: string;
  projectId: string;
  projectName: string;
  opportunityId: string;
  opportunityTitle: string;
  categorySlug: string | null;
  requirementId: string | null;
  requirementTitle: string | null;
  providerName: string;
  priceAmount: string;
  currency: string;
  deliveryTimeline: string;
  commercialTerms: string;
  summary: string;
  shortlistReason: string;
  shortlistedAt: Date;
  evaluationAdapter: string | null;
  evaluationScore: number | null;
  evaluationSummary: string | null;
  evaluationRisksJson: string | null;
};

export default async function RecommendationsPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string; projectId?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Recommendations');
  const query = await searchParams;

  const access = await readActiveOrganization();
  if (access.status === 'anonymous') {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }
  if (access.status !== 'ready') {
    return <WorkspaceNotice title={t('title')} status={access.status} area="customer" />;
  }

  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }

  let forbidden = false;
  let unavailable = false;
  let rows: RecommendationRow[] = [];

  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    const result = await listCustomerRecommendations(database, {
      userId: access.userId,
      organizationId: access.organizationId,
      projectId: query.projectId,
      limit: 80
    });
    if (result.status === 'forbidden') {
      forbidden = true;
    } else {
      rows = result.rows;
    }
  } catch (error) {
    logServerError('recommendations.list_failed', 'customer', error);
    unavailable = true;
  }

  const byProject = new Map<string, { projectName: string; groups: Map<string, RecommendationRow[]> }>();
  for (const row of rows) {
    const projectBucket = byProject.get(row.projectId) ?? {
      projectName: row.projectName,
      groups: new Map<string, RecommendationRow[]>()
    };
    const categoryKey = row.categorySlug ?? 'uncategorized';
    const list = projectBucket.groups.get(categoryKey) ?? [];
    list.push(row);
    projectBucket.groups.set(categoryKey, list);
    byProject.set(row.projectId, projectBucket);
  }

  return (
    <DashboardShell
      area="customer"
      title={t('title')}
      lede={forbidden ? t('forbidden') : t('lede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />
      {forbidden ? (
        <p><Link href="/account">{t('openAccount')}</Link></p>
      ) : (
        <>
          <p className="notice">{t('honesty')}</p>
          <p className="notice">{t('categoryFeedHint')}</p>
          {unavailable ? <p className="error" role="alert">{t('unavailable')}</p> : null}
          {rows.length === 0 ? (
            <p className="notice">{t('empty')}</p>
          ) : (
            <div className="rec-feed">
              {[...byProject.entries()].map(([projectId, projectBucket]) => (
                <section key={projectId} className="dash-section">
                  <div className="dash-section-head">
                    <h2>
                      <Link href={`/projects/${projectId}`} className="no-underline">
                        {projectBucket.projectName}
                      </Link>
                    </h2>
                    <p>{t('projectFeedCopy')}</p>
                  </div>
                  {[...projectBucket.groups.entries()].map(([categoryKey, offers]) => {
                    const best = [...offers].sort((left, right) => (
                      (right.evaluationScore ?? 0) - (left.evaluationScore ?? 0)
                    ))[0];
                    const role = getCategorySourcingRole(categoryKey === 'uncategorized' ? null : categoryKey);
                    return (
                      <article key={categoryKey} className="ops-work-card rec-category-block">
                        <div className="ops-work-card-head">
                          <div>
                            <p className="ops-work-kicker">{t('needLabel')}</p>
                            <h3>{offers[0]?.requirementTitle || offers[0]?.opportunityTitle || categoryKey}</h3>
                            <p className="ops-work-meta">
                              {categoryKey === 'uncategorized' ? t('uncategorized') : categoryKey}
                              {' · '}
                              {role}
                            </p>
                          </div>
                          {best ? (
                            <div className="rec-best-pill">
                              <span>{t('bestInCategory')}</span>
                              <strong>{best.providerName}</strong>
                              {best.evaluationScore !== null ? (
                                <span className="muted">{best.evaluationScore}/100</span>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                        <ul className="ops-card-list">
                          {offers.map((row) => {
                            const risks = parseRisks(row.evaluationRisksJson);
                            const isBest = best?.proposalId === row.proposalId;
                            return (
                              <li key={row.proposalId} className={`ops-mini-card${isBest ? ' is-best-offer' : ''}`}>
                                <div className="ops-work-card-head">
                                  <div>
                                    <strong>{row.providerName}</strong>
                                    <p className="ops-work-meta">
                                      {row.currency} {row.priceAmount} · {row.deliveryTimeline}
                                      {row.evaluationScore !== null ? ` · ${row.evaluationScore}/100` : ''}
                                    </p>
                                  </div>
                                  {isBest ? <span className="ops-status-pill is-ok">{t('bestPick')}</span> : null}
                                </div>
                                <p>{row.shortlistReason}</p>
                                {row.summary ? <p className="ops-work-meta">{row.summary}</p> : null}
                                {risks.length > 0 ? (
                                  <p className="muted">{t('risks')}: {risks.slice(0, 2).join(' · ')}</p>
                                ) : null}
                                <form action={submitAiFeedbackAction} className="ops-req-form">
                                  <input type="hidden" name="targetKind" value="buyer_recommendation" />
                                  <input type="hidden" name="targetId" value={row.proposalId} />
                                  <input type="hidden" name="returnTo" value="/recommendations" />
                                  <div className="dash-action-buttons">
                                    <button className="ghost" type="submit" name="helpful" value="1">{t('helpful')}</button>
                                    <button className="ghost" type="submit" name="helpful" value="0">{t('notHelpful')}</button>
                                  </div>
                                </form>
                              </li>
                            );
                          })}
                        </ul>
                      </article>
                    );
                  })}
                </section>
              ))}
            </div>
          )}
          <div className="dash-action-buttons mt-6">
            <Link href="/projects" className="button ghost">{t('backProjects')}</Link>
          </div>
        </>
      )}
    </DashboardShell>
  );
}
