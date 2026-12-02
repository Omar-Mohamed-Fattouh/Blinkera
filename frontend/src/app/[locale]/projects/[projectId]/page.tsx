import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound, unstable_rethrow } from 'next/navigation';
import { z } from 'zod';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listAiMemoryItems } from '@blinkera/database/ai-platform';
import { getProject } from '@blinkera/database/projects';
import {
  canEditProjectBrief,
  canSubmitProject,
  isProjectStatus,
  nextProjectStatuses,
  type ProjectStatus
} from '@blinkera/domain/projects';
import type { AnalysisItemKind } from '@blinkera/domain/project-analysis';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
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

type ProjectView = Extract<Awaited<ReturnType<typeof getProject>>, { status: 'ok' }> & {
  statusLabel: ProjectStatus;
};

function previewText(value: string, emptyLabel: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    return emptyLabel;
  }
  const firstLine = trimmed.split(/\n/)[0]?.trim() ?? trimmed;
  return firstLine.length > 120 ? `${firstLine.slice(0, 119).trimEnd()}…` : firstLine;
}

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

export default async function ProjectPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string; projectId: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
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

  let result: Awaited<ReturnType<typeof getProject>> | { status: 'unavailable' };
  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    result = await getProject(database, {
      userId: access.userId,
      organizationId: access.organizationId,
      projectId
    });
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

  const view: ProjectView = { ...result, statusLabel };
  const transitions = nextProjectStatuses(view.statusLabel).filter(
    (status) => status !== 'submitted' && status !== 'active' && status !== 'draft'
  );
  const analysis = view.latestAnalysis;
  const confirmedItems = analysis?.items.filter((item) => item.kind === 'confirmed') ?? [];
  const reviewItems = analysis?.items.filter((item) => isAnalysisItemKind(item.kind) && item.kind !== 'confirmed') ?? [];
  const pendingCount = reviewItems.filter((item) => item.decision === 'pending').length;
  const canSubmit = canSubmitProject(view.statusLabel);
  const canEdit = canEditProjectBrief(view.statusLabel);
  const suggestedCategory = analysis?.analysis.suggestedCategorySlug
    ? localizeCategory(tLabels, analysis.analysis.suggestedCategorySlug)
    : null;
  const requirements = view.requirements ?? [];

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

  return (
    <DashboardShell
      area="customer"
      title={view.project.name}
      lede={t('detailLedeSimple')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />

      <section className="dash-panel">
        <h2>{t('buyerAssistTitle')}</h2>
        <p className="notice">{t('buyerAssistNotice')}</p>
        <form action={generateBuyerAssistAction}>
          <input type="hidden" name="projectId" value={view.project.id} />
          <button className="ghost" type="submit">{t('buyerAssistRefresh')}</button>
        </form>
        {buyerAssist ? (
          <>
            <p className="muted">{t('buyerAssistAdapter', { adapter: buyerAssist.adapter ?? 'deterministic_dev' })}</p>
            <h3>{buyerAssist.headline}</h3>
            <p className="notice">{buyerAssist.honesty}</p>
            <ul className="summary-list">
              {(buyerAssist.nextSteps ?? []).map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ul>
            {(buyerAssist.risksToWatch ?? []).length > 0 ? (
              <ul className="summary-list">
                {(buyerAssist.risksToWatch ?? []).map((risk) => (
                  <li key={risk}>{risk}</li>
                ))}
              </ul>
            ) : null}
          </>
        ) : null}
      </section>

      <section className="dash-metrics" aria-label={t('status')}>
        <article className="dash-metric-card">
          <p className="dash-metric-label">{t('status')}</p>
          <p className={`dash-metric-pill ${view.statusLabel === 'draft' ? 'is-warn' : 'is-ok'}`}>
            {projectStatusLabel(tLabels, view.statusLabel)}
          </p>
          <p className="dash-metric-hint">{t(nextHintKey(view.statusLabel))}</p>
        </article>
        <article className="dash-metric-card">
          <p className="dash-metric-label">{t('budget')}</p>
          <p className="dash-metric-preview">{previewText(view.project.budget, t('notSet'))}</p>
        </article>
        <article className="dash-metric-card">
          <p className="dash-metric-label">{t('deadline')}</p>
          <p className="dash-metric-preview">{previewText(view.project.deadline, t('notSet'))}</p>
        </article>
        <article className="dash-metric-card">
          <p className="dash-metric-label">{t('completeness')}</p>
          <p className="dash-metric-value">
            {analysis ? `${analysis.analysis.completenessScore}%` : '—'}
          </p>
        </article>
      </section>

      {canEdit || canSubmit ? (
        <section className="dash-action-banner">
          <div>
            <p className="dash-action-kicker">{t('nextStepLabel')}</p>
            <h2 className="dash-action-title">{canSubmit ? t('submitTitle') : t('editBannerTitle')}</h2>
            <p className="dash-action-copy">{canSubmit ? t('submitHintSimple') : t('editBannerCopy')}</p>
          </div>
          <div className="dash-action-buttons">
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
          </div>
        </section>
      ) : null}

      <section className="dash-panel">
        <h2 className="dash-panel-title">{t('objective')}</h2>
        <p className="project-objective">{view.project.objective}</p>
      </section>

      {(view.project.budget.trim() || view.project.deadline.trim()) ? (
        <section className="brief-overview" aria-label={t('briefOverview')}>
          {view.project.budget.trim() ? (
            <article className="brief-overview-card">
              <h3>{t('budgetFull')}</h3>
              <p className="project-objective">{view.project.budget}</p>
            </article>
          ) : null}
          {view.project.deadline.trim() ? (
            <article className="brief-overview-card">
              <h3>{t('deadlineFull')}</h3>
              <p className="project-objective">{view.project.deadline}</p>
            </article>
          ) : null}
        </section>
      ) : null}

      <section className="dash-section">
        <div className="dash-section-head">
          <h2>{t('projectPackHeading')}</h2>
          <p>{t('projectPackCopy')}</p>
        </div>
        {requirements.length === 0 ? (
          <p className="notice">{t('projectPackEmpty')}</p>
        ) : (
          <ul className="ops-card-list">
            {requirements.map((requirement) => (
              <li key={requirement.id} className="ops-mini-card">
                <div className="ops-work-card-head">
                  <div>
                    <strong>
                      {requirement.categorySlug
                        ? localizeCategory(tLabels, requirement.categorySlug)
                        : requirement.title}
                    </strong>
                    <p className="ops-work-meta">
                      {requirementStatusLabel(tLabels, requirement.status)}
                      {requirement.categorySlug
                        ? ` · ${localizeCategory(tLabels, requirement.categorySlug)}`
                        : ''}
                    </p>
                  </div>
                  {requirement.opportunityStatus ? (
                    <span className={`ops-status-pill is-${requirement.opportunityStatus === 'published' ? 'ok' : 'warn'}`}>
                      {opportunityStatusLabel(tLabels, requirement.opportunityStatus)}
                    </span>
                  ) : null}
                </div>
                <p>{requirement.reason}</p>
                {requirement.clarificationQuestion && !requirement.clarificationAnswer ? (
                  <p className="notice">
                    {t('clarificationPending')}
                    {' '}
                    <Link href={`/clarifications?projectId=${view.project.id}`}>{t('answerClarification')}</Link>
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        <div className="dash-action-buttons">
          <Link className="button ghost" href={`/recommendations?projectId=${view.project.id}`}>
            {t('openRecommendations')}
          </Link>
        </div>
      </section>

      {analysis ? (
        <section className="dash-section">
          <div className="dash-section-head">
            <h2>{t('analysisHeading')}</h2>
            <p>{analysis.analysis.summary}</p>
          </div>

          <div className="analysis-meta">
            <span>{t('adapter')}: {analysis.analysis.adapter}</span>
            {suggestedCategory ? (
              <span>{t('suggestedCategory')}: {suggestedCategory}</span>
            ) : null}
          </div>

          {confirmedItems.length > 0 ? (
            <div className="analysis-block">
              <h3 className="analysis-block-title">{t('analysisConfirmedHeading')}</h3>
              <div className="analysis-grid">
                {confirmedItems.map((item) => (
                  <article key={item.id} className={`analysis-card kind-${item.kind}`}>
                    <div className="analysis-card-head">
                      <span className="analysis-kind">{t(kindLabelKey(item.kind))}</span>
                      <span className={`analysis-decision is-${item.decision}`}>{item.decision}</span>
                    </div>
                    <p className="analysis-content">{item.content}</p>
                  </article>
                ))}
              </div>
            </div>
          ) : null}

          {reviewItems.length > 0 ? (
            <div className="analysis-block">
              <h3 className="analysis-block-title">{t('analysisReviewHeading')}</h3>
              <p className="analysis-block-copy">{t('analysisReviewCopy')}</p>
              <div className="analysis-grid">
                {reviewItems.map((item) => (
                  <article key={item.id} className={`analysis-card kind-${item.kind}`}>
                    <div className="analysis-card-head">
                      <span className="analysis-kind">{t(kindLabelKey(item.kind))}</span>
                      <span className={`analysis-decision is-${item.decision}`}>{item.decision}</span>
                    </div>
                    <p className="analysis-content">{item.content}</p>
                    {view.statusLabel === 'awaiting_review' && item.decision === 'pending' ? (
                      <div className="dash-action-buttons">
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
                      </div>
                    ) : null}
                  </article>
                ))}
              </div>
            </div>
          ) : null}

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
        </section>
      ) : (
        <p className="notice">{t('noAnalysis')}</p>
      )}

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

      <section className="dash-panel">
        <h2 className="dash-panel-title">{t('attachedDrafts')}</h2>
        {view.drafts.length === 0 ? (
          <p className="notice">{t('noDrafts')}</p>
        ) : (
          <ul className="dash-member-list">
            {view.drafts.map((draft) => (
              <li key={draft.id}>
                <strong>{draft.status}</strong>
                <span>{draft.customerObjective}</span>
              </li>
            ))}
          </ul>
        )}

        {view.unassignedDrafts.length > 0 && view.statusLabel === 'draft' ? (
          <form action={attachDraftAction} className="dash-invite-form" style={{ marginTop: '1rem' }}>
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

      <div className="dash-action-buttons">
        <Link className="button ghost" href={`/recommendations?projectId=${view.project.id}`}>
          {t('viewRecommendations')}
        </Link>
        <Link className="button ghost" href={`/support/new?projectId=${view.project.id}`}>
          {t('supportTicket')}
        </Link>
        <Link className="button ghost" href="/projects">{t('backToProjects')}</Link>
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
