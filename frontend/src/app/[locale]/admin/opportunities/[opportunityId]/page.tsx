import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { getOpportunityForOps } from '@blinkera/database/opportunities';
import { rankOpportunityProposalsForOps } from '@blinkera/database/proposal-ranking';
import { listProposalsForOps } from '@blinkera/database/proposals';
import {
  BeakerIcon,
  BuildingOffice2Icon,
  ClipboardDocumentCheckIcon,
  DocumentTextIcon,
  LifebuoyIcon,
  QueueListIcon,
  RocketLaunchIcon,
  SparklesIcon,
  TagIcon,
  UserGroupIcon
} from '@heroicons/react/24/outline';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { OpsMetricCard, OpsSectionHead } from '@/components/OpsMetricCard';
import { Link } from '@/i18n/navigation';
import {
  categoryLabel,
  eligibilityReasonLabel,
  matchStatusLabel,
  opportunityStatusLabel,
  projectStatusLabel,
  proposalStatusLabel
} from '@/lib/i18n/marketplace-labels';
import { presentAnalysisItemContent } from '@blinkera/domain/project-analysis';
import { needsProposalRecovery } from '@blinkera/domain/proposals';
import { publishOpportunityAction } from '@/lib/server/admin-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { getOpsOpportunityViaMarketplaceApi } from '@/lib/server/marketplace-api';
import { requirePlatformWorkspace } from '@/lib/server/workspace-guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type OpportunityDetailView = {
  status: 'ok';
  source: 'nest' | 'bff';
  opportunity: {
    id: string;
    title: string;
    publicBrief: string;
    status: string;
    categorySlug: string | null;
    projectId: string;
    publishedAt: Date | null;
  };
  projectName: string;
  projectStatus: string;
  customerOrganizationName: string;
  matches: Array<{
    id: string;
    providerName: string;
    eligibilityReason: string;
    status: string;
  }>;
  analysis: {
    summary: string;
    adapter: string;
    completenessScore: number;
    suggestedCategorySlug: string | null;
    items: Array<{ id: string; kind: string; content: string; decision: string }>;
  } | null;
};

