import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import {
  listOpportunitiesForOps,
  listProjectsWithoutOpportunity
} from '@blinkera/database/opportunities';
import { listProposalsForOps } from '@blinkera/database/proposals';
import {
  BoltIcon,
  CheckBadgeIcon,
  ClipboardDocumentListIcon,
  DocumentDuplicateIcon,
  GlobeAltIcon,
  SparklesIcon
} from '@heroicons/react/24/outline';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { OpsAiReviewInline } from '@/components/OpsAiReviewInline';
import { OpsMetricCard, OpsSectionHead } from '@/components/OpsMetricCard';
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
import { getOpsOverviewViaMarketplaceApi } from '@/lib/server/marketplace-api';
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
      clarificationAskedAt: string | null;
      clarificationAnsweredAt: string | null;
      opportunityId: string | null;
      clarificationMessages?: Array<{
        id: string;
        authorKind: string;
        body: string;
        createdAt: string;
      }>;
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
    const nest = await getOpsOverviewViaMarketplaceApi({
      readyLimit: 50,
      opportunityLimit: 20
    });
    if (nest.status === 'ok') {
      readyProjects = nest.readyProjects;
      recentOpportunities = nest.recentOpportunities;
      proposalInboxCount = nest.proposalInboxCount;
    } else if (nest.status === 'forbidden') {
      unavailable = true;
    } else {
      const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
      const [projectsResult, opportunitiesResult, proposalsResult] = await Promise.all([
        listProjectsWithoutOpportunity(database, { userId: access.userId, limit: 50 }),
        listOpportunitiesForOps(database, { userId: access.userId, limit: 20 }),
        listProposalsForOps(database, { userId: access.userId, limit: 1 })
      ]);
      if (projectsResult.status === 'ok') {
        readyProjects = projectsResult.rows.map((project) => ({
          ...project,
          requirements: project.requirements.map((requirement) => ({
            ...requirement,
            clarificationAskedAt: requirement.clarificationAskedAt
              ? requirement.clarificationAskedAt.toISOString()
              : null,
            clarificationAnsweredAt: requirement.clarificationAnsweredAt
              ? requirement.clarificationAnsweredAt.toISOString()
              : null,
            clarificationMessages: (requirement.clarificationMessages ?? []).map((message) => ({
              id: message.id,
              authorKind: message.authorKind,
              body: message.body,
              createdAt: message.createdAt.toISOString()
            }))
          }))
        }));
      }
      if (opportunitiesResult.status === 'ok') {
        recentOpportunities = opportunitiesResult.rows;
      }
      if (proposalsResult.status === 'ok') {
        proposalInboxCount = proposalsResult.total;
      }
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

      <div className="dash-layout-split">
        <div className="dash-layout-main">
          <section className="dash-next-strip">
            <div>
              <p className="dash-next-strip-kicker">{nextAction.kicker}</p>
              <h2 className="dash-next-strip-title">{nextAction.title}</h2>
              <p className="dash-next-strip-copy">{nextAction.copy}</p>
            </div>
            <div className="dash-feed-actions">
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

          <section className="dash-metrics" aria-label={t('queueLabel')}>
            <OpsMetricCard
              label={t('metricReady')}
              icon={BoltIcon}
              tone="warn"
              value={<p className="dash-metric-value">{readyProjects.length}</p>}
              hint={t('metricReadyHint')}
            />
            <OpsMetricCard
              label={t('metricDraft')}
              icon={DocumentDuplicateIcon}
              tone="info"
              value={<p className="dash-metric-value">{draftOpportunities.length}</p>}
              hint={t('metricDraftHint')}
            />
            <OpsMetricCard
              label={t('metricPublished')}
              icon={GlobeAltIcon}
              tone="accent"
              value={<p className="dash-metric-value">{publishedOpportunities.length}</p>}
              hint={t('metricPublishedHint')}
            />
            <OpsMetricCard
              label={t('allProposals')}
              icon={ClipboardDocumentListIcon}
              tone="violet"
              value={<p className="dash-metric-value">{proposalInboxCount}</p>}
              hint={t('nextReviewCopy')}
            />
          </section>

          <section className="dash-section">
            <OpsSectionHead title={t('recentHeading')} copy={t('recentCopy')} icon={SparklesIcon} tone="accent" />
            {recentOpportunities.length === 0 ? (
              <p className="notice">{t('noneYet')}</p>
            ) : (
              <ul className="dash-feed">
                {recentOpportunities.map((opportunity) => {
                  const tone = statusTone(opportunity.status);
                  const cta = opportunity.status === 'draft' ? t('openAndPublish') : t('openOpportunity');
                  return (
                    <li key={opportunity.id} className="dash-feed-item">
                      <div>
                        <span className={`dash-status is-${tone}`}>
                          {opportunityStatusLabel(tLabels, opportunity.status)}
                        </span>
                        <h3 className="dash-feed-title">
                          {opportunity.categorySlug
                            ? `${categoryLabel(tLabels, opportunity.categorySlug)} — ${opportunity.projectName}`
                            : opportunity.title}
                        </h3>
                        <p className="dash-feed-meta">
                          <span>{t('customer')}: {opportunity.customerOrganizationName}</span>
                          <span>{t('project')}: {opportunity.projectName}</span>
                        </p>
                      </div>
                      <div className="dash-feed-actions">
                        <Link className="button primary" href={`/admin/opportunities/${opportunity.id}`}>
                          {cta}
                        </Link>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="dash-section">
            <OpsSectionHead title={t('approvedHeading')} copy={t('approvedCopy')} icon={CheckBadgeIcon} tone="warn" />
            {readyProjects.length === 0 ? (
              <p className="notice">{draftOpportunities.length > 0 ? t('noneWaitingContinue') : t('noneWaiting')}</p>
            ) : (
              <ul className="dash-feed">
                {readyProjects.map((project) => (
                  <li key={project.id} className="dash-feed-item">
                    <div>
                      <span className="dash-status is-warn">{t('readyBadge')}</span>
                      <h3 className="dash-feed-title">{project.name}</h3>
                      <p className="dash-feed-meta">
                        <span>{t('customer')}: {project.organizationName}</span>
                        {project.budget.trim() ? <span>{t('budget')}: {project.budget}</span> : null}
                        {project.suggestedCategorySlug ? (
                          <span>{t('category')}: {categoryLabel(tLabels, project.suggestedCategorySlug)}</span>
                        ) : null}
                      </p>
                      <p className="dash-feed-meta line-clamp-2">{project.objective}</p>
                    </div>
                    <div className="dash-feed-actions">
                      <form action={prepareOpportunityAction}>
                        <input type="hidden" name="projectId" value={project.id} />
                        <button className="primary" type="submit">{t('prepare')}</button>
                      </form>
                    </div>
                    <details className="dash-advanced col-span-full mt-1">
                      <summary>{t('requirementsHeading')}</summary>
                      <div className="dash-advanced-body">
                        {project.analysisSummary ? (
                          <p>{project.analysisSummary}</p>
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
                      </div>
                    </details>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="dash-layout-aside" aria-label={t('deskLinksLabel')}>
          <div className="dash-aside-card">
            <h2>{t('flowLabel')}</h2>
            <ol className="ops-flow ops-flow-compact" aria-label={t('flowLabel')}>
              <li className={readyProjects.length > 0 ? 'is-active' : undefined}>
                <span className="ops-flow-step">1</span>
                <div>
                  <strong>{t('flowStep1Title')}</strong>
                </div>
              </li>
              <li className={draftOpportunities.length > 0 ? 'is-active' : undefined}>
                <span className="ops-flow-step">2</span>
                <div>
                  <strong>{t('flowStep2Title')}</strong>
                </div>
              </li>
              <li className={publishedOpportunities.length > 0 ? 'is-active' : undefined}>
                <span className="ops-flow-step">3</span>
                <div>
                  <strong>{t('flowStep3Title')}</strong>
                </div>
              </li>
              <li>
                <span className="ops-flow-step">4</span>
                <div>
                  <strong>{t('flowStep4Title')}</strong>
                </div>
              </li>
            </ol>
          </div>
          <div className="dash-aside-card">
            <h2>{t('deskLinksTitle')}</h2>
            <p>{t('deskLinksCopy')}</p>
            <ul className="dash-aside-links">
              <li><Link href="/admin/opportunities">{t('allOpportunities')}</Link></li>
              <li><Link href="/admin/opportunities?status=draft">{t('quickFilterDraft')}</Link></li>
              <li><Link href="/admin/proposals">{t('allProposals')}</Link></li>
              <li><Link href="/admin/proposals?status=submitted">{t('quickFilterSubmitted')}</Link></li>
              <li><Link href="/admin/verification">{t('openVerification')}</Link></li>
              <li><Link href="/admin/commerce">{t('openCommerce')}</Link></li>
              <li><Link href="/admin/platform">{t('openPlatformAdmin')}</Link></li>
            </ul>
          </div>
        </aside>
      </div>
    </DashboardShell>
  );
}
