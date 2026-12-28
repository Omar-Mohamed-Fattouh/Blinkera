import { pageMetadata } from '@/lib/seo';
import {
  ArrowRightIcon,
  BriefcaseIcon,
  BuildingOffice2Icon,
  CheckCircleIcon,
  ClockIcon,
  DocumentDuplicateIcon,
  FolderIcon,
  GlobeAltIcon,
  RocketLaunchIcon,
  SparklesIcon,
  UsersIcon
} from '@heroicons/react/24/outline';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import {
  listOpportunitiesForOps,
  listProjectsWithoutOpportunity
} from '@blinkera/database/opportunities';
import { getPlatformAdminDirectory } from '@blinkera/database/platform-admin';
import { listProposalsForOps } from '@blinkera/database/proposals';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { OpsAiReviewInline } from '@/components/OpsAiReviewInline';
import { OpsRequirementPanel } from '@/components/OpsRequirementPanel';
import {
  ExecutiveCard,
  ExecutiveEmpty,
  ExecutiveHero,
  ExecutiveKpiCard,
  ExecutiveTabs,
  StatusPill
} from '@/components/executive/ExecutiveUi';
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
import { ToastMessage } from '@/components/ToastMessage';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type AdminTab = 'queue' | 'opportunities' | 'inventory';

function parseAdminTab(raw?: string): AdminTab {
  if (raw === 'opportunities' || raw === 'inventory') return raw;
  return 'queue';
}

