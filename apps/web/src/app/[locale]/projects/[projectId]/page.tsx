import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound, unstable_rethrow } from 'next/navigation';
import { z } from 'zod';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { getProject } from '@blinkera/database/projects';
import {
  canSubmitProject,
  isProjectStatus,
  nextProjectStatuses,
  type ProjectStatus
} from '@blinkera/domain/projects';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { Link } from '@/i18n/navigation';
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
    return <WorkspaceNotice title={t('detailTitle')} status={access.status} />;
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
      <AuthShell area="customer" title={t('detailTitle')} lede={t('loadFailed')}>
        <p className="error" role="alert">{t('connectionHint')}</p>
      </AuthShell>
    );
  }
  if (result.status === 'forbidden') {
    return (
      <AuthShell area="customer" title={t('detailTitle')} lede={t('forbidden')}>
        <p><Link href="/account">{t('openAccount')}</Link></p>
      </AuthShell>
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
  // Customers cancel; opportunity publication moves approved → active.
  const transitions = nextProjectStatuses(view.statusLabel).filter(
    (status) => status !== 'submitted' && status !== 'active'
  );
  const analysis = view.latestAnalysis;
  const reviewableItems = analysis?.items.filter((item) => item.kind !== 'confirmed') ?? [];
  const pendingCount = reviewableItems.filter((item) => item.decision === 'pending').length;

  return (
    <AuthShell area="customer" title={view.project.name} lede={t('detailLede')}>
      <FormMessage error={query.error} notice={query.notice} />
      <ul className="summary-list">
        <li><strong>{t('status')}:</strong> {view.statusLabel}</li>
        <li><strong>{t('objective')}:</strong> {view.project.objective}</li>
        {view.project.budget ? <li><strong>{t('budget')}:</strong> {view.project.budget}</li> : null}
        {view.project.deadline ? <li><strong>{t('deadline')}:</strong> {view.project.deadline}</li> : null}
      </ul>

      {canSubmitProject(view.statusLabel) ? (
        <form action={submitProjectAnalysisAction}>
          <input type="hidden" name="projectId" value={view.project.id} />
          <p className="notice">{t('submitHint')}</p>
          <div className="actions">
            <button className="primary" type="submit">{t('submitAnalysis')}</button>
          </div>
        </form>
      ) : null}

      {transitions.length > 0 ? (
        <div className="actions">
          {transitions.map((status) => (
            <form key={status} action={transitionProjectAction}>
              <input type="hidden" name="projectId" value={view.project.id} />
              <input type="hidden" name="status" value={status} />
              <button className="ghost" type="submit">{t('markStatus', { status })}</button>
            </form>
          ))}
        </div>
      ) : null}

      {analysis ? (
        <>
          <h2>{t('analysisHeading')}</h2>
          <p className="notice">{analysis.analysis.summary}</p>
          <ul className="summary-list">
            <li><strong>{t('adapter')}:</strong> {analysis.analysis.adapter}</li>
            <li><strong>{t('completeness')}:</strong> {analysis.analysis.completenessScore}%</li>
            {analysis.analysis.suggestedCategorySlug ? (
              <li><strong>{t('suggestedCategory')}:</strong> {analysis.analysis.suggestedCategorySlug}</li>
            ) : null}
          </ul>
          <ul className="summary-list">
            {analysis.items.map((item) => (
              <li key={item.id}>
                <strong>{item.kind}</strong>
                <span className="muted"> · {item.decision}</span>
                <div>{item.content}</div>
                {view.statusLabel === 'awaiting_review' && item.kind !== 'confirmed' && item.decision === 'pending' ? (
                  <div className="actions">
                    <form action={decideAnalysisItemAction}>
                      <input type="hidden" name="projectId" value={view.project.id} />
                      <input type="hidden" name="itemId" value={item.id} />
                      <input type="hidden" name="decision" value="accepted" />
                      <button className="ghost" type="submit">{t('accept')}</button>
                    </form>
                    <form action={decideAnalysisItemAction}>
                      <input type="hidden" name="projectId" value={view.project.id} />
                      <input type="hidden" name="itemId" value={item.id} />
                      <input type="hidden" name="decision" value="rejected" />
                      <button className="ghost" type="submit">{t('reject')}</button>
                    </form>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
          {view.statusLabel === 'awaiting_review' ? (
            <form action={approveAnalysisAction}>
              <input type="hidden" name="projectId" value={view.project.id} />
              <p className="notice">
                {t('approveHint')} ({t('pendingCount', { count: pendingCount })})
              </p>
              <div className="actions">
                <button className="primary" type="submit">{t('approveAnalysis')}</button>
              </div>
            </form>
          ) : null}
        </>
      ) : (
        <p className="notice">{t('noAnalysis')}</p>
      )}

      <h2>{t('attachedDrafts')}</h2>
      {view.drafts.length === 0 ? (
        <p className="notice">{t('noDrafts')}</p>
      ) : (
        <ul className="summary-list">
          {view.drafts.map((draft) => (
            <li key={draft.id}>
              <strong>{draft.status}</strong>
              <div>{draft.customerObjective}</div>
            </li>
          ))}
        </ul>
      )}

      {view.unassignedDrafts.length > 0 && view.statusLabel === 'draft' ? (
        <form action={attachDraftAction}>
          <input type="hidden" name="projectId" value={view.project.id} />
          <div className="field">
            <label htmlFor="draft-id">{t('attachDraftLabel')}</label>
            <select id="draft-id" name="draftId" required defaultValue="">
              <option value="" disabled>{t('chooseDraft')}</option>
              {view.unassignedDrafts.map((draft) => (
                <option key={draft.id} value={draft.id}>{draft.customerObjective}</option>
              ))}
            </select>
          </div>
          <div className="actions">
            <button className="primary" type="submit">{t('attachDraft')}</button>
          </div>
        </form>
      ) : null}
      <p className="mt-6">
        <Link href={`/recommendations?projectId=${view.project.id}`} className="text-link">
          {t('viewRecommendations')}
        </Link>
        {' · '}
        <Link href="/projects">{t('backToProjects')}</Link>
      </p>
    </AuthShell>
  );
}
