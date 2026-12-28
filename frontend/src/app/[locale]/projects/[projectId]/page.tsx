import { pageMetadata } from '@/lib/seo';
import {
  ArrowLeftIcon,
  BanknotesIcon,
  BeakerIcon,
  ChartBarIcon,
  CheckBadgeIcon,
  ClipboardDocumentListIcon,
  DocumentTextIcon,
  ExclamationTriangleIcon,
  FolderIcon,
  LightBulbIcon,
  PencilSquareIcon,
  SparklesIcon,
  TicketIcon,
  TrashIcon
} from '@heroicons/react/24/outline';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound, unstable_rethrow } from 'next/navigation';
import { z } from 'zod';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { getDiscoverySessionByProjectId } from '@blinkera/database/ai-discovery';
import { listAiMemoryItems } from '@blinkera/database/ai-platform';
import {
  projectHasVerifiedBuyerServiceFee,
  reconcileBuyerServiceFeeFromStripe
} from '@blinkera/database/platform-billing';
import { getProject } from '@blinkera/database/projects';
import { generateBusinessInsights } from '@blinkera/domain/discovery-intelligence';
import {
  buyerMustUseChangeRequestFlow,
  canDeleteProject,
  canEditProjectBrief,
  canSubmitProject,
  isProjectStatus,
  nextProjectStatuses,
  type ProjectStatus
} from '@blinkera/domain/projects';
import {
  classifyCustomerReviewItem,
  presentAnalysisItemContent,
  type AnalysisItemKind
} from '@blinkera/domain/project-analysis';
import {
  assessRequirementPublishReadiness,
  isProjectRequirementBuyerDecision,
  isProjectRequirementRequiredness,
  type ProjectRequirementBuyerDecision,
  type ProjectRequirementRequiredness
} from '@blinkera/domain/requirements';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { ExpandableText } from '@/components/project-workspace/ExpandableText';
import {
  ProjectBriefSnapshot,
  type ProjectBriefSnapshotLabels
} from '@/components/project-workspace/ProjectBriefSnapshot';
import {
  previewLine,
  shortProjectId,
  splitLabeledContent
} from '@/components/project-workspace/analysis-display';
import {
  ProjectWorkspaceTabs,
  type ProjectWorkspaceTabId
} from '@/components/project-workspace/ProjectWorkspaceTabs';
import { RequirementReviewCard } from '@/components/project-workspace/RequirementReviewCard';
import { RequirementRow } from '@/components/project-workspace/RequirementRow';
import { ReviewItem } from '@/components/project-workspace/ReviewItem';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { Link } from '@/i18n/navigation';
import {
  categoryLabel as localizeCategory,
  opportunityStatusLabel,
  projectStatusLabel,
  requirementStatusLabel
} from '@/lib/i18n/marketplace-labels';
import { generateBuyerAssistAction } from '@/lib/server/ai-platform-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { getProjectViaMarketplaceApi } from '@/lib/server/marketplace-api';
import { readActiveOrganization } from '@/lib/server/organization-session';
import { logServerError } from '@/lib/server/logger';
import {
  approveAnalysisAction,
  attachDraftAction,
  decideAnalysisItemAction,
  decideRequirementBuyerAction,
  deleteProjectAction,
  submitProjectAnalysisAction,
  transitionProjectAction,
  updateRequirementBuyerAction
} from '@/lib/server/workspace-actions';
import { ToastMessage } from '@/components/ToastMessage';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type ProjectOk = Extract<Awaited<ReturnType<typeof getProject>>, { status: 'ok' }>;
type ProjectView = ProjectOk & {
  statusLabel: ProjectStatus;
  source?: 'nest' | 'bff';
};

function kindLabelKey(kind: string):
  | 'kindConfirmed'
  | 'kindSuggested'
  | 'kindMissing'
  | 'kindQuestion'
  | 'kindRisk' {
  if (kind === 'confirmed') return 'kindConfirmed';
  if (kind === 'suggested') return 'kindSuggested';
  if (kind === 'missing') return 'kindMissing';
  if (kind === 'question') return 'kindQuestion';
  return 'kindRisk';
}

function isAnalysisItemKind(value: string): value is AnalysisItemKind {
  return value === 'confirmed'
    || value === 'suggested'
    || value === 'missing'
    || value === 'question'
    || value === 'risk';
}

function decisionLabelKey(decision: string): 'decisionPending' | 'decisionAccepted' | 'decisionRejected' {
  if (decision === 'accepted') return 'decisionAccepted';
  if (decision === 'rejected') return 'decisionRejected';
  return 'decisionPending';
}

function normalizeBuyerDecision(value: unknown): ProjectRequirementBuyerDecision {
  if (typeof value === 'string' && isProjectRequirementBuyerDecision(value)) {
    return value;
  }
  return 'pending';
}

function normalizeRequiredness(
  value: unknown,
  priority?: string | null
): ProjectRequirementRequiredness {
  if (typeof value === 'string' && isProjectRequirementRequiredness(value)) {
    return value;
  }
  if (priority === 'optional' || priority === 'low') return 'optional';
  if (priority === 'medium') return 'recommended';
  return 'required';
}

function requirednessLabelKey(
  value: ProjectRequirementRequiredness
): 'requirednessRequired' | 'requirednessRecommended' | 'requirednessOptional' | 'requirednessConditional' {
  if (value === 'recommended') return 'requirednessRecommended';
  if (value === 'optional') return 'requirednessOptional';
  if (value === 'conditional') return 'requirednessConditional';
  return 'requirednessRequired';
}

function buyerDecisionLabelKey(
  value: ProjectRequirementBuyerDecision
): 'buyerDecisionPending' | 'buyerDecisionConfirmed' | 'buyerDecisionRejected' | 'buyerDecisionPostponed' {
  if (value === 'confirmed') return 'buyerDecisionConfirmed';
  if (value === 'rejected') return 'buyerDecisionRejected';
  if (value === 'postponed') return 'buyerDecisionPostponed';
  return 'buyerDecisionPending';
}

function formatCreatedAt(value: Date | string | null | undefined, locale: string): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(date);
}