export default async function AdminOpportunityDetailPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string; opportunityId: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const [{ locale, opportunityId }, query] = await Promise.all([params, searchParams]);
  setRequestLocale(locale);
  const t = await getTranslations('Admin');
  const tOpp = await getTranslations('Opportunities');
  const tLabels = await getTranslations('MarketplaceLabels');

  if (!z.uuid().safeParse(opportunityId).success) {
    notFound();
  }

  const access = await requirePlatformWorkspace(`/admin/opportunities/${opportunityId}`);
  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/ops');
    throw new Error('Expected identity.');
  }

  let result:
    | OpportunityDetailView
    | { status: 'unavailable' }
    | { status: 'forbidden' }
    | { status: 'not_found' };
  let proposalRows: Array<{
    id: string;
    status: string;
    currentVersion: number;
    providerName: string;
  }> = [];
  let ranking: Awaited<ReturnType<typeof rankOpportunityProposalsForOps>> | null = null;

  try {
    const apiResult = await getOpsOpportunityViaMarketplaceApi(opportunityId);
    if (apiResult.status === 'ok') {
      result = {
        status: 'ok',
        source: 'nest',
        opportunity: {
          id: apiResult.opportunity.id,
          title: apiResult.opportunity.title,
          publicBrief: apiResult.opportunity.publicBrief,
          status: apiResult.opportunity.status,
          categorySlug: apiResult.opportunity.categorySlug,
          projectId: apiResult.opportunity.projectId,
          publishedAt: apiResult.opportunity.publishedAt
            ? new Date(apiResult.opportunity.publishedAt)
            : null
        },
        projectName: apiResult.projectName,
        projectStatus: apiResult.projectStatus,
        customerOrganizationName: apiResult.customerOrganizationName,
        matches: apiResult.matches.map((match) => ({
          id: match.id,
          providerName: match.providerName,
          eligibilityReason: match.eligibilityReason,
          status: match.status
        })),
        analysis: apiResult.analysis
      };
    } else if (apiResult.status === 'forbidden') {
      result = { status: 'forbidden' };
    } else if (apiResult.status === 'not_found') {
      result = { status: 'not_found' };
    } else {
      const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
      const bff = await getOpportunityForOps(database, {
        userId: access.userId,
        opportunityId
      });
      if (bff.status === 'ok') {
        result = {
          status: 'ok',
          source: 'bff',
          opportunity: {
            id: bff.opportunity.id,
            title: bff.opportunity.title,
            publicBrief: bff.opportunity.publicBrief,
            status: bff.opportunity.status,
            categorySlug: bff.opportunity.categorySlug,
            projectId: bff.opportunity.projectId,
            publishedAt: bff.opportunity.publishedAt
          },
          projectName: bff.projectName,
          projectStatus: bff.projectStatus,
          customerOrganizationName: bff.customerOrganizationName,
          matches: bff.matches.map((match) => ({
            id: match.id,
            providerName: match.providerName,
            eligibilityReason: match.eligibilityReason,
            status: match.status
          })),
          analysis: bff.analysis
        };
      } else if (bff.status === 'forbidden') {
        result = { status: 'forbidden' };
      } else {
        result = { status: 'not_found' };
      }
    }

    if (result.status === 'ok') {
      const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
      const proposalsResult = await listProposalsForOps(database, {
        userId: access.userId,
        opportunityId,
        limit: 50
      });
      if (proposalsResult.status === 'ok') {
        proposalRows = proposalsResult.rows;
      }
      ranking = await rankOpportunityProposalsForOps(database, {
        userId: access.userId,
        opportunityId
      });
    }
  } catch (error) {
    logServerError('admin.opportunity_read_failed', 'admin', error);
    result = { status: 'unavailable' };
  }

  if (result.status === 'unavailable') {
    return (
      <DashboardShell
        area="ops"
        title={tOpp('detailTitle')}
        lede={tOpp('loadFailed')}
        userName={identity.userName}
        userEmail={identity.userEmail}
        organizationName={identity.organizationName}
        unreadNotificationCount={identity.unreadNotificationCount}
      >
        <p className="error" role="alert">{tOpp('connectionHint')}</p>
      </DashboardShell>
    );
  }
  if (result.status === 'forbidden') {
    return (
      <DashboardShell
        area="ops"
        title={tOpp('detailTitle')}
        lede={t('platformMembership')}
        userName={identity.userName}
        userEmail={identity.userEmail}
        organizationName={identity.organizationName}
        unreadNotificationCount={identity.unreadNotificationCount}
      >
        <p className="notice">{t('cannotList')}</p>
      </DashboardShell>
    );
  }
  if (result.status !== 'ok') {
    notFound();
  }

  const { opportunity, matches } = result;
  const isDraft = opportunity.status === 'draft';
  const recoveryNeeded = !isDraft && needsProposalRecovery(proposalRows.map((row) => row.status));

  return (
    <DashboardShell
      area="ops"
      title={opportunity.title}
      lede={isDraft ? t('opportunityDraftLede') : t('opportunityLede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />

      <section className="dash-metrics" aria-label={t('status')}>
        <article className="dash-metric-card">
          <p className="dash-metric-label">{t('status')}</p>
          <p className={`dash-metric-pill ${isDraft ? 'is-warn' : 'is-ok'}`}>
            {opportunityStatusLabel(tLabels, opportunity.status)}
          </p>
          <p className="dash-metric-hint">
            {isDraft ? t('statusDraftHint') : t('statusPublishedHint')}
          </p>
        </article>
        <article className="dash-metric-card">
          <p className="dash-metric-label">{t('customer')}</p>
          <p className="dash-metric-preview">{result.customerOrganizationName}</p>
        </article>
        <article className="dash-metric-card">
          <p className="dash-metric-label">{t('category')}</p>
          <p className="dash-metric-preview">
            {categoryLabel(tLabels, opportunity.categorySlug, tOpp('notSet'))}
          </p>
        </article>
        <article className="dash-metric-card">
          <p className="dash-metric-label">{t('proposals')}</p>
          <p className="dash-metric-value">{proposalRows.length}</p>
        </article>
      </section>

      {isDraft ? (
        <section className="dash-action-banner ops-next-banner">
          <div>
            <p className="dash-action-kicker">{t('nextPublishKicker')}</p>
            <h2 className="dash-action-title">{t('publishNowTitle')}</h2>
            <p className="dash-action-copy">{t('publishHint')}</p>
          </div>
          <form action={publishOpportunityAction}>
            <input type="hidden" name="opportunityId" value={opportunity.id} />
            <button className="primary" type="submit">{t('publish')}</button>
          </form>
        </section>
      ) : recoveryNeeded ? (
        <section className="dash-action-banner ops-next-banner">
          <div>
            <p className="dash-action-kicker">{t('recoveryKicker')}</p>
            <h2 className="dash-action-title">{t('recoveryTitle')}</h2>
            <p className="dash-action-copy">{t('recoveryCopy')}</p>
          </div>
          <div className="dash-action-buttons">
            <Link className="button primary" href={`/admin/proposals?status=rejected`}>
              {t('recoveryReviewRejected')}
            </Link>
            <Link className="button ghost" href={`/admin`}>
              {t('recoveryPrepareNewNeed')}
            </Link>
          </div>
        </section>
      ) : (
        <section className="dash-action-banner">
          <div>
            <p className="dash-action-kicker">{t('nextReviewKicker')}</p>
            <h2 className="dash-action-title">{t('publishedWaitingTitle')}</h2>
            <p className="dash-action-copy">{t('publishedWaitingCopy')}</p>
          </div>
          <Link className="button primary" href="/admin/proposals">{t('reviewProposals')}</Link>
        </section>
      )}

      <section className="dash-panel">
        <h2 className="dash-panel-title">{t('publicBrief')}</h2>
        <p className="project-objective">{opportunity.publicBrief}</p>
        <p className="ops-work-meta" style={{ marginTop: '0.75rem' }}>
          {t('project')}: {result.projectName} ({projectStatusLabel(tLabels, result.projectStatus)})
          {opportunity.publishedAt
            ? ` · ${t('publishedAt')}: ${new Intl.DateTimeFormat(locale, {
                dateStyle: 'medium',
                timeStyle: 'short'
              }).format(opportunity.publishedAt)}`
        <div className="dash-section-head is-accent" style={{ marginBottom: '0.35rem' }}>
          <div className="dash-section-head-title">
            <span className="dash-section-icon" aria-hidden>
              <DocumentTextIcon />
            </span>
            <h2 className="dash-panel-title">{t('publicBrief')}</h2>
          </div>
        </div>
        <p className="project-objective">{opportunity.publicBrief}</p>
        <p className="ops-work-meta" style={{ marginTop: '0.75rem' }}>
          {t('project')}: {result.projectName} ({projectStatusLabel(tLabels, result.projectStatus)})
          {opportunity.publishedAt
            ? ` · ${t('publishedAt')}: ${new Intl.DateTimeFormat(locale, {
                dateStyle: 'medium',
                timeStyle: 'short'
              }).format(opportunity.publishedAt)}`
            : ''}
        </p>
      </section>

      <section className="dash-section">
        <OpsSectionHead title={t('buyerAnalysis')} copy={t('buyerAnalysisCopy')} icon={BeakerIcon} tone="violet" />
        {result.analysis ? (
          <div className="ops-analysis-panel">
            <p>{result.analysis.summary}</p>
            <div className="analysis-meta">
              <span>
                {t('adapter')}:{' '}
                {result.analysis.adapter === 'deterministic_dev'
                  ? t('evalAdapterDeterministic')
                  : result.analysis.adapter.replaceAll('_', ' ')}
              </span>
              <span>{t('completeness')}: {result.analysis.completenessScore}%</span>
              {result.analysis.suggestedCategorySlug ? (
                <span>
                  {t('category')}:{' '}
                  {categoryLabel(tLabels, result.analysis.suggestedCategorySlug)}
                </span>
              ) : null}
            </div>
            {result.analysis.items.length > 0 ? (
              <ul className="ops-card-list" style={{ marginTop: '0.85rem' }}>
                {result.analysis.items.slice(0, 8).map((item) => (
                  <li key={item.id} className="ops-mini-card">
                    <strong>{item.kind.replaceAll('_', ' ')}</strong>
                    <span className="muted"> · {item.decision.replaceAll('_', ' ')}</span>
                    <p className="analysis-content">{presentAnalysisItemContent(item.content)}</p>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : (
          <p className="notice">{t('noBuyerAnalysis')}</p>
        )}
      </section>

      <section className="dash-section">
        <OpsSectionHead
          title={t('matches')}
          copy={isDraft ? t('matchesAfterPublish') : t('matchesCopy')}
          icon={UserGroupIcon}
          tone="info"
        />
        {matches.length === 0 ? (
          <p className="notice">
            {opportunity.status === 'published' ? t('noMatchesPublished') : t('matchesAfterPublish')}
          </p>
        ) : (
          <ul className="ops-card-list">
            {matches.map((match) => (
              <li key={match.id} className="ops-mini-card">
                <strong>{match.providerName}</strong>
                <span className="muted"> · {matchStatusLabel(tLabels, match.status)}</span>
                <p>{eligibilityReasonLabel(tLabels, match.eligibilityReason)}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="dash-section">
        <OpsSectionHead title={t('aiOfferRanking')} copy={t('aiOfferRankingCopy')} icon={SparklesIcon} tone="rose" />
        {ranking && ranking.status === 'ok' && ranking.ranking.picks.length > 0 ? (
          <>
            <p className="notice">{ranking.ranking.summary}</p>
            <ul className="ops-card-list">
              {ranking.ranking.picks.map((pick) => (
                <li key={`${pick.dimension}-${pick.proposalId}`} className="ops-mini-card">
                  <strong>{t(`rank_${pick.dimension}`)}</strong>
                  <p className="ops-work-meta">{pick.providerName} · score {pick.totalScore}</p>
                  <p>{pick.reason}</p>
                  <Link className="text-link" href={`/admin/proposals/${pick.proposalId}`}>
                    {t('reviewOneProposal')}
                  </Link>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="notice">{t('noRankingYet')}</p>
        )}
      </section>

      <section className="dash-section">
        <OpsSectionHead title={t('proposals')} copy={t('proposalsSectionCopy')} icon={ClipboardDocumentCheckIcon} tone="accent" />
              }))
              : proposalRows.map((row) => ({
                id: row.id,
                providerName: row.providerName,
                meta: `${proposalStatusLabel(tLabels, row.status)} · v${row.currentVersion}`
              }))
            ).map((proposal) => (
              <li key={proposal.id} className="ops-work-card">
                <div className="ops-work-card-head">
                  <div>
                    <h3>{proposal.providerName}</h3>
                    <p className="ops-work-meta">{proposal.meta}</p>
                  </div>
                  <Link className="button primary" href={`/admin/proposals/${proposal.id}`}>
                    {t('reviewOneProposal')}
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="dash-action-buttons">
        <Link className="button ghost" href={`/support/new?opportunityId=${opportunityId}`}>
          {t('supportTicket')}
        </Link>
        <Link className="button ghost" href="/admin">{t('backAdmin')}</Link>
        <Link className="button ghost" href="/admin/opportunities">{t('allOpportunities')}</Link>
        <Link className="button ghost" href="/admin/proposals">{t('allProposals')}</Link>
      </div>
    </DashboardShell>
  );
        <Link className="button ghost pw-icon-button" href={`/support/new?opportunityId=${opportunityId}`}>
          <LifebuoyIcon className="pw-button-icon" aria-hidden />