export default async function AdminPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string; tab?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Admin');
  const tLabels = await getTranslations('MarketplaceLabels');
  const query = await searchParams;
  const activeTab = parseAdminTab(query.tab);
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
    discoverySessionId?: string | null;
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
      dependsOn?: Array<{
        id: string;
        title: string;
        status: string;
      }>;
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
  let inventory: {
    users: number;
    customers: number;
    providers: number;
    syntheticUsers: number;
    projects: number;
    awaitingReview: number;
    approved: number;
    requirements: number;
    listedProviders: number;
  } | null = null;
  let awaitingReviewProjects: Array<{
    id: string;
    name: string;
    organizationName: string;
    budget: string;
  }> = [];

  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    const directory = await getPlatformAdminDirectory(database, {
      userId: access.userId,
      organizationLimit: 1,
      userLimit: 1
    });
    if (directory.status === 'ok') {
      inventory = {
        users: directory.totals.users,
        customers: directory.totals.customers,
        providers: directory.totals.providers,
        syntheticUsers: directory.totals.syntheticUsers,
        projects: directory.totals.projects,
        awaitingReview: directory.projectsByStatus.awaitingReview,
        approved: directory.projectsByStatus.approved,
        requirements: directory.totals.requirements,
        listedProviders: directory.totals.listedProviders
      };
      awaitingReviewProjects = directory.awaitingReviewSample.slice(0, 20).map((row) => ({
        id: row.id,
        name: row.name,
        organizationName: row.organizationName,
        budget: row.budget
      }));
    }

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
      hero={false}
      pageHead={false}
    >
      <FormMessage error={query.error} notice={query.notice} />

      <ExecutiveHero
        eyebrow="Managed Marketplace Operations"
        title={t('title')}
        subtitle={t('lede')}
        actions={
          <>
            <Link
              href="/admin/opportunities"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/12 border border-white/20 px-4 py-2 text-[13px] font-semibold text-white no-underline hover:bg-white/20 transition"
            >
              {t('allOpportunities')}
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
        <ToastMessage kind="error">
          {t('dataFailed')}
        </ToastMessage>
      ) : null}

      {/* Always-visible 4-card Operations Queue KPIs */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6" aria-label={t('queueLabel')}>
        <ExecutiveKpiCard
          label={t('metricReady')}
          value={readyProjects.length}
          hint={t('metricReadyHint')}
          icon={<SparklesIcon className="h-4.5 w-4.5" />}
          tone={readyProjects.length > 0 ? 'amber' : 'slate'}
          href="/admin?tab=queue"
        />
        <ExecutiveKpiCard
          label={t('metricDraft')}
          value={draftOpportunities.length}
          hint={t('metricDraftHint')}
          icon={<ClockIcon className="h-4.5 w-4.5" />}
          tone={draftOpportunities.length > 0 ? 'indigo' : 'slate'}
          href="/admin?tab=opportunities"
        />
        <ExecutiveKpiCard
          label={t('metricPublished')}
          value={publishedOpportunities.length}
          hint={t('metricPublishedHint')}
          icon={<CheckCircleIcon className="h-4.5 w-4.5" />}
          tone="emerald"
          href="/admin/opportunities?status=published"
        />
        <ExecutiveKpiCard
          label={t('allProposals')}
          value={proposalInboxCount}
          hint={t('nextReviewCopy')}
          icon={<DocumentDuplicateIcon className="h-4.5 w-4.5" />}
          tone="sky"
          href="/admin/proposals"
        />
      </section>

      <ExecutiveTabs
        activeId={activeTab}
        tabs={[
          {
            id: 'queue',
            label: 'Sourcing Queue',
            href: '/admin?tab=queue',
            icon: <RocketLaunchIcon className="h-4 w-4" />,
            badge: readyProjects.length,
            description:
              'Your next recommended action plus approved buyer projects ready for AI review, requirement editing, and opportunity preparation.'
          },
          {
            id: 'opportunities',
            label: 'Recent Opportunities',
            href: '/admin?tab=opportunities',
            icon: <BriefcaseIcon className="h-4 w-4" />,
            badge: recentOpportunities.length,
            description:
              'Review newly prepared draft and published opportunities across active customer projects.'
          },
          {
            id: 'inventory',
            label: 'Platform Snapshot & Handoffs',
            href: '/admin?tab=inventory',
            icon: <BuildingOffice2Icon className="h-4 w-4" />,
            badge: awaitingReviewProjects.length,
            description:
              'High-level marketplace inventory and customer projects still awaiting buyer handoff before entering Operations.'
          }
        ]}
      />

      {/* TAB 1: Sourcing Queue + Playbook */}
      {activeTab === 'queue' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <div className="xl:col-span-8 space-y-6">
            <div className="rounded-2xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50/90 via-white to-white p-5 shadow-[0_2px_12px_rgba(24,68,46,0.05)] flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-[#18442e] mb-1">
                  <RocketLaunchIcon className="h-3.5 w-3.5" />
                  <span>{nextAction.kicker}</span>
                </div>
                <h2 className="m-0 text-lg font-bold text-slate-900">{nextAction.title}</h2>
                <p className="mt-1 mb-0 text-sm text-slate-600">{nextAction.copy}</p>
              </div>
              <div className="shrink-0">
                {nextAction.projectId ? (
                  <form action={prepareOpportunityAction}>
                    <input type="hidden" name="projectId" value={nextAction.projectId} />
                    {nextAction.requirementId ? (
                      <input type="hidden" name="requirementId" value={nextAction.requirementId} />
                    ) : null}
                    <button className="primary" type="submit">
                      {nextAction.cta}
                    </button>
                  </form>
                ) : null}
                {nextAction.href && nextAction.cta ? (
                  <Link className="button primary" href={nextAction.href}>
                    {nextAction.cta}
                  </Link>
                ) : null}
              </div>
            </div>

            <ExecutiveCard
              title={t('approvedHeading')}
              subtitle={t('approvedCopy')}
              badge={readyProjects.length}
              icon={<SparklesIcon className="h-5 w-5" />}
              flush
            >
              {readyProjects.length === 0 ? (
                <ExecutiveEmpty
                  icon={<SparklesIcon className="h-5 w-5" />}
                  title={draftOpportunities.length > 0 ? t('noneWaitingContinue') : t('noneWaiting')}
                />
              ) : (
                <div className="divide-y divide-slate-100">
                  {readyProjects.map((project) => (
                    <div key={project.id} className="p-5 hover:bg-slate-50/40 transition">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 mb-1">
                            <StatusPill label={t('readyBadge')} tone="amber" />
                            {project.suggestedCategorySlug ? (
                              <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                                {categoryLabel(tLabels, project.suggestedCategorySlug)}
                              </span>
                            ) : null}
                            {project.budget.trim() ? (
                              <span className="text-xs font-bold text-[#18442e]">
                                {t('budget')}: {project.budget}
                              </span>
                            ) : null}
                          </div>
                          <h3 className="m-0 text-[15.5px] font-bold text-slate-900">{project.name}</h3>
                          <p className="mt-0.5 mb-1.5 text-xs text-slate-500">
                            {t('customer')}: <strong className="text-slate-700">{project.organizationName}</strong>
                          </p>
                          <p className="m-0 text-sm text-slate-600 line-clamp-2">{project.objective}</p>
                          {project.discoverySessionId ? (
                            <div className="mt-2.5 flex flex-wrap gap-2">
                              <Link className="button ghost !py-1 !px-2.5 !text-xs !rounded-lg" href={`/discover/${project.discoverySessionId}`}>
                                {t('openDiscovery')}
                              </Link>
                              <Link className="button ghost !py-1 !px-2.5 !text-xs !rounded-lg" href={`/discover/${project.discoverySessionId}/blueprint`}>
                                {t('openBlueprint')}
                              </Link>
                            </div>
                          ) : null}
                        </div>
                        <form action={prepareOpportunityAction} className="shrink-0">
                          <input type="hidden" name="projectId" value={project.id} />
                          <button className="primary !py-2 !px-4 !text-xs !rounded-xl" type="submit">
                            {t('prepare')}
                          </button>
                        </form>
                      </div>

                      <details className="dash-advanced mt-4">
                        <summary className="cursor-pointer text-xs font-semibold text-[#18442e]">
                          {t('requirementsHeading')} ({project.requirements.length})
                        </summary>
                        <div className="dash-advanced-body mt-3">
                          {project.analysisSummary ? (
                            <p className="text-sm text-slate-700 mb-3">{project.analysisSummary}</p>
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
                              answeredClarification: t('answeredClarification'),
                              readinessHeading: t('readinessHeading'),
                              dependsOn: t('dependsOn')
                            }}
                          />
                        </div>
                      </details>
                    </div>
                  ))}
                </div>
              )}
            </ExecutiveCard>
          </div>

          <aside className="xl:col-span-4 space-y-6" aria-label={t('deskLinksLabel')}>
            <ExecutiveCard title={t('flowLabel')}>
              <ol className="space-y-3 list-none p-0 m-0" aria-label={t('flowLabel')}>
                {[
                  { step: 1, title: t('flowStep1Title'), active: readyProjects.length > 0 },
                  { step: 2, title: t('flowStep2Title'), active: draftOpportunities.length > 0 },
                  { step: 3, title: t('flowStep3Title'), active: publishedOpportunities.length > 0 },
                  { step: 4, title: t('flowStep4Title'), active: proposalInboxCount > 0 }
                ].map((item) => (
                  <li
                    key={item.step}
                    className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm ${
                      item.active
                        ? 'border-emerald-200 bg-emerald-50/70 text-[#18442e] font-semibold'
                        : 'border-slate-200/75 bg-slate-50/40 text-slate-600'
                    }`}
                  >
                    <span
                      className={`h-6 w-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                        item.active ? 'bg-[#18442e] text-white' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {item.step}
                    </span>
                    <span>{item.title}</span>
                  </li>
                ))}
              </ol>
            </ExecutiveCard>

            <ExecutiveCard title={t('deskLinksTitle')} subtitle={t('deskLinksCopy')} flush>
              <div className="divide-y divide-slate-100">
                {[
                  { href: '/admin/opportunities', label: t('allOpportunities') },
                  { href: '/admin/opportunities?status=draft', label: t('quickFilterDraft') },
                  { href: '/admin/proposals', label: t('allProposals') },
                  { href: '/admin/proposals?status=submitted', label: t('quickFilterSubmitted') },
                  { href: '/admin/verification', label: t('openVerification') },
                  { href: '/admin/commerce', label: t('openCommerce') },
                  { href: '/admin/platform', label: t('openPlatformAdmin') }
                ].map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="flex items-center justify-between px-5 py-3 text-[13.5px] font-medium text-slate-700 no-underline hover:bg-slate-50 hover:text-[#18442e] transition"
                  >
                    <span>{item.label}</span>
                    <ArrowRightIcon className="h-3.5 w-3.5 text-slate-400" />
                  </Link>
                ))}
              </div>
            </ExecutiveCard>
          </aside>
        </div>
      ) : null}

      {/* TAB 2: Recent Opportunities */}
      {activeTab === 'opportunities' ? (
        <ExecutiveCard
          title={t('recentHeading')}
          subtitle={t('recentCopy')}
          badge={recentOpportunities.length}
          icon={<BriefcaseIcon className="h-5 w-5" />}
          action={
            <Link className="button ghost !py-1.5 !px-3 !text-xs !rounded-xl" href="/admin/opportunities">
              {t('allOpportunities')}
            </Link>
          }
          flush
        >
          {recentOpportunities.length === 0 ? (
            <ExecutiveEmpty icon={<BriefcaseIcon className="h-5 w-5" />} title={t('noneYet')} />
          ) : (
            <div className="divide-y divide-slate-100">
              {recentOpportunities.map((opportunity) => {
                const cta = opportunity.status === 'draft' ? t('openAndPublish') : t('openOpportunity');
                return (
                  <div key={opportunity.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-slate-50/60 transition">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 mb-0.5">
                        <StatusPill
                          label={opportunityStatusLabel(tLabels, opportunity.status)}
                          tone={opportunity.status === 'draft' ? 'amber' : opportunity.status === 'published' ? 'emerald' : 'slate'}
                        />
                        <span className="text-xs text-slate-500">
                          {t('customer')}: {opportunity.customerOrganizationName}
                        </span>
                      </div>
                      <h3 className="m-0 text-sm font-bold text-slate-900">
                        {opportunity.categorySlug
                          ? `${categoryLabel(tLabels, opportunity.categorySlug)} — ${opportunity.projectName}`
                          : opportunity.title}
                      </h3>
                    </div>
                    <Link className="button primary !py-1.5 !px-3.5 !text-xs !rounded-xl shrink-0" href={`/admin/opportunities/${opportunity.id}`}>
                      {cta}
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </ExecutiveCard>
      ) : null}

      {/* TAB 3: Platform Snapshot & Awaiting Review Handoffs */}
      {activeTab === 'inventory' ? (
        <div className="space-y-6">
          {inventory ? (
            <ExecutiveCard
              title={t('inventoryHeading')}
              subtitle={t('inventoryCopy')}
              icon={<BuildingOffice2Icon className="h-5 w-5" />}
              action={
                <Link className="button ghost !py-1.5 !px-3 !text-xs !rounded-xl" href="/admin/platform">
                  {t('openPlatformAdmin')}
                </Link>
              }
            >
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 mb-3">
                <div className="rounded-xl border border-slate-200/75 bg-slate-50/50 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                    <UsersIcon className="h-3.5 w-3.5" />
                    <span>{t('inventoryUsers')}</span>
                  </div>
                  <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">{inventory.users}</div>
                  <div className="text-[11px] text-slate-500">{t('inventorySynthUsers', { count: inventory.syntheticUsers })}</div>
                </div>
                <div className="rounded-xl border border-slate-200/75 bg-slate-50/50 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                    <BuildingOffice2Icon className="h-3.5 w-3.5" />
                    <span>{t('inventoryCustomers')}</span>
                  </div>
                  <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">{inventory.customers}</div>
                </div>
                <div className="rounded-xl border border-slate-200/75 bg-slate-50/50 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                    <GlobeAltIcon className="h-3.5 w-3.5" />
                    <span>{t('inventoryProviders')}</span>
                  </div>
                  <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">{inventory.providers}</div>
                  <div className="text-[11px] text-slate-500">{t('inventoryListed', { count: inventory.listedProviders })}</div>
                </div>
                <div className="rounded-xl border border-slate-200/75 bg-slate-50/50 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                    <FolderIcon className="h-3.5 w-3.5" />
                    <span>{t('inventoryProjects')}</span>
                  </div>
                  <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">{inventory.projects}</div>
                  <div className="text-[11px] text-slate-500">
                    {t('inventoryProjectSplit', {
                      awaiting: inventory.awaitingReview,
                      approved: inventory.approved,
                      requirements: inventory.requirements
                    })}
                  </div>
                </div>
              </div>
              <p className="m-0 text-xs text-slate-500">{t('inventoryQueueNote')}</p>
            </ExecutiveCard>
          ) : null}

          <ExecutiveCard
            title={t('awaitingReviewHeading')}
            subtitle={t('awaitingReviewCopy')}
            badge={awaitingReviewProjects.length}
            icon={<ClockIcon className="h-5 w-5" />}
            flush
          >
            {awaitingReviewProjects.length === 0 ? (
              <ExecutiveEmpty title="No projects currently awaiting buyer handoff." />
            ) : (
              <div className="divide-y divide-slate-100">
                {awaitingReviewProjects.map((project) => (
                  <div key={project.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-slate-50/60 transition">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 mb-0.5">
                        <StatusPill label={t('awaitingReviewBadge')} tone="amber" />
                        <span className="text-xs text-slate-500">{t('customer')}: {project.organizationName}</span>
                        {project.budget.trim() ? (
                          <span className="text-xs font-semibold text-[#18442e]">· {project.budget}</span>
                        ) : null}
                      </div>
                      <h3 className="m-0 text-sm font-bold text-slate-900">{project.name}</h3>
                    </div>
                    <Link className="button ghost !py-1.5 !px-3 !text-xs !rounded-xl" href="/admin/platform">
                      {t('openPlatformAdmin')}
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </ExecutiveCard>
        </div>
      ) : null}
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/admin');
