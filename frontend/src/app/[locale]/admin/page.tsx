import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import {
  listOpportunitiesForOps,
  listProjectsWithoutOpportunity
} from '@blinkera/database/opportunities';
import { listProposalsForOps } from '@blinkera/database/proposals';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { OpsAiReviewInline } from '@/components/OpsAiReviewInline';
import { OpsRequirementPanel } from '@/components/OpsRequirementPanel';
import { Link } from '@/i18n/navigation';
import {
  categoryLabel,
  opportunityStatusLabel
} from '@/lib/i18n/marketplace-labels';
import { prepareOpportunityAction } from '@/lib/server/admin-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { requirePlatformWorkspace } from '@/lib/server/workspace-guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function statusTone(status: string): 'warn' | 'ok' | 'neutral' {
  if (status === 'draft') return 'warn';
  if (status === 'published') return 'ok';
  return 'neutral';
}

export default async function AdminPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Admin');
  const tLabels = await getTranslations('MarketplaceLabels');
  const query = await searchParams;
  const access = await requirePlatformWorkspace('/admin');
  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/ops');
    throw new Error('Expected identity.');
  }

  let unavailable = false;
  let proposalInboxCount = 0;
  let readyProjects: Array<{
    id: string;
    name: string;
    organizationName: string;
    objective: string;
    budget: string;
    deadline: string;
    analysisSummary: string | null;
    completenessScore: number | null;
    suggestedCategorySlug: string | null;
    analysisAdapter: string | null;
    requirements: Array<{
      id: string;
      title: string;
      description: string;
      categorySlug: string | null;
      priority: string;
      origin: string;
      confidence: number;
      reason: string;
      status: string;
      clarificationQuestion: string | null;
      clarificationAnswer: string | null;
      clarificationAskedAt: Date | null;
      clarificationAnsweredAt: Date | null;
      opportunityId: string | null;
    }>;
  }> = [];
  let recentOpportunities: Array<{
    id: string;
    title: string;
    status: string;
    categorySlug: string | null;
    customerOrganizationName: string;
    projectName: string;
  }> = [];

  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    const [projectsResult, opportunitiesResult, proposalsResult] = await Promise.all([
      listProjectsWithoutOpportunity(database, { userId: access.userId, limit: 50 }),
      listOpportunitiesForOps(database, { userId: access.userId, limit: 20 }),
      listProposalsForOps(database, { userId: access.userId, limit: 1 })
    ]);
    if (projectsResult.status === 'ok') {
      readyProjects = projectsResult.rows;
    }
    if (opportunitiesResult.status === 'ok') {
      recentOpportunities = opportunitiesResult.rows;
    }
    if (proposalsResult.status === 'ok') {
      proposalInboxCount = proposalsResult.total;
    }
  } catch (error) {
    logServerError('admin.overview_failed', 'admin', error);
    unavailable = true;
  }

  const draftOpportunities = recentOpportunities.filter((row) => row.status === 'draft');
  const publishedOpportunities = recentOpportunities.filter((row) => row.status === 'published');
  const nextDraft = draftOpportunities[0] ?? null;
  const nextReady = readyProjects[0] ?? null;
  const nextRequirement = nextReady?.requirements.find((requirement) => (
    !requirement.opportunityId
    && (requirement.status === 'suggested' || requirement.status === 'approved')
  )) ?? null;

  const nextAction = nextReady
    ? {
        kicker: t('nextPrepareKicker'),
        title: t('nextPrepareTitle'),
        copy: nextRequirement
          ? t('nextPrepareRequirementCopy', {
            requirement: nextRequirement.title,
            name: nextReady.name,
            customer: nextReady.organizationName
          })
          : t('nextPrepareCopy', { name: nextReady.name, customer: nextReady.organizationName }),
        href: null as string | null,
        projectId: nextReady.id,
        requirementId: nextRequirement?.id ?? null,
        cta: t('prepare')
      }
    : nextDraft
      ? {
          kicker: t('nextPublishKicker'),
          title: t('nextPublishTitle'),
          copy: t('nextPublishCopy', { name: nextDraft.title, customer: nextDraft.customerOrganizationName }),
          href: `/admin/opportunities/${nextDraft.id}`,
          projectId: null as string | null,
          requirementId: null as string | null,
          cta: t('openAndPublish')
        }
      : proposalInboxCount > 0
        ? {
            kicker: t('nextReviewKicker'),
            title: t('nextReviewTitle'),
            copy: t('nextReviewCopy'),
            href: '/admin/proposals',
            projectId: null as string | null,
            requirementId: null as string | null,
            cta: t('reviewProposals')
          }
        : publishedOpportunities[0]
          ? {
              kicker: t('nextAwaitOffersKicker'),
              title: t('nextAwaitOffersTitle'),
              copy: t('nextAwaitOffersCopy'),
              href: '/admin/opportunities?status=published',
              projectId: null as string | null,
              requirementId: null as string | null,
              cta: t('openPublishedOpportunities')
            }
          : {
              kicker: t('nextWaitKicker'),
              title: t('nextWaitTitle'),
              copy: t('nextWaitCopy'),
              href: null as string | null,
              projectId: null as string | null,
              requirementId: null as string | null,
              cta: null as string | null
            };

  return (
    <DashboardShell
      area="ops"
      title={t('title')}
      lede={t('lede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />
      {unavailable ? <p className="error" role="alert">{t('dataFailed')}</p> : null}

      <ol className="ops-flow" aria-label={t('flowLabel')}>
        <li className={readyProjects.length > 0 ? 'is-active' : undefined}>
          <span className="ops-flow-step">1</span>
          <div>
            <strong>{t('flowStep1Title')}</strong>
            <p>{t('flowStep1Copy')}</p>
          </div>
        </li>
        <li className={draftOpportunities.length > 0 ? 'is-active' : undefined}>
          <span className="ops-flow-step">2</span>
          <div>
            <strong>{t('flowStep2Title')}</strong>
            <p>{t('flowStep2Copy')}</p>
          </div>
        </li>
        <li className={publishedOpportunities.length > 0 ? 'is-active' : undefined}>
          <span className="ops-flow-step">3</span>
          <div>
            <strong>{t('flowStep3Title')}</strong>
            <p>{t('flowStep3Copy')}</p>
          </div>
        </li>
        <li>
          <span className="ops-flow-step">4</span>
          <div>
            <strong>{t('flowStep4Title')}</strong>
            <p>{t('flowStep4Copy')}</p>
          </div>
        </li>
      </ol>

      <section className="dash-metrics" aria-label={t('queueLabel')}>
        <article className="dash-metric-card">
          <p className="dash-metric-label">{t('metricReady')}</p>
          <p className="dash-metric-value">{readyProjects.length}</p>
          <p className="dash-metric-hint">{t('metricReadyHint')}</p>
        </article>
        <article className="dash-metric-card">
          <p className="dash-metric-label">{t('metricDraft')}</p>
          <p className="dash-metric-value">{draftOpportunities.length}</p>
          <p className="dash-metric-hint">{t('metricDraftHint')}</p>
        </article>
        <article className="dash-metric-card">
          <p className="dash-metric-label">{t('metricPublished')}</p>
          <p className="dash-metric-value">{publishedOpportunities.length}</p>
          <p className="dash-metric-hint">{t('metricPublishedHint')}</p>
        </article>
      </section>

      <section className="dash-action-banner ops-next-banner">
        <div>
          <p className="dash-action-kicker">{nextAction.kicker}</p>
          <h2 className="dash-action-title">{nextAction.title}</h2>
          <p className="dash-action-copy">{nextAction.copy}</p>
        </div>
        <div className="dash-action-buttons">
          {nextAction.projectId ? (
            <form action={prepareOpportunityAction}>
              <input type="hidden" name="projectId" value={nextAction.projectId} />
              {nextAction.requirementId ? (
                <input type="hidden" name="requirementId" value={nextAction.requirementId} />
              ) : null}
              <button className="primary" type="submit">{nextAction.cta}</button>
            </form>
          ) : null}
          {nextAction.href && nextAction.cta ? (
            <Link className="button primary" href={nextAction.href}>{nextAction.cta}</Link>
          ) : null}
        </div>
      </section>

      <section className="dash-section">
        <div className="dash-section-head">
          <h2>{t('approvedHeading')}</h2>
          <p>{t('approvedCopy')}</p>
        </div>
        {readyProjects.length === 0 ? (
          <p className="notice">{draftOpportunities.length > 0 ? t('noneWaitingContinue') : t('noneWaiting')}</p>
        ) : (
          <ul className="ops-card-list">
            {readyProjects.map((project) => (
              <li key={project.id} className="ops-work-card">
                <div className="ops-work-card-head">
                  <div>
                    <p className="ops-work-kicker">{t('readyBadge')}</p>
                    <h3>{project.name}</h3>
                    <p className="ops-work-meta">{t('customer')}: {project.organizationName}</p>
                  </div>
                </div>
                <p className="project-objective ops-work-brief">{project.objective}</p>
                {(project.budget.trim() || project.deadline.trim()) ? (
                  <div className="ops-project-meta">
                    {project.budget.trim() ? <span><strong>{t('budget')}</strong> {project.budget}</span> : null}
                    {project.deadline.trim() ? <span><strong>{t('timeline')}</strong> {project.deadline}</span> : null}
                  </div>
                ) : null}
                {project.analysisSummary ? (
                  <div className="ops-analysis-panel">
                    <p className="ops-analysis-kicker">{t('buyerAnalysis')}</p>
                    <p>{project.analysisSummary}</p>
                    <div className="analysis-meta">
                      {project.analysisAdapter ? <span>{t('adapter')}: {project.analysisAdapter}</span> : null}
                      {typeof project.completenessScore === 'number' ? (
                        <span>{t('completeness')}: {project.completenessScore}%</span>
                      ) : null}
                      {project.suggestedCategorySlug ? (
                        <span>{t('category')}: {categoryLabel(tLabels, project.suggestedCategorySlug)}</span>
                      ) : null}
                    </div>
                  </div>
                ) : (
                  <p className="notice">{t('noBuyerAnalysis')}</p>
                )}
                <OpsAiReviewInline
                  name={project.name}
                  objective={project.objective}
                  budget={project.budget}
                  deadline={project.deadline}
                  analysisSummary={project.analysisSummary}
                  requirementTitles={project.requirements.map((row) => row.title)}
                  labels={{
                    heading: t('opsAiHeading'),
                    missing: t('opsAiMissing'),
                    risks: t('opsAiRisks'),
                    questions: t('opsAiQuestions'),
                    strategy: t('opsAiStrategy'),
                    categories: t('opsAiCategories')
                  }}
                />
                {project.requirements.length > 0 ? (
                  <OpsRequirementPanel
                    projectId={project.id}
                    requirements={project.requirements}
                    labels={{
                      requirementsHeading: t('requirementsHeading'),
                      prepareRequirement: t('prepareRequirement'),
                      openOpportunity: t('openOpportunity'),
                      addRequirement: t('addRequirement'),
                      editRequirement: t('editRequirement'),
                      saveRequirement: t('saveRequirement'),
                      rejectRequirement: t('rejectRequirement'),
                      cancelRequirement: t('cancelRequirement'),
                      askClarification: t('askClarification'),
                      sendClarification: t('sendClarification'),
                      title: t('requirementTitle'),
                      description: t('requirementDescription'),
                      category: t('category'),
                      priority: t('requirementPriority'),
                      reason: t('requirementReason'),
                      clarificationQuestion: t('clarificationQuestion'),
                      clarificationAnswer: t('clarificationAnswer'),
                      sourcingRole: t('sourcingRole'),
                      waitingClarification: t('waitingClarification'),
                      answeredClarification: t('answeredClarification')
                    }}
                  />
                ) : (
                  <>
                    <form action={prepareOpportunityAction}>
                      <input type="hidden" name="projectId" value={project.id} />
                      <button className="primary" type="submit">{t('prepare')}</button>
                    </form>
                    <OpsRequirementPanel
                      projectId={project.id}
                      requirements={[]}
                      labels={{
                        requirementsHeading: t('requirementsHeading'),
                        prepareRequirement: t('prepareRequirement'),
                        openOpportunity: t('openOpportunity'),
                        addRequirement: t('addRequirement'),
                        editRequirement: t('editRequirement'),
                        saveRequirement: t('saveRequirement'),
                        rejectRequirement: t('rejectRequirement'),
                        cancelRequirement: t('cancelRequirement'),
                        askClarification: t('askClarification'),
                        sendClarification: t('sendClarification'),
                        title: t('requirementTitle'),
                        description: t('requirementDescription'),
                        category: t('category'),
                        priority: t('requirementPriority'),
                        reason: t('requirementReason'),
                        clarificationQuestion: t('clarificationQuestion'),
                        clarificationAnswer: t('clarificationAnswer'),
                        sourcingRole: t('sourcingRole'),
                        waitingClarification: t('waitingClarification'),
                        answeredClarification: t('answeredClarification')
                      }}
                    />
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="dash-section">
        <div className="dash-section-head">
          <h2>{t('recentHeading')}</h2>
          <p>{t('recentCopy')}</p>
        </div>
        {recentOpportunities.length === 0 ? (
          <p className="notice">{t('noneYet')}</p>
        ) : (
          <ul className="ops-card-list">
            {recentOpportunities.map((opportunity) => {
              const tone = statusTone(opportunity.status);
              const cta = opportunity.status === 'draft' ? t('openAndPublish') : t('openOpportunity');
              return (
                <li key={opportunity.id} className="ops-work-card">
                  <div className="ops-work-card-head">
                    <div>
                      <p className={`ops-status-pill is-${tone}`}>
                        {opportunityStatusLabel(tLabels, opportunity.status)}
                      </p>
                      <h3>
                        {opportunity.categorySlug
                          ? `${categoryLabel(tLabels, opportunity.categorySlug)} — ${opportunity.projectName}`
                          : opportunity.title}
                      </h3>
                      <p className="ops-work-meta">
                        {t('customer')}: {opportunity.customerOrganizationName}
                        {opportunity.categorySlug
                          ? ` · ${t('category')}: ${categoryLabel(tLabels, opportunity.categorySlug)}`
                          : ''}
                      </p>
                    </div>
                    <Link className="button primary" href={`/admin/opportunities/${opportunity.id}`}>
                      {cta}
                    </Link>
                  </div>
                  <p className="ops-work-meta">{t('project')}: {opportunity.projectName}</p>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="dash-section" aria-label={t('deskLinksLabel')}>
        <div className="dash-section-head">
          <h2>{t('deskLinksTitle')}</h2>
          <p>{t('deskLinksCopy')}</p>
        </div>
        <div className="dash-action-buttons">
          <Link className="button ghost" href="/admin/opportunities">{t('allOpportunities')}</Link>
          <Link className="button ghost" href="/admin/opportunities?status=draft">{t('quickFilterDraft')}</Link>
          <Link className="button ghost" href="/admin/proposals">{t('allProposals')}</Link>
          <Link className="button ghost" href="/admin/proposals?status=submitted">{t('quickFilterSubmitted')}</Link>
          <Link className="button ghost" href="/admin/verification">{t('openVerification')}</Link>
          <Link className="button ghost" href="/admin/commerce">{t('openCommerce')}</Link>
          <Link className="button ghost" href="/admin/platform">{t('openPlatformAdmin')}</Link>
        </div>
      </section>
    </DashboardShell>
  );
}