export default async function ProjectPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string; projectId: string }>;
  searchParams: Promise<{ error?: string; notice?: string; tab?: string }>;
}) {
  const { locale, projectId } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Projects');
  const tLabels = await getTranslations('MarketplaceLabels');
  const tDiscovery = await getTranslations('ConversationalDiscovery');
  const query = await searchParams;
  if (!z.uuid().safeParse(projectId).success) {
    notFound();
  }

  const access = await readActiveOrganization();
  if (access.status === 'anonymous') {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }
  if (access.status !== 'ready') {
    return <WorkspaceNotice title={t('detailTitle')} status={access.status} area="customer" />;
  }

  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }

  let result: ProjectOk | { status: 'unavailable' | 'forbidden' | 'not_found' };
  let resultSource: 'nest' | 'bff' = 'bff';
  try {
    const nest = await getProjectViaMarketplaceApi({ projectId });
    if (nest.status === 'ok') {
      result = {
        status: 'ok',
        project: nest.project,
        drafts: nest.drafts,
        unassignedDrafts: nest.unassignedDrafts,
        latestAnalysis: nest.latestAnalysis as ProjectOk['latestAnalysis'],
        requirements: nest.requirements as ProjectOk['requirements']
      };
      resultSource = 'nest';
    } else if (nest.status === 'forbidden' || nest.status === 'not_found') {
      result = { status: nest.status };
    } else {
      const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
      result = await getProject(database, {
        userId: access.userId,
        organizationId: access.organizationId,
        projectId
      });
    }
  } catch (error) {
    unstable_rethrow(error);
    logServerError('project.read_failed', 'projects', error);
    result = { status: 'unavailable' };
  }

  if (result.status === 'unavailable') {
    return (
      <DashboardShell
        area="customer"
        title={t('detailTitle')}
        lede={t('loadFailed')}
        userName={identity.userName}
        userEmail={identity.userEmail}
        organizationName={identity.organizationName}
        unreadNotificationCount={identity.unreadNotificationCount}
        hero={false}
      >
        <ToastMessage kind="error">{t('connectionHint')}</ToastMessage>
      </DashboardShell>
    );
  }
  if (result.status === 'forbidden') {
    return (
      <DashboardShell
        area="customer"
        title={t('detailTitle')}
        lede={t('forbidden')}
        userName={identity.userName}
        userEmail={identity.userEmail}
        organizationName={identity.organizationName}
        unreadNotificationCount={identity.unreadNotificationCount}
        hero={false}
      >
        <Link className="button primary" href="/account">{t('openAccount')}</Link>
      </DashboardShell>
    );
  }
  if (result.status !== 'ok') {
    notFound();
  }
  const statusLabel = result.project.status;
  if (!isProjectStatus(statusLabel)) {
    notFound();
  }

  const view: ProjectView = { ...result, statusLabel, source: resultSource };
  const feeGateDb = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  // Webhooks may not reach local/dev servers; reconcile a pending fee directly with Stripe.
  await reconcileBuyerServiceFeeFromStripe(feeGateDb, view.project.id);
  const [feeGate, linkedDiscoveryResult] = await Promise.all([
    projectHasVerifiedBuyerServiceFee(feeGateDb, view.project.id),
    getDiscoverySessionByProjectId(feeGateDb, {
      projectId: view.project.id,
      userId: access.userId
    })
  ]);
  const serviceFeePaid = feeGate.paid;
  const linkedDiscovery = linkedDiscoveryResult.status === 'ok' ? linkedDiscoveryResult : null;
  const discoveryInsights = linkedDiscovery
    ? generateBusinessInsights(linkedDiscovery.brief, linkedDiscovery.metrics, locale)
    : [];
  const discoveryCriteria = linkedDiscovery
    ? linkedDiscovery.brief.dynamicAttributes.filter((attr) => !attr.notApplicable)
    : [];
  const isAr = locale === 'ar';
  const transitions = nextProjectStatuses(view.statusLabel).filter(
    (status) => status !== 'submitted' && status !== 'active' && status !== 'draft'
      && (status !== 'approved' || (serviceFeePaid && Boolean(view.latestAnalysis)))
      && (status !== 'completed' || serviceFeePaid)
  );
  const analysis = view.latestAnalysis;
  const confirmedItems = analysis?.items.filter((item) => item.kind === 'confirmed') ?? [];
  const analysisReviewItems = (analysis?.items ?? []).filter((item) => {
    if (!isAnalysisItemKind(item.kind) || item.kind === 'confirmed') {
      return false;
    }
    return classifyCustomerReviewItem(item) !== 'hidden_ops';
  });
  const recommendationItems = analysisReviewItems.filter(
    (item) => classifyCustomerReviewItem(item) === 'recommendation'
  );
  const noticeItems = analysisReviewItems.filter(
    (item) => classifyCustomerReviewItem(item) === 'notice'
  );
  const requirements = view.requirements ?? [];
  const pendingRequirementCount = requirements.filter((requirement) => {
    const decision = normalizeBuyerDecision(requirement.buyerDecision);
    return decision === 'pending';
  }).length;
  const pendingRecommendationCount = recommendationItems.filter(
    (item) => item.decision === 'pending'
  ).length;
  const pendingCount = pendingRequirementCount + pendingRecommendationCount;
  const canSubmit = canSubmitProject(view.statusLabel);
  const canEdit = canEditProjectBrief(view.statusLabel);
  const canDelete = canDeleteProject(view.statusLabel);
  const changeRequestOnly = buyerMustUseChangeRequestFlow(view.statusLabel);
  const suggestedCategory = analysis?.analysis.suggestedCategorySlug
    ? localizeCategory(tLabels, analysis.analysis.suggestedCategorySlug)
    : null;
  const confirmedRequirements = requirements.filter(
    (requirement) => normalizeBuyerDecision(requirement.buyerDecision) === 'confirmed'
  );
  const openRequirements = requirements.filter((requirement) => {
    const decision = normalizeBuyerDecision(requirement.buyerDecision);
    return decision === 'pending' || decision === 'postponed';
  });
  const rejectedRequirements = requirements.filter(
    (requirement) => normalizeBuyerDecision(requirement.buyerDecision) === 'rejected'
  );
  const createdLabel = formatCreatedAt(
    'createdAt' in view.project ? (view.project.createdAt as Date | string | null) : null,
    locale
  );
  const projectRef = shortProjectId(view.project.id);
  const reviewActionsEnabled = view.statusLabel === 'awaiting_review' || view.statusLabel === 'needs_clarification';

  type BuyerAssistSnapshot = {
    headline?: string;
    nextSteps?: string[];
    risksToWatch?: string[];
    honesty?: string;
    adapter?: string;
  };
  let buyerAssist: BuyerAssistSnapshot | null = null;
  try {
    const memory = await listAiMemoryItems(
      getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
      { scopeKind: 'project', scopeId: projectId }
    );
    const latest = memory.items.find((item) => item.key === 'buyer_assist_latest');
    if (latest) {
      buyerAssist = JSON.parse(latest.valueJson) as BuyerAssistSnapshot;
    }
  } catch {
    buyerAssist = null;
  }

  const requestedTab = query.tab;
  const initialTab: ProjectWorkspaceTabId =
    requestedTab === 'overview'
    || requestedTab === 'requirements'
    || requestedTab === 'analysis'
    || requestedTab === 'review'
    || requestedTab === 'documents'
      ? requestedTab
      : view.statusLabel === 'awaiting_review' && pendingCount > 0
        ? 'review'
        : requirements.length > 0
          ? 'requirements'
          : 'overview';

  const briefSnapshotLabels: ProjectBriefSnapshotLabels | null = linkedDiscovery
    ? {
        title: t('briefSnapshotTitle'),
        readOnlyNote: t('briefSnapshotNote'),
        filledCount: t('briefSnapshotFilled'),
        emptyField: tDiscovery('emptyField'),
        sections: {
          overview: tDiscovery('sections.overview'),
          productOrService: tDiscovery('sections.productOrService'),
          budgetAndResources: tDiscovery('sections.budgetAndResources'),
          executionRequirements: tDiscovery('sections.executionRequirements'),
          timeline: tDiscovery('sections.timeline'),
          additionalInfo: tDiscovery('sections.additionalInfo')
        },
        fields: {
          objective: tDiscovery('fields.objective'),
          businessType: tDiscovery('fields.businessType'),
          industry: tDiscovery('fields.industry'),
          targetMarket: tDiscovery('fields.targetMarket'),
          location: tDiscovery('fields.location'),
          description: tDiscovery('fields.description'),
          categories: tDiscovery('fields.categories'),
          technicalSpecs: tDiscovery('fields.technicalSpecs'),
          qualityExpectations: tDiscovery('fields.qualityExpectations'),
          customization: tDiscovery('fields.customization'),
          estimatedBudget: tDiscovery('fields.estimatedBudget'),
          availableResources: tDiscovery('fields.availableResources'),
          budgetAllocation: tDiscovery('fields.budgetAllocation'),
          financialConstraints: tDiscovery('fields.financialConstraints'),
          requiredServices: tDiscovery('fields.requiredServices'),
          requiredSuppliers: tDiscovery('fields.requiredSuppliers'),
          productionRequirements: tDiscovery('fields.productionRequirements'),
          operationalRequirements: tDiscovery('fields.operationalRequirements'),
          dependencies: tDiscovery('fields.dependencies'),
          expectedLaunchDate: tDiscovery('fields.expectedLaunchDate'),
          deliveryDates: tDiscovery('fields.deliveryDates'),
          milestones: tDiscovery('fields.milestones'),
          preferences: tDiscovery('fields.preferences'),
          constraints: tDiscovery('fields.constraints'),
          risks: tDiscovery('fields.risks'),
          unresolvedDecisions: tDiscovery('fields.unresolvedDecisions')
        }
      }
    : null;

  const overviewPanel = (
    <div className="pw-stack">
      <section className="pw-block">
        <div className="pw-block-head">
          <h2>{t('objective')}</h2>
        </div>
        <ExpandableText
          text={view.project.objective}
          limit={320}
          expandLabel={t('showMore')}
          collapseLabel={t('showLess')}
          className="pw-body"
        />
      </section>

      {(view.project.budget.trim() || view.project.deadline.trim()) ? (
        <section className="pw-facts" aria-label={t('briefOverview')}>
          {view.project.budget.trim() ? (
            <div className="pw-fact">
              <span className="pw-fact-label">{t('budgetFull')}</span>
              <ExpandableText
                text={view.project.budget}
                limit={160}
                expandLabel={t('showMore')}
                collapseLabel={t('showLess')}
                className="pw-fact-value"
              />
            </div>
          ) : null}
          {view.project.deadline.trim() ? (
            <div className="pw-fact">
              <span className="pw-fact-label">{t('deadlineFull')}</span>
              <ExpandableText
                text={view.project.deadline}
                limit={160}
                expandLabel={t('showMore')}
                collapseLabel={t('showLess')}
                className="pw-fact-value"
              />
            </div>
          ) : null}
        </section>
      ) : null}

      {linkedDiscovery?.brief.consultantState?.consultantAdvice ? (
        <section className="rounded-2xl border border-[#cfe7d8] bg-[#f7fbf9] px-5 py-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#154d2e]">
            <SparklesIcon className="h-4 w-4" aria-hidden />
            <span>{isAr ? 'ملخص نصيحة المستشار' : 'Consultant note'}</span>
          </div>
          <p className="m-0 mt-1.5 text-sm leading-relaxed text-slate-700" dir="auto">
            {linkedDiscovery.brief.consultantState.consultantAdvice}
          </p>
        </section>
      ) : null}

      {discoveryCriteria.length > 0 ? (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="m-0 text-sm font-semibold text-slate-900">
              {isAr ? 'المعايير الخاصة بمشروعك' : 'Project-specific criteria'}
            </h2>
            <span className="text-xs text-slate-400">
              {discoveryCriteria.length} {isAr ? 'معيار' : 'items'}
            </span>
          </div>
          <div className="divide-y divide-slate-100 border-y border-slate-100">
            {discoveryCriteria.map((attr) => (
              <div key={attr.key} className="py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-slate-800" dir="auto">{attr.label}</span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                    {attr.status}
                  </span>
                </div>
                <p className="m-0 mt-1 text-sm text-slate-600" dir="auto">
                  {attr.value.trim() || (
                    <span className="italic text-slate-400">{isAr ? 'غير محدد بعد' : 'Not provided yet'}</span>
                  )}
                </p>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {discoveryInsights.length > 0 ? (
        <section className="space-y-3">
          <h2 className="m-0 text-sm font-semibold text-slate-900">
            {isAr ? 'ملاحظات ذكاء الأعمال' : 'Business intelligence & insights'} ({discoveryInsights.length})
          </h2>
          <div className="space-y-2.5">
            {discoveryInsights.map((ins) => (
              <div key={ins.id} className="rounded-2xl border border-slate-200/80 bg-white p-4">
                <div className="flex items-center gap-2">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      ins.severity === 'critical'
                        ? 'bg-rose-500'
                        : ins.severity === 'high'
                          ? 'bg-amber-500'
                          : 'bg-sky-500'
                    }`}
                  />
                  <span className="text-xs font-semibold text-slate-900" dir="auto">{ins.title}</span>
                </div>
                <p className="m-0 mt-1 text-xs leading-relaxed text-slate-600" dir="auto">
                  {ins.explanation}
                </p>
                {ins.recommendedAction ? (
                  <p className="m-0 mt-2 text-xs text-[#154d2e]" dir="auto">
                    {ins.recommendedAction}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {linkedDiscovery && briefSnapshotLabels ? (
        <ProjectBriefSnapshot brief={linkedDiscovery.brief} labels={briefSnapshotLabels} />
      ) : null}

      <section className="pw-block is-soft">
        <div className="pw-block-head">
          <h2>{t('buyerAssistTitle')}</h2>
          <form action={generateBuyerAssistAction}>
            <input type="hidden" name="projectId" value={view.project.id} />
            <button className="ghost" type="submit">{t('buyerAssistRefresh')}</button>
          </form>
        </div>
        <p className="pw-muted">{t('buyerAssistNotice')}</p>
        {buyerAssist ? (
          <div className="pw-assist">
            <p className="pw-muted">
              {t('buyerAssistAdapter', { adapter: buyerAssist.adapter ?? 'deterministic_dev' })}
            </p>
            {buyerAssist.headline ? <h3 className="pw-assist-title">{buyerAssist.headline}</h3> : null}
            {buyerAssist.honesty ? <p className="pw-muted">{buyerAssist.honesty}</p> : null}
            {(buyerAssist.nextSteps ?? []).length > 0 ? (
              <ul className="pw-bullet-list">
                {(buyerAssist.nextSteps ?? []).map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ul>
            ) : null}
            {(buyerAssist.risksToWatch ?? []).length > 0 ? (
              <ul className="pw-bullet-list is-warn">
                {(buyerAssist.risksToWatch ?? []).map((risk) => (
                  <li key={risk}>{risk}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </section>
    </div>
  );

  const requirementsPanel = (
    <div className="pw-stack">
      <div className="pw-block-head">
        <div>
          <h2>{t('projectPackHeading')}</h2>
          <p className="pw-muted">{t('projectPackCopy')}</p>
        </div>
        <Link
          className="inline-flex shrink-0 items-center rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 no-underline transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
          href={`/recommendations?projectId=${view.project.id}`}
        >
          {t('openRecommendations')}
        </Link>
      </div>
      {requirements.length === 0 ? (
        <p className="notice">{t('projectPackEmpty')}</p>
      ) : (
        <ul className="pw-req-list">
          {requirements.map((requirement) => {
            const category = requirement.categorySlug
              ? localizeCategory(tLabels, requirement.categorySlug)
              : requirement.title;
            const statusText = requirementStatusLabel(tLabels, requirement.status);
            const reason = requirement.reason?.trim() || requirement.description?.trim() || '';
            return (
              <RequirementRow
                key={requirement.id}
                title={category}
                meta={[statusText, requirement.title !== category ? requirement.title : null]
                  .filter(Boolean)
                  .join(' · ')}
                statusPill={requirement.opportunityStatus ? (
                  <span className={`ops-status-pill is-${requirement.opportunityStatus === 'published' ? 'ok' : 'warn'}`}>
                    {opportunityStatusLabel(tLabels, requirement.opportunityStatus)}
                  </span>
                ) : undefined}
                preview={previewLine(reason)}
                expandLabel={t('showMore')}
                collapseLabel={t('showLess')}
                details={(
                  <>
                    {reason ? <p className="pw-body">{reason}</p> : null}
                    {requirement.clarificationQuestion && !requirement.clarificationAnswer ? (
                      <p className="notice">
                        {t('clarificationPending')}
                        {' '}
                        <Link href={`/clarifications?projectId=${view.project.id}`}>{t('answerClarification')}</Link>
                      </p>
                    ) : null}
                  </>
                )}
              />
            );
          })}
        </ul>
      )}
    </div>
  );

  const analysisPanel = analysis ? (
    <div className="pw-stack">
      <section className="pw-block">
        <div className="pw-block-head">
          <h2>{t('analysisHeading')}</h2>
        </div>
        <p className="pw-body">{analysis.analysis.summary}</p>
        <dl className="pw-meta-grid">
          <div>
            <dt>{t('adapter')}</dt>
            <dd>{analysis.analysis.adapter}</dd>
          </div>
          <div>
            <dt>{t('analysisCompleteLabel')}</dt>
            <dd>{t('analysisCompleteYes')}</dd>
          </div>
          <div>
            <dt>{t('informationCompleteness')}</dt>
            <dd>{analysis.analysis.completenessScore}%</dd>
          </div>
          <div>
            <dt>{t('confirmationProgress')}</dt>
            <dd>
              {requirements.length === 0
                ? '—'
                : `${requirements.filter((row) => normalizeBuyerDecision(row.buyerDecision) === 'confirmed').length}/${requirements.length}`}
            </dd>
          </div>
          {suggestedCategory ? (
            <div>
              <dt>{t('suggestedCategory')}</dt>
              <dd>{suggestedCategory}</dd>
            </div>
          ) : null}
        </dl>
        <p className="pw-muted">{t('completenessDisclaimer')}</p>
      </section>

      {confirmedItems.length > 0 ? (
        <section className="pw-block">
          <div className="pw-block-head">
            <h2>{t('analysisConfirmedHeading')}</h2>
            <span className="pw-count">{confirmedItems.length}</span>
          </div>
          <dl className="pw-field-list">
            {confirmedItems.map((item) => {
              const split = splitLabeledContent(item.content);
              const value = split?.value ?? presentAnalysisItemContent(item.content);
              return (
                <div key={item.id} className="pw-field-row">
                  <dt>
                    <span>{split?.label ?? t(kindLabelKey(item.kind))}</span>
                    <span className={`analysis-decision is-${item.decision}`}>
                      {t(decisionLabelKey(item.decision))}
                    </span>
                  </dt>
                  <dd>
                    <ExpandableText
                      text={value}
                      limit={160}
                      expandLabel={t('showMore')}
                      collapseLabel={t('showLess')}
                      className="pw-field-value"
                    />
                  </dd>
                </div>
              );
            })}
          </dl>
        </section>
      ) : null}
    </div>
  ) : (
    <p className="notice">{t('noAnalysis')}</p>
  );

  const renderRequirementCard = (
    requirement: (typeof requirements)[number],
    options?: { forceActions?: boolean }
  ) => {
    const buyerDecision = normalizeBuyerDecision(requirement.buyerDecision);
    const requiredness = normalizeRequiredness(requirement.requiredness, requirement.priority);
    const missingInformation =
      typeof requirement.missingInformation === 'string' ? requirement.missingInformation.trim() : '';
    const readiness = assessRequirementPublishReadiness({
      id: requirement.id,
      title: requirement.title,
      status: requirement.status,
      categorySlug: requirement.categorySlug,
      description: requirement.description || '',
      clarificationAnswer: requirement.clarificationAnswer,
      dependsOn: []
    });
    const explanation = requirement.description?.trim() || requirement.reason?.trim() || '';
    const actionsOn = Boolean(options?.forceActions ?? (reviewActionsEnabled && buyerDecision === 'pending'));

    return (
      <RequirementReviewCard
        key={requirement.id}
        title={requirement.title}
        requirednessLabel={t(requirednessLabelKey(requiredness))}
        decisionLabel={t(buyerDecisionLabelKey(buyerDecision))}
        decision={buyerDecision}
        explanation={previewLine(explanation, 180)}
        whyNeeded={requirement.reason?.trim() || explanation}
        missingInformation={missingInformation || undefined}
        readinessLabel={readiness.ready ? t('requirementReady') : t('requirementNotReady')}
        readinessReady={readiness.ready}
        detailsLabel={t('requirementDetails')}
        expandLabel={t('showMore')}
        collapseLabel={t('showLess')}
        editLabel={t('editNeed')}
        explainLabel={t('requestAiExplanation')}
        actionsEnabled={actionsOn}
        confirmAction={(
          <form action={decideRequirementBuyerAction}>
            <input type="hidden" name="projectId" value={view.project.id} />
            <input type="hidden" name="requirementId" value={requirement.id} />
            <input type="hidden" name="decision" value="confirmed" />
            <button className="primary" type="submit">{t('confirmNeed')}</button>
          </form>
        )}
        rejectAction={(
          <form action={decideRequirementBuyerAction}>
            <input type="hidden" name="projectId" value={view.project.id} />
            <input type="hidden" name="requirementId" value={requirement.id} />
            <input type="hidden" name="decision" value="rejected" />
            <button className="ghost" type="submit">{t('notNeeded')}</button>
          </form>
        )}
        laterAction={(
          <form action={decideRequirementBuyerAction}>
            <input type="hidden" name="projectId" value={view.project.id} />
            <input type="hidden" name="requirementId" value={requirement.id} />
            <input type="hidden" name="decision" value="postponed" />
            <button className="ghost" type="submit">{t('laterNeed')}</button>
          </form>
        )}
        editForm={(
          <form action={updateRequirementBuyerAction} className="pw-req-edit-form">
            <input type="hidden" name="projectId" value={view.project.id} />
            <input type="hidden" name="requirementId" value={requirement.id} />
            <label className="field">
              <span>{t('editNeedTitle')}</span>
              <input name="title" defaultValue={requirement.title} required maxLength={160} />
            </label>
            <label className="field">
              <span>{t('editNeedDescription')}</span>
              <textarea name="description" defaultValue={requirement.description || ''} rows={3} maxLength={2000} />
            </label>
            <button className="primary" type="submit">{t('saveNeedEdit')}</button>
          </form>
        )}
      />
    );
  };

  const reviewPanel = (
    <div className="pw-stack">
      <div className="pw-block-head">
        <div>
          <h2>{t('analysisReviewHeading')}</h2>
          <p className="pw-muted">{t('analysisReviewCopy')}</p>
        </div>
        {pendingCount > 0 ? (
          <span className="pw-count is-warn">{t('pendingCount', { count: pendingCount })}</span>
        ) : null}
      </div>

      <section className="pw-block">
        <div className="pw-block-head">
          <h3>{t('reviewConfirmedNeeds')}</h3>
          <span className="pw-count">{confirmedRequirements.length}</span>
        </div>
        {confirmedRequirements.length === 0 ? (
          <p className="pw-muted">{t('reviewConfirmedEmpty')}</p>
        ) : (
          <ul className="pw-req-review-list">
            {confirmedRequirements.map((requirement) => renderRequirementCard(requirement, { forceActions: false }))}
          </ul>
        )}
      </section>

      <section className="pw-block">
        <div className="pw-block-head">
          <h3>{t('reviewOpenNeeds')}</h3>
          <span className="pw-count is-warn">{openRequirements.length}</span>
        </div>
        {openRequirements.length === 0 && rejectedRequirements.length === 0 ? (
          <p className="notice">{t('reviewEmpty')}</p>
        ) : (
          <ul className="pw-req-review-list">
            {openRequirements.map((requirement) => renderRequirementCard(requirement, {
              forceActions: reviewActionsEnabled
            }))}
            {rejectedRequirements.map((requirement) => renderRequirementCard(requirement, { forceActions: false }))}
          </ul>
        )}
      </section>

      {recommendationItems.length > 0 ? (
        <section className="pw-block is-soft">
          <div className="pw-block-head">
            <h3>{t('reviewRecommendations')}</h3>
            <span className="pw-count">{recommendationItems.length}</span>
          </div>
          <p className="pw-muted">{t('reviewRecommendationsCopy')}</p>
          <ul className="pw-review-list">
            {recommendationItems.map((item) => (
              <ReviewItem
                key={item.id}
                kindLabel={t(kindLabelKey(item.kind))}
                decisionLabel={t(decisionLabelKey(item.decision))}
                decision={item.decision}
                content={presentAnalysisItemContent(item.content)}
                expandLabel={t('showMore')}
                collapseLabel={t('showLess')}
                actions={reviewActionsEnabled && item.decision === 'pending' ? (
                  <>
                    <form action={decideAnalysisItemAction}>
                      <input type="hidden" name="projectId" value={view.project.id} />
                      <input type="hidden" name="itemId" value={item.id} />
                      <input type="hidden" name="decision" value="accepted" />
                      <button className="primary" type="submit">{t('accept')}</button>
                    </form>
                    <form action={decideAnalysisItemAction}>
                      <input type="hidden" name="projectId" value={view.project.id} />
                      <input type="hidden" name="itemId" value={item.id} />
                      <input type="hidden" name="decision" value="rejected" />
                      <button className="ghost" type="submit">{t('reject')}</button>
                    </form>
                  </>
                ) : undefined}
              />
            ))}
          </ul>
        </section>
      ) : null}

      {noticeItems.length > 0 ? (
        <section className="pw-block">
          <div className="pw-block-head">
            <h3>{t('reviewNotices')}</h3>
          </div>
          <p className="pw-muted">{t('reviewNoticesCopy')}</p>
          <ul className="pw-notice-list">
            {noticeItems.map((item) => (
              <li key={item.id} className="pw-notice-item">
                <span className="pw-chip">{t(kindLabelKey(item.kind))}</span>
                <ExpandableText
                  text={presentAnalysisItemContent(item.content)}
                  limit={160}
                  expandLabel={t('showMore')}
                  collapseLabel={t('showLess')}
                  className="pw-body"
                />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {view.statusLabel === 'awaiting_review' ? (
        <section className={`dash-action-banner ${serviceFeePaid ? '' : 'is-warn'}`}>
          <div>
            <p className="dash-action-kicker">{t('nextStepLabel')}</p>
            <h2 className="dash-action-title">
              {serviceFeePaid ? t('approveAnalysis') : t('payServiceFeeCta')}
            </h2>
            <p className="dash-action-copy">
              {serviceFeePaid ? t('approveHint') : t('payServiceFeeHint')}
            </p>
          </div>
          <div className="dash-action-buttons">
            {canEdit ? (
              <Link className="button ghost" href={`/projects/${view.project.id}/edit`}>
                {t('editBrief')}
              </Link>
            ) : null}
            {serviceFeePaid ? (
              <form action={approveAnalysisAction}>
                <input type="hidden" name="projectId" value={view.project.id} />
                <button className="primary" type="submit">{t('approveAnalysis')}</button>
              </form>
            ) : (
              <Link className="primary" href={`/projects/${view.project.id}/pay`}>
                {t('payServiceFeeCta')}
              </Link>
            )}
          </div>
        </section>
      ) : null}
    </div>
  );

  const documentsPanel = (
    <div className="pw-stack">
      <section className="pw-block">
        <div className="pw-block-head">
          <h2>{t('attachedDrafts')}</h2>
        </div>
        {view.drafts.length === 0 ? (
          <p className="notice">{t('noDrafts')}</p>
        ) : (
          <ul className="pw-doc-list">
            {view.drafts.map((draft) => (
              <li key={draft.id} className="pw-doc-row">
                <div>
                  <strong className="pw-doc-status">{draft.status}</strong>
                  <p className="pw-muted">{previewLine(draft.customerObjective, 140)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}

        {view.unassignedDrafts.length > 0 && view.statusLabel === 'draft' ? (
          <form action={attachDraftAction} className="dash-invite-form pw-attach-form">
            <input type="hidden" name="projectId" value={view.project.id} />
            <label className="field">
              <span>{t('attachDraftLabel')}</span>
              <select name="draftId" required defaultValue="">
                <option value="" disabled>{t('chooseDraft')}</option>
                {view.unassignedDrafts.map((draft) => (
                  <option key={draft.id} value={draft.id}>{draft.customerObjective}</option>
                ))}
              </select>
            </label>
            <button className="primary" type="submit">{t('attachDraft')}</button>
          </form>
        ) : null}
      </section>

      {transitions.length > 0 ? (
        <details className="dash-advanced">
          <summary>{t('advancedStatus')}</summary>
          <div className="dash-advanced-body">
            <div className="dash-action-buttons">
              {transitions.map((status) => (
                <form key={status} action={transitionProjectAction}>
                  <input type="hidden" name="projectId" value={view.project.id} />
                  <input type="hidden" name="status" value={status} />
                  <button className="ghost" type="submit">
                    {t('markStatus', { status: projectStatusLabel(tLabels, status) })}
                  </button>
                </form>
              ))}
            </div>
          </div>
        </details>
      ) : null}
    </div>
  );

  return (
    <DashboardShell
      area="customer"
      title={view.project.name}
      lede={t(view.statusLabel === 'completed' ? 'detailLedeCompleted' : view.statusLabel === 'active' ? 'detailLedePublished' : 'detailLedeSimple')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
      hero={false}
      pageHead={false}
    >
      <div className="pw">
        <FormMessage error={query.error} notice={query.notice} />

        {changeRequestOnly ? (
          <p className="notice" role="status">
            {t('changeRequestPolicy')}{' '}
            <Link href={`/clarifications?projectId=${view.project.id}`}>{t('openClarifications')}</Link>
            {' · '}
            <Link href="/support/new">{t('openSupport')}</Link>
          </p>
        ) : null}

        <Link className="inline-flex w-fit items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 no-underline transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900" href="/projects">
          <ArrowLeftIcon className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden />
          <span>{t('backToProjects')}</span>
        </Link>

        <p>
          <Link href="/provider-deals" className="text-sm font-medium text-[#0f5c4c]">
            {locale === 'ar' ? 'العروض والصفقات ومتطلبات الفرص' : 'Proposals, deals, and opportunity requirements'}
          </Link>
        </p>

        <header className="pw-header">
          <div className="pw-header-main">
            <div className="pw-header-kicker">
              <span className={`pw-status is-${view.statusLabel === 'draft' ? 'warn' : 'ok'}`}>
                {projectStatusLabel(tLabels, view.statusLabel)}
              </span>
              <span className="pw-ref">#{projectRef}</span>
              {identity.organizationName ? (
                <span className="pw-org">{identity.organizationName}</span>
              ) : null}
              {createdLabel ? <span className="pw-created">{createdLabel}</span> : null}
              {suggestedCategory ? <span className="pw-category">{suggestedCategory}</span> : null}
            </div>
            <h1 className="pw-title">{view.project.name}</h1>
            <p className="pw-lede">{t(view.statusLabel === 'completed' ? 'detailLedeCompleted' : view.statusLabel === 'active' ? 'detailLedePublished' : 'detailLedeSimple')}</p>
          </div>
          <div className="pw-header-actions">
            {linkedDiscovery ? (
              <Link className="pw-toolbar-btn" href={`/discover/${linkedDiscovery.session.id}`}>
                <SparklesIcon className="pw-toolbar-icon" aria-hidden />
                <span>{isAr ? 'فتح الشات' : 'AI Chat'}</span>
              </Link>
            ) : null}
            {linkedDiscovery?.hasBlueprint ? (
              <Link className="pw-toolbar-btn" href={`/discover/${linkedDiscovery.session.id}/blueprint`}>
                <DocumentTextIcon className="pw-toolbar-icon" aria-hidden />
                <span>{isAr ? 'الـ Blueprint' : 'Blueprint'}</span>
              </Link>
            ) : null}
            {canEdit ? (
              <Link className="pw-toolbar-btn" href={`/projects/${view.project.id}/edit`}>
                <PencilSquareIcon className="pw-toolbar-icon" aria-hidden />
                <span>{t('editBrief')}</span>
              </Link>
            ) : null}
            {canSubmit ? (
              <form action={submitProjectAnalysisAction}>
                <input type="hidden" name="projectId" value={view.project.id} />
                <button className="pw-toolbar-btn is-primary" type="submit">
                  <SparklesIcon className="pw-toolbar-icon" aria-hidden />
                  <span>{t('submitAnalysis')}</span>
                </button>
              </form>
            ) : null}
            {view.statusLabel === 'awaiting_review' && serviceFeePaid ? (
              <form action={approveAnalysisAction}>
                <input type="hidden" name="projectId" value={view.project.id} />
                <button className="pw-toolbar-btn is-primary" type="submit">
                  <CheckBadgeIcon className="pw-toolbar-icon" aria-hidden />
                  <span>{t('approveAnalysis')}</span>
                </button>
              </form>
            ) : null}
            {view.statusLabel === 'awaiting_review' && !serviceFeePaid ? (
              <Link className="pw-toolbar-btn is-primary" href={`/projects/${view.project.id}/pay`}>
                <BanknotesIcon className="pw-toolbar-icon" aria-hidden />
                <span>{t('payServiceFeeCta')}</span>
              </Link>
            ) : null}
          </div>
        </header>

        <section className="pw-metrics" aria-label={t('status')}>
          <article className="pw-metric">
            <div className="pw-metric-top">
              <CheckBadgeIcon className="pw-metric-icon" aria-hidden />
              <span className="pw-metric-label">{t('status')}</span>
            </div>
            <strong>{projectStatusLabel(tLabels, view.statusLabel)}</strong>
            <span className="pw-metric-hint">{t(nextHintKey(view.statusLabel))}</span>
          </article>
          <article className="pw-metric">
            <div className="pw-metric-top">
              <ClipboardDocumentListIcon className="pw-metric-icon" aria-hidden />
              <span className="pw-metric-label">{t('metricRequirements')}</span>
            </div>
            <strong>{requirements.length}</strong>
            <span className="pw-metric-hint">{t('metricRequirementsHint')}</span>
          </article>
          <article className="pw-metric">
            <div className="pw-metric-top">
              <ExclamationTriangleIcon className="pw-metric-icon" aria-hidden />
              <span className="pw-metric-label">{t('metricReview')}</span>
            </div>
            <strong>{pendingCount}</strong>
            <span className="pw-metric-hint">{t(pendingCount === 0 ? 'metricReviewNoneHint' : 'metricReviewHint')}</span>
          </article>
          <article className="pw-metric">
            <div className="pw-metric-top">
              <ChartBarIcon className="pw-metric-icon" aria-hidden />
              <span className="pw-metric-label">{t('informationCompleteness')}</span>
            </div>
            <strong>{analysis ? `${analysis.analysis.completenessScore}%` : '—'}</strong>
            <span className="pw-metric-hint">{t('completenessDisclaimerShort')}</span>
          </article>
        </section>

        <div className="pw-layout">
          <div className="pw-main">
            <ProjectWorkspaceTabs
              ariaLabel={t('workspaceTabs')}
              initialTab={initialTab}
              tabs={[
                {
                  id: 'overview',
                  label: t('tabOverview'),
                  icon: <LightBulbIcon className="pw-tab-svg" aria-hidden />,
                  panel: overviewPanel
                },
                {
                  id: 'requirements',
                  label: t('tabRequirements'),
                  icon: <ClipboardDocumentListIcon className="pw-tab-svg" aria-hidden />,
                  badge: requirements.length || undefined,
                  panel: requirementsPanel
                },
                {
                  id: 'analysis',
                  label: t('tabAnalysis'),
                  icon: <BeakerIcon className="pw-tab-svg" aria-hidden />,
                  badge: confirmedItems.length || undefined,
                  panel: analysisPanel
                },
                {
                  id: 'review',
                  label: t('tabReview'),
                  icon: <CheckBadgeIcon className="pw-tab-svg" aria-hidden />,
                  badge: pendingCount || undefined,
                  panel: reviewPanel
                },
                {
                  id: 'documents',
                  label: t('tabDocuments'),
                  icon: <FolderIcon className="pw-tab-svg" aria-hidden />,
                  badge: view.drafts.length || undefined,
                  panel: documentsPanel
                }
              ]}
            />
          </div>

          <aside className="pw-aside" aria-label={t('asideTitle')}>
            <section className="pw-aside-card">
              <h2>{t('asideStatus')}</h2>
              <span className={`pw-status is-${view.statusLabel === 'draft' ? 'warn' : 'ok'}`}>
                {projectStatusLabel(tLabels, view.statusLabel)}
              </span>
              <p className="pw-muted">{t(nextHintKey(view.statusLabel))}</p>
            </section>

            {pendingCount > 0 ? (
              <section className="pw-aside-card is-warn">
                <h2>{t('asidePendingReview')}</h2>
                <p className="pw-aside-stat">{pendingCount}</p>
                <p className="pw-muted">{t('asidePendingReviewCopy')}</p>
              </section>
            ) : null}

            <section className="pw-aside-card">
              <h2>{t('asideActions')}</h2>
              <div className="pw-action-list">
                {canSubmit ? (
                  <form action={submitProjectAnalysisAction}>
                    <input type="hidden" name="projectId" value={view.project.id} />
                    <button className="pw-action-item is-primary" type="submit">
                      <SparklesIcon className="pw-action-icon" aria-hidden />
                      <span>{t('submitAnalysis')}</span>
                    </button>
                  </form>
                ) : null}
                {view.statusLabel === 'awaiting_review' && serviceFeePaid ? (
                  <form action={approveAnalysisAction}>
                    <input type="hidden" name="projectId" value={view.project.id} />
                    <button className="pw-action-item is-primary" type="submit">
                      <CheckBadgeIcon className="pw-action-icon" aria-hidden />
                      <span>{t('approveAnalysis')}</span>
                    </button>
                  </form>
                ) : null}
                {view.statusLabel === 'awaiting_review' && !serviceFeePaid ? (
                  <Link className="pw-action-item is-primary" href={`/projects/${view.project.id}/pay`}>
                    <BanknotesIcon className="pw-action-icon" aria-hidden />
                    <span>{t('payServiceFeeCta')}</span>
                  </Link>
                ) : null}
                {canEdit ? (
                  <Link className="pw-action-item" href={`/projects/${view.project.id}/edit`}>
                    <PencilSquareIcon className="pw-action-icon" aria-hidden />
                    <span>{t('editBrief')}</span>
                  </Link>
                ) : null}
                <Link className="pw-action-item" href={`/recommendations?projectId=${view.project.id}`}>
                  <LightBulbIcon className="pw-action-icon" aria-hidden />
                  <span>{t('viewRecommendations')}</span>
                </Link>
                <Link className="pw-action-item" href={`/support/new?projectId=${view.project.id}`}>
                  <TicketIcon className="pw-action-icon" aria-hidden />
                  <span>{t('supportTicket')}</span>
                </Link>
                {canDelete ? (
                  <form action={deleteProjectAction}>
                    <input type="hidden" name="projectId" value={view.project.id} />
                    <button className="pw-action-item is-danger" type="submit">
                      <TrashIcon className="pw-action-icon" aria-hidden />
                      <span>{t('deleteProject')}</span>
                    </button>
                  </form>
                ) : null}
                <Link className="pw-action-item" href="/projects">
                  <ArrowLeftIcon className="pw-action-icon" aria-hidden />
                  <span>{t('backToProjects')}</span>
                </Link>
              </div>
            </section>

            <section className="pw-aside-card is-soft">
              <h2>{t('asideSnapshot')}</h2>
              <dl className="pw-aside-dl">
                <div>
                  <dt>
                    <ClipboardDocumentListIcon className="pw-aside-dl-icon" aria-hidden />
                    {t('metricRequirements')}
                  </dt>
                  <dd>{requirements.length}</dd>
                </div>
                <div>
                  <dt>
                    <ChartBarIcon className="pw-aside-dl-icon" aria-hidden />
                    {t('completeness')}
                  </dt>
                  <dd>{analysis ? `${analysis.analysis.completenessScore}%` : '—'}</dd>
                </div>
                <div>
                  <dt>
                    <DocumentTextIcon className="pw-aside-dl-icon" aria-hidden />
                    {t('attachedDrafts')}
                  </dt>
                  <dd>{view.drafts.length}</dd>
                </div>
                {suggestedCategory ? (
                  <div>
                    <dt>{t('suggestedCategory')}</dt>
                    <dd>{suggestedCategory}</dd>
                  </div>
                ) : null}
              </dl>
            </section>
          </aside>
        </div>
      </div>
    </DashboardShell>
  );
}

function nextHintKey(
  status: ProjectStatus
): 'nextDraft' | 'nextSubmitted' | 'nextAwaitingReview' | 'nextApproved' | 'nextActive' | 'nextCancelled' | 'nextCompleted' | 'nextDefault' {
  if (status === 'draft') return 'nextDraft';
  if (status === 'submitted' || status === 'under_analysis') return 'nextSubmitted';
  if (status === 'awaiting_review') return 'nextAwaitingReview';
  if (status === 'approved') return 'nextApproved';
  if (status === 'active') return 'nextActive';
  if (status === 'cancelled') return 'nextCancelled';
  if (status === 'completed') return 'nextCompleted';
  return 'nextDefault';
}

export const generateMetadata = pageMetadata('/projects/[projectId]');
