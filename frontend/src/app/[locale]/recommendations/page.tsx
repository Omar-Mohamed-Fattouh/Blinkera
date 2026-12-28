import { pageMetadata } from '@/lib/seo';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { getCategorySourcingRole } from '@blinkera/domain/categories';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listCustomerRecommendations } from '@blinkera/database/proposals';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { previewLine } from '@/components/project-workspace/analysis-display';
import { RecommendationOfferRow } from '@/components/project-workspace/RecommendationOfferRow';
import { Link } from '@/i18n/navigation';
import { submitAiFeedbackAction } from '@/lib/server/ai-platform-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { listRecommendationsViaMarketplaceApi } from '@/lib/server/marketplace-api';
import { readActiveOrganization } from '@/lib/server/organization-session';
import { ToastMessage } from '@/components/ToastMessage';

class NoCompanyYet extends Error {}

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
  shortlistedAt: string;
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
  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }

  let forbidden = false;
  let unavailable = false;
  let rows: RecommendationRow[] = [];

  // Without a company yet there is nothing to list; the page still renders empty.
  try {
    if (access.status !== 'ready') {
      throw new NoCompanyYet();
    }
    const nest = await listRecommendationsViaMarketplaceApi({
      projectId: query.projectId,
      limit: 80
    });
    if (nest.status === 'ok') {
      rows = nest.rows;
    } else if (nest.status === 'forbidden') {
      forbidden = true;
    } else {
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
        rows = result.rows.map((row) => ({
          ...row,
          shortlistedAt: row.shortlistedAt.toISOString()
        }));
      }
    }
  } catch (error) {
    if (error instanceof NoCompanyYet) {
      rows = [];
    } else {
      logServerError('recommendations.list_failed', 'customer', error);
      unavailable = true;
    }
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
      heroCompact
    >
      <FormMessage error={query.error} notice={query.notice} />
      {forbidden ? (
        <p><Link href="/account">{t('openAccount')}</Link></p>
      ) : (
        <div className="pw">
          <section className="pw-metrics" aria-label={t('title')}>
            <article className="pw-metric">
              <span className="pw-metric-label">{t('metricOffers')}</span>
              <strong>{rows.length}</strong>
              <span className="pw-metric-hint">{t('metricOffersHint')}</span>
            </article>
            <article className="pw-metric">
              <span className="pw-metric-label">{t('metricProjects')}</span>
              <strong>{byProject.size}</strong>
              <span className="pw-metric-hint">{t('metricProjectsHint')}</span>
            </article>
            <article className="pw-metric">
              <span className="pw-metric-label">{t('honestyLabel')}</span>
              <strong className="pw-metric-soft">{t('honestyShort')}</strong>
            </article>
          </section>

          <p className="pw-muted">{t('categoryFeedHint')}</p>
          {unavailable ? <ToastMessage kind="error">{t('unavailable')}</ToastMessage> : null}

          {rows.length === 0 ? (
            <section className="pw-block is-soft" role="status">
              <p className="notice">{t('empty')}</p>
              <p className="pw-muted">{t('emptyRecovery')}</p>
              <div className="dash-action-buttons">
                <Link href="/projects" className="button primary">{t('backProjects')}</Link>
                <Link href="/clarifications" className="button ghost">{t('openClarifications')}</Link>
                <Link href="/support/new" className="button ghost">{t('openSupport')}</Link>
              </div>
            </section>
          ) : (
            <div className="pw-rec-feed">
              {[...byProject.entries()].map(([projectId, projectBucket]) => (
                <section key={projectId} className="pw-rec-project">
                  <div className="pw-block-head">
                    <div>
                      <h2>
                        <Link href={`/projects/${projectId}`} className="no-underline">
                          {projectBucket.projectName}
                        </Link>
                      </h2>
                      <p className="pw-muted">{t('projectFeedCopy')}</p>
                    </div>
                  </div>

                  {[...projectBucket.groups.entries()].map(([categoryKey, offers]) => {
                    const best = [...offers].sort((left, right) => (
                      (right.evaluationScore ?? 0) - (left.evaluationScore ?? 0)
                    ))[0];
                    const role = getCategorySourcingRole(categoryKey === 'uncategorized' ? null : categoryKey);
                    return (
                      <div key={categoryKey} className="pw-rec-category">
                        <div className="pw-rec-category-head">
                          <div>
                            <p className="pw-clarify-kicker">{t('needLabel')}</p>
                            <h3>{offers[0]?.requirementTitle || offers[0]?.opportunityTitle || categoryKey}</h3>
                            <p className="pw-req-meta">
                              {categoryKey === 'uncategorized' ? t('uncategorized') : categoryKey}
                              {' · '}
                              {role}
                            </p>
                          </div>
                          {best ? (
                            <div className="pw-rec-best">
                              <span>{t('bestInCategory')}</span>
                              <strong>{best.providerName}</strong>
                              {best.evaluationScore !== null ? (
                                <span>{best.evaluationScore}/100</span>
                              ) : null}
                            </div>
                          ) : null}
                        </div>

                        <ul className="pw-offer-list">
                          {offers.map((row) => {
                            const risks = parseRisks(row.evaluationRisksJson);
                            const isBest = best?.proposalId === row.proposalId;
                            return (
                              <RecommendationOfferRow
                                key={row.proposalId}
                                providerName={row.providerName}
                                meta={[
                                  `${row.currency} ${row.priceAmount}`,
                                  row.deliveryTimeline,
                                  row.evaluationScore !== null ? `${row.evaluationScore}/100` : null
                                ].filter(Boolean).join(' · ')}
                                bestLabel={isBest ? t('bestPick') : undefined}
                                preview={previewLine(row.shortlistReason || row.summary, 120)}
                                expandLabel={t('showDetails')}
                                collapseLabel={t('hideDetails')}
                                details={(
                                  <>
                                    {row.shortlistReason ? <p className="pw-body">{row.shortlistReason}</p> : null}
                                    {row.summary ? <p className="pw-muted">{row.summary}</p> : null}
                                    {row.evaluationAdapter ? (
                                      <p className="pw-muted">{t('adapterLabel', { adapter: row.evaluationAdapter })}</p>
                                    ) : null}
                                    {risks.length > 0 ? (
                                      <p className="pw-muted">{t('risks')}: {risks.slice(0, 3).join(' · ')}</p>
                                    ) : null}
                                  </>
                                )}
                                feedback={(
                                  <form action={submitAiFeedbackAction} className="pw-offer-feedback-form">
                                    <input type="hidden" name="targetKind" value="buyer_recommendation" />
                                    <input type="hidden" name="targetId" value={row.proposalId} />
                                    <input type="hidden" name="returnTo" value="/recommendations" />
                                    <div className="dash-action-buttons">
                                      <button className="ghost" type="submit" name="helpful" value="1">{t('helpful')}</button>
                                      <button className="ghost" type="submit" name="helpful" value="0">{t('notHelpful')}</button>
                                    </div>
                                  </form>
                                )}
                              />
                            );
                          })}
                        </ul>
                      </div>
                    );
                  })}
                </section>
              ))}
            </div>
          )}

          <div className="dash-action-buttons">
            <Link href="/projects" className="button ghost">{t('backProjects')}</Link>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/recommendations');
