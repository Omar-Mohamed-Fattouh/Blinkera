import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound, unstable_rethrow } from 'next/navigation';
import { z } from 'zod';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listAiMemoryItems } from '@blinkera/database/ai-platform';
import { getProject } from '@blinkera/database/projects';
import {
  buyerMustUseChangeRequestFlow,
  canEditProjectBrief,
  canSubmitProject,
  isProjectStatus,
  nextProjectStatuses,
  type ProjectStatus
} from '@blinkera/domain/projects';
import { presentAnalysisItemContent, type AnalysisItemKind } from '@blinkera/domain/project-analysis';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { ExpandableText } from '@/components/project-workspace/ExpandableText';
import {
  previewLine,
  shortProjectId,
  splitLabeledContent
} from '@/components/project-workspace/analysis-display';
import { ProjectBriefSections } from '@/components/project-workspace/ProjectBriefSections';
import {
  ProjectWorkspaceTabs,
  type ProjectWorkspaceTabId
} from '@/components/project-workspace/ProjectWorkspaceTabs';
import { RequirementRow } from '@/components/project-workspace/RequirementRow';
import { ReviewItem } from '@/components/project-workspace/ReviewItem';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { Link } from '@/i18n/navigation';
import {
  ArrowLeftIcon,
  ArrowPathIcon,
  BanknotesIcon,
  BeakerIcon,
  CalendarDaysIcon,
  ChartBarIcon,
  ClipboardDocumentCheckIcon,
  ClipboardDocumentListIcon,
  DocumentTextIcon,
  ExclamationTriangleIcon,
  FolderIcon,
  LifebuoyIcon,
  QueueListIcon,
  SparklesIcon,
  StarIcon
} from '@heroicons/react/24/outline';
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
  submitProjectAnalysisAction,
  transitionProjectAction
} from '@/lib/server/workspace-actions';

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
        <p className="error auth-alert" role="alert">{t('connectionHint')}</p>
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
  const transitions = nextProjectStatuses(view.statusLabel).filter(
    (status) => status !== 'submitted' && status !== 'active' && status !== 'draft'
  );
  const analysis = view.latestAnalysis;
  const confirmedItems = analysis?.items.filter((item) => item.kind === 'confirmed') ?? [];
  const reviewItems = analysis?.items.filter((item) => isAnalysisItemKind(item.kind) && item.kind !== 'confirmed') ?? [];
  const pendingCount = reviewItems.filter((item) => item.decision === 'pending').length;
  const canSubmit = canSubmitProject(view.statusLabel);
  const canEdit = canEditProjectBrief(view.statusLabel);
  const changeRequestOnly = buyerMustUseChangeRequestFlow(view.statusLabel);
  const suggestedCategory = analysis?.analysis.suggestedCategorySlug
    ? localizeCategory(tLabels, analysis.analysis.suggestedCategorySlug)
    : null;
  const requirements = view.requirements ?? [];
  const createdLabel = formatCreatedAt(
    'createdAt' in view.project ? (view.project.createdAt as Date | string | null) : null,
    locale
  );
  const projectRef = shortProjectId(view.project.id);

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

  const overviewPanel = (
    <div className="pw-stack">
      <ProjectBriefSections
        objective={view.project.objective}
        fallbackTitle={t('objective')}
        expandLabel={t('showMore')}
        collapseLabel={t('showLess')}
        titles={{
          idea: t('briefIdeaTitle'),
          product: t('briefObjectivesTitle'),
          quantity: t('briefQuantityTitle'),
          location: t('briefLocationTitle'),
          materials: t('briefMaterialsTitle'),
          quality: t('briefQualityTitle'),
          extras: t('briefExtrasTitle')
        }}
      />

      {(view.project.budget.trim() || view.project.deadline.trim()) ? (
        <section className="pw-facts" aria-label={t('briefOverview')}>
          {view.project.budget.trim() ? (
            <div className="pw-fact">
              <span className="pw-fact-label">
                <span className="pw-inline-icon" aria-hidden>
                  <BanknotesIcon />
                </span>
                {t('budgetFull')}
              </span>
              <ExpandableText
                text={view.project.budget}
                limit={110}
                expandLabel={t('showMore')}
                collapseLabel={t('showLess')}
                className="pw-fact-value"
              />
            </div>
          ) : null}
          {view.project.deadline.trim() ? (
            <div className="pw-fact">
              <span className="pw-fact-label">
                <span className="pw-inline-icon" aria-hidden>
                  <CalendarDaysIcon />
                </span>
                {t('deadlineFull')}
              </span>
              <ExpandableText
                text={view.project.deadline}
                limit={110}
                expandLabel={t('showMore')}
                collapseLabel={t('showLess')}
                className="pw-fact-value"
              />
            </div>
          ) : null}
        </section>
      ) : null}

      <section className="pw-hero-card">
        <div className="pw-block-head">
          <h2 className="pw-block-title">
            <span className="pw-inline-icon" aria-hidden>
              <SparklesIcon />
            </span>
            {t('buyerAssistTitle')}
          </h2>
          <form action={generateBuyerAssistAction}>
            <input type="hidden" name="projectId" value={view.project.id} />
            <button className="ghost pw-icon-button" type="submit">
              <ArrowPathIcon className="pw-button-icon" aria-hidden />
              {t('buyerAssistRefresh')}
            </button>
          </form>
        </div>
        <p className="pw-muted">{t('buyerAssistNotice')}</p>
        {buyerAssist ? (
          <div className="pw-assist">
            {buyerAssist.headline ? <h3 className="pw-assist-title">{buyerAssist.headline}</h3> : null}
            {(buyerAssist.nextSteps ?? []).length > 0 ? (
              <ul className="pw-chip-list">
                {(buyerAssist.nextSteps ?? []).slice(0, 4).map((step) => (
                  <li key={step}>{previewLine(step, 72)}</li>
                ))}
              </ul>
            ) : null}
            {(buyerAssist.risksToWatch ?? []).length > 0 ? (
              <ul className="pw-chip-list is-warn">
                {(buyerAssist.risksToWatch ?? []).slice(0, 3).map((risk) => (
                  <li key={risk}>{previewLine(risk, 72)}</li>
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
      <div className="pw-panel-intro">
        <div className="pw-panel-intro-copy">
          <h2 className="pw-block-title">
            <span className="pw-inline-icon" aria-hidden>
              <QueueListIcon />
            </span>
            {t('projectPackHeading')}
          </h2>
          <p className="pw-muted">{t('projectPackCopy')}</p>
        </div>
        <Link className="button ghost pw-icon-button" href={`/recommendations?projectId=${view.project.id}`}>
          <StarIcon className="pw-button-icon" aria-hidden />
          {t('openRecommendations')}
        </Link>
      </div>
      {requirements.length === 0 ? (
        <p className="pw-empty">{t('projectPackEmpty')}</p>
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
                preview={previewLine(reason, 96)}
                expandLabel={t('showMore')}
                collapseLabel={t('showLess')}
                details={(
                  <>
                    {reason ? (
                      <ExpandableText
                        text={reason}
                        limit={160}
                        expandLabel={t('showMore')}
                        collapseLabel={t('showLess')}
                        className="pw-body"
                      />
                    ) : null}
                    {requirement.clarificationQuestion && !requirement.clarificationAnswer ? (
                      <p className="pw-inline-notice">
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
      <section className="pw-hero-card">
        <div className="pw-panel-intro-copy">
          <h2 className="pw-block-title">
            <span className="pw-inline-icon" aria-hidden>
              <BeakerIcon />
            </span>
            {t('analysisHeading')}
          </h2>
          <ExpandableText
            text={analysis.analysis.summary}
            limit={140}
            expandLabel={t('showMore')}
            collapseLabel={t('showLess')}
            className="pw-body"
          />
        </div>
        <dl className="pw-meta-grid">
          <div>
            <dt>{t('adapter')}</dt>
            <dd>{analysis.analysis.adapter}</dd>
          </div>
          <div>
            <dt>{t('completeness')}</dt>
            <dd>{analysis.analysis.completenessScore}%</dd>
          </div>
          {suggestedCategory ? (
            <div>
              <dt>{t('suggestedCategory')}</dt>
              <dd>{suggestedCategory}</dd>
            </div>
          ) : null}
        </dl>
      </section>

      {confirmedItems.length > 0 ? (
        <section className="pw-board">
          <div className="pw-board-head">
            <h2 className="pw-block-title">
              <span className="pw-inline-icon" aria-hidden>
                <ClipboardDocumentCheckIcon />
              </span>
              {t('analysisConfirmedHeading')}
            </h2>
            <span className="pw-count">{confirmedItems.length}</span>
          </div>
          <div className="pw-board-grid">
            {confirmedItems.map((item) => {
              const split = splitLabeledContent(item.content);
              const value = split?.value ?? presentAnalysisItemContent(item.content);
              const shortValue = previewLine(value, 88);
              return (
                <article key={item.id} className="pw-board-cell">
                  <div className="pw-board-cell-top">
                    <span className="pw-board-label">{split?.label ?? t(kindLabelKey(item.kind))}</span>
                    <span className={`analysis-decision is-${item.decision}`}>
                      {t(decisionLabelKey(item.decision))}
                    </span>
                  </div>
                  <p className="pw-board-value" title={value}>{shortValue}</p>
                </article>
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  ) : (
    <p className="pw-empty">{t('noAnalysis')}</p>
  );

  const reviewPanel = (
    <div className="pw-stack">
      <div className="pw-panel-intro">
        <div className="pw-panel-intro-copy">
          <h2 className="pw-block-title">
            <span className="pw-inline-icon" aria-hidden>
              <ExclamationTriangleIcon />
            </span>
            {t('analysisReviewHeading')}
          </h2>
          <p className="pw-muted">{t('analysisReviewCopy')}</p>
        </div>
        {pendingCount > 0 ? (
          <span className="pw-count is-warn">{t('pendingCount', { count: pendingCount })}</span>
        ) : null}
      </div>

      {reviewItems.length === 0 ? (
        <p className="notice">{t('reviewEmpty')}</p>
      ) : (
        <ul className="pw-review-list">
          {reviewItems.map((item) => (
            <ReviewItem
              key={item.id}
              kind={item.kind}
              kindLabel={t(kindLabelKey(item.kind))}
              decisionLabel={t(decisionLabelKey(item.decision))}
              decision={item.decision}
              content={presentAnalysisItemContent(item.content)}
              expandLabel={t('showMore')}
              collapseLabel={t('showLess')}
              actions={view.statusLabel === 'awaiting_review' && item.decision === 'pending' ? (
                <>
                  <form action={decideAnalysisItemAction}>
                    <input type="hidden" name="projectId" value={view.project.id} />
                    <input type="hidden" name="itemId" value={item.id} />
                    <input type="hidden" name="decision" value="accepted" />
                    <button className="primary pw-icon-button" type="submit">{t('accept')}</button>
                  </form>
                  <form action={decideAnalysisItemAction}>
                    <input type="hidden" name="projectId" value={view.project.id} />
                    <input type="hidden" name="itemId" value={item.id} />
                    <input type="hidden" name="decision" value="rejected" />
                    <button className="ghost pw-icon-button" type="submit">{t('reject')}</button>
                  </form>
                </>
              ) : undefined}
            />
          ))}
        </ul>
      )}

      {view.statusLabel === 'awaiting_review' ? (
        <section className="dash-action-banner">
          <div>
            <p className="dash-action-kicker">{t('nextStepLabel')}</p>
            <h2 className="dash-action-title">{t('approveAnalysis')}</h2>
            <p className="dash-action-copy">
              {t('approveHint')} ({t('pendingCount', { count: pendingCount })})
            </p>
          </div>
          <div className="dash-action-buttons">
            {canEdit ? (
              <Link className="button ghost" href={`/projects/${view.project.id}/edit`}>
                {t('editBrief')}
              </Link>
            ) : null}
            <form action={approveAnalysisAction}>
              <input type="hidden" name="projectId" value={view.project.id} />
              <button className="primary" type="submit">{t('approveAnalysis')}</button>
            </form>
          </div>
        </section>
      ) : null}
    </div>
  );

  const documentsPanel = (
    <div className="pw-stack">
      <div className="pw-panel-intro">
        <div className="pw-panel-intro-copy">
          <h2 className="pw-block-title">
            <span className="pw-inline-icon" aria-hidden>
              <FolderIcon />
            </span>
            {t('attachedDrafts')}
          </h2>
        </div>
        <span className="pw-count">{view.drafts.length}</span>
      </div>
      {view.drafts.length === 0 ? (
        <p className="pw-empty">{t('noDrafts')}</p>
      ) : (
        <ul className="pw-doc-list">
          {view.drafts.map((draft) => (
            <li key={draft.id} className="pw-doc-row">
              <span className="pw-doc-icon" aria-hidden>
                <DocumentTextIcon />
              </span>
              <div className="pw-doc-copy">
                <strong className="pw-doc-status">{draft.status}</strong>
                <p className="pw-muted">{previewLine(draft.customerObjective, 100)}</p>
              </div>
            </li>
          ))}
        </ul>
      )}

      {view.unassignedDrafts.length > 0 && view.statusLabel === 'draft' ? (
        <form action={attachDraftAction} className="dash-invite-form pw-attach-form pw-hero-card">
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
      lede={t('detailLedeSimple')}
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
          </div>
          <div className="pw-header-actions">
            {canEdit ? (
              <Link className="button ghost" href={`/projects/${view.project.id}/edit`}>
                {t('editBrief')}
              </Link>
            ) : null}
            {canSubmit ? (
              <form action={submitProjectAnalysisAction}>
                <input type="hidden" name="projectId" value={view.project.id} />
                <button className="primary" type="submit">{t('submitAnalysis')}</button>
              </form>
            ) : null}
            {view.statusLabel === 'awaiting_review' ? (
              <form action={approveAnalysisAction}>
                <input type="hidden" name="projectId" value={view.project.id} />
                <button className="primary" type="submit">{t('approveAnalysis')}</button>
              </form>
            ) : null}
            <Link className="button ghost" href={`/recommendations?projectId=${view.project.id}`}>
              {t('viewRecommendations')}
            </Link>
          </div>
        </header>

        <section className="pw-metrics" aria-label={t('status')}>
          <article className="pw-metric">
            <div className="pw-metric-top">
              <span className="pw-metric-icon" aria-hidden>
                <ClipboardDocumentListIcon />
              </span>
              <span className="pw-metric-label">{t('status')}</span>
            </div>
            <strong className="pw-metric-value is-text">{projectStatusLabel(tLabels, view.statusLabel)}</strong>
            <span className="pw-metric-hint">{t(nextHintKey(view.statusLabel))}</span>
          </article>
          <article className="pw-metric">
            <div className="pw-metric-top">
              <span className="pw-metric-icon" aria-hidden>
                <QueueListIcon />
              </span>
              <span className="pw-metric-label">{t('metricRequirements')}</span>
            </div>
            <strong className="pw-metric-value">{requirements.length}</strong>
            <span className="pw-metric-hint">{t('metricRequirementsHint')}</span>
          </article>
          <article className={`pw-metric${pendingCount > 0 ? ' is-alert' : ''}`}>
            <div className="pw-metric-top">
              <span className="pw-metric-icon" aria-hidden>
                <ExclamationTriangleIcon />
              </span>
              <span className="pw-metric-label">{t('metricReview')}</span>
            </div>
            <strong className="pw-metric-value">{pendingCount}</strong>
            <span className="pw-metric-hint">{t('metricReviewHint')}</span>
          </article>
          <article className="pw-metric">
            <div className="pw-metric-top">
              <span className="pw-metric-icon" aria-hidden>
                <ChartBarIcon />
              </span>
              <span className="pw-metric-label">{t('completeness')}</span>
            </div>
            <strong className="pw-metric-value">{analysis ? `${analysis.analysis.completenessScore}%` : '—'}</strong>
            <span className="pw-metric-hint">
              {analysis ? analysis.analysis.adapter : t('noAnalysis')}
            </span>
          </article>
        </section>

        {(canEdit || canSubmit) && view.statusLabel === 'draft' ? (
          <section className="dash-action-banner">
            <div>
              <p className="dash-action-kicker">{t('nextStepLabel')}</p>
              <h2 className="dash-action-title">{canSubmit ? t('submitTitle') : t('editBannerTitle')}</h2>
              <p className="dash-action-copy">{canSubmit ? t('submitHintSimple') : t('editBannerCopy')}</p>
            </div>
          </section>
        ) : null}

        <div className="pw-layout">
          <div className="pw-main">
            <ProjectWorkspaceTabs
              ariaLabel={t('workspaceTabs')}
              initialTab={initialTab}
              tabs={[
                { id: 'overview', label: t('tabOverview'), panel: overviewPanel },
                {
                  id: 'requirements',
                  label: t('tabRequirements'),
                  badge: requirements.length || undefined,
                  panel: requirementsPanel
                },
                {
                  id: 'analysis',
                  label: t('tabAnalysis'),
                  badge: confirmedItems.length || undefined,
                  panel: analysisPanel
                },
                {
                  id: 'review',
                  label: t('tabReview'),
                  badge: pendingCount || undefined,
                  panel: reviewPanel
                },
                {
                  id: 'documents',
                  label: t('tabDocuments'),
                  badge: view.drafts.length || undefined,
                  panel: documentsPanel
                }
              ]}
            />
          </div>

          <aside className="pw-aside" aria-label={t('asideTitle')}>
            <section className="pw-aside-card">
              <h2>{t('asideStatus')}</h2>
              <p className={`pw-status is-${view.statusLabel === 'draft' ? 'warn' : 'ok'}`}>
                {projectStatusLabel(tLabels, view.statusLabel)}
              </p>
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
              <div className="pw-aside-actions">
                <Link className="button ghost pw-icon-button" href={`/support/new?projectId=${view.project.id}`}>
                  <LifebuoyIcon className="pw-button-icon" aria-hidden />
                  {t('supportTicket')}
                </Link>
                <Link className="button ghost pw-icon-button" href="/projects">
                  <ArrowLeftIcon className="pw-button-icon" aria-hidden />
                  {t('backToProjects')}
                </Link>
              </div>
            </section>

            <section className="pw-aside-card is-soft">
              <h2>
                <span className="pw-inline-icon" aria-hidden>
                  <ChartBarIcon />
                </span>
                {t('asideSnapshot')}
              </h2>
              <dl className="pw-aside-dl">
                <div>
                  <dt>{t('metricRequirements')}</dt>
                  <dd>{requirements.length}</dd>
                </div>
                <div>
                  <dt>{t('completeness')}</dt>
                  <dd>{analysis ? `${analysis.analysis.completenessScore}%` : '—'}</dd>
                </div>
                <div>
                  <dt>{t('attachedDrafts')}</dt>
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
): 'nextDraft' | 'nextSubmitted' | 'nextAwaitingReview' | 'nextApproved' | 'nextActive' | 'nextCancelled' | 'nextDefault' {
  if (status === 'draft') return 'nextDraft';
  if (status === 'submitted' || status === 'under_analysis') return 'nextSubmitted';
  if (status === 'awaiting_review') return 'nextAwaitingReview';
  if (status === 'approved') return 'nextApproved';
  if (status === 'active') return 'nextActive';
  if (status === 'cancelled') return 'nextCancelled';
  return 'nextDefault';
}
