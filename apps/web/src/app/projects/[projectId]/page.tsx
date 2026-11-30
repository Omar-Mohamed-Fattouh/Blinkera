import { notFound, redirect, unstable_rethrow } from 'next/navigation';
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
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const [{ projectId }, query] = await Promise.all([params, searchParams]);
  if (!z.uuid().safeParse(projectId).success) {
    notFound();
  }

  const access = await readActiveOrganization();
  if (access.status === 'anonymous') {
    redirect('/login');
  }
  if (access.status !== 'ready') {
    return <WorkspaceNotice title="Project" status={access.status} />;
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
      <AuthShell area="customer" title="Project" lede="The project could not be loaded.">
        <p className="error" role="alert">Check the database connection and try again.</p>
      </AuthShell>
    );
  }
  if (result.status === 'forbidden') {
    return (
      <AuthShell area="customer" title="Project" lede="You do not have access to projects in the active organization.">
        <p><a href="/account">Open account</a></p>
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

  return (
    <AuthShell area="customer"
      title={view.project.name}
      lede="This project stays inside the active organization. Submission runs a labeled deterministic analysis. It does not publish an opportunity."
    >
      <FormMessage error={query.error} notice={query.notice} />
      <ul className="summary-list">
        <li><strong>Status:</strong> {view.statusLabel}</li>
        <li><strong>Objective:</strong> {view.project.objective}</li>
        {view.project.budget ? <li><strong>Budget:</strong> {view.project.budget}</li> : null}
        {view.project.deadline ? <li><strong>Deadline:</strong> {view.project.deadline}</li> : null}
      </ul>

      {canSubmitProject(view.statusLabel) ? (
        <form action={submitProjectAnalysisAction}>
          <input type="hidden" name="projectId" value={view.project.id} />
          <p className="notice">Submit runs the deterministic development analyzer and stores the result for your review. This is not a live AI model.</p>
          <div className="actions">
            <button className="primary" type="submit">Submit for analysis</button>
          </div>
        </form>
      ) : null}

      {transitions.length > 0 ? (
        <div className="actions">
          {transitions.map((status) => (
            <form key={status} action={transitionProjectAction}>
              <input type="hidden" name="projectId" value={view.project.id} />
              <input type="hidden" name="status" value={status} />
              <button className="ghost" type="submit">Mark {status}</button>
            </form>
          ))}
        </div>
      ) : null}

      {analysis ? (
        <>
          <h2>Project analysis</h2>
          <p className="notice">{analysis.analysis.summary}</p>
          <ul className="summary-list">
            <li><strong>Adapter:</strong> {analysis.analysis.adapter}</li>
            <li><strong>Completeness score:</strong> {analysis.analysis.completenessScore}%</li>
            {analysis.analysis.suggestedCategorySlug ? (
              <li><strong>Suggested category slug:</strong> {analysis.analysis.suggestedCategorySlug}</li>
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
                      <button className="ghost" type="submit">Accept</button>
                    </form>
                    <form action={decideAnalysisItemAction}>
                      <input type="hidden" name="projectId" value={view.project.id} />
                      <input type="hidden" name="itemId" value={item.id} />
                      <input type="hidden" name="decision" value="rejected" />
                      <button className="ghost" type="submit">Reject</button>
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
                Approving accepts any still-pending suggestions and questions ({reviewableItems.filter((item) => item.decision === 'pending').length} pending).
                The project becomes approved for later internal opportunity work. It stays unpublished.
              </p>
              <div className="actions">
                <button className="primary" type="submit">Approve analysis</button>
              </div>
            </form>
          ) : null}
        </>
      ) : (
        <p className="notice">No analysis has been generated yet.</p>
      )}

      <h2>Attached request drafts</h2>
      {view.drafts.length === 0 ? (
        <p className="notice">No request drafts are attached.</p>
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
            <label htmlFor="draft-id">Attach an unpublished request draft</label>
            <select id="draft-id" name="draftId" required defaultValue="">
              <option value="" disabled>Choose a draft</option>
              {view.unassignedDrafts.map((draft) => (
                <option key={draft.id} value={draft.id}>{draft.customerObjective}</option>
              ))}
            </select>
          </div>
          <div className="actions">
            <button className="primary" type="submit">Attach draft</button>
          </div>
        </form>
      ) : null}
      <p><a href="/projects">Back to projects</a></p>
    </AuthShell>
  );
}
