import { categoryCatalog, getCategorySourcingRole } from '@blinkera/domain/categories';
import { assessRequirementPublishReadiness } from '@blinkera/domain/requirements';
import {
  cancelRequirementAction,
  createRequirementAction,
  prepareOpportunityAction,
  rejectRequirementAction,
  requestRequirementClarificationAction,
  updateRequirementAction
} from '@/lib/server/admin-actions';
import { Link } from '@/i18n/navigation';

type RequirementRow = {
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
};

type Labels = {
  requirementsHeading: string;
  prepareRequirement: string;
  openOpportunity: string;
  addRequirement: string;
  editRequirement: string;
  saveRequirement: string;
  rejectRequirement: string;
  cancelRequirement: string;
  askClarification: string;
  sendClarification: string;
  title: string;
  description: string;
  category: string;
  priority: string;
  reason: string;
  clarificationQuestion: string;
  clarificationAnswer: string;
  sourcingRole: string;
  waitingClarification: string;
  answeredClarification: string;
  readinessHeading: string;
  dependsOn: string;
};

export function OpsRequirementPanel({
  projectId,
  requirements,
  labels
}: {
  projectId: string;
  requirements: RequirementRow[];
  labels: Labels;
}) {
  return (
    <div className="ops-requirements">
      <p className="ops-analysis-kicker">{labels.requirementsHeading}</p>
      <ul className="ops-card-list">
        {requirements.map((requirement) => {
          const canPrepare = !requirement.opportunityId
            && (requirement.status === 'suggested' || requirement.status === 'approved');
          const canEdit = !requirement.opportunityId
            && requirement.status !== 'published'
            && requirement.status !== 'cancelled';
          const role = getCategorySourcingRole(requirement.categorySlug);
          const readiness = assessRequirementPublishReadiness({
            id: requirement.id,
            title: requirement.title,
            status: requirement.status,
            categorySlug: requirement.categorySlug,
            description: requirement.description,
            clarificationAnswer: requirement.clarificationAnswer,
            dependsOn: requirement.dependsOn ?? []
          });

          return (
            <li key={requirement.id} className="ops-mini-card">
              <div className="ops-work-card-head">
                <div>
                  <strong>{requirement.title}</strong>
                  <p className="ops-work-meta">
                    {requirement.priority} · {requirement.status}
                    {requirement.categorySlug ? ` · ${requirement.categorySlug}` : ''}
                    {` · ${requirement.confidence}% · ${requirement.origin}`}
                  </p>
                  <p className="ops-work-meta">{labels.sourcingRole}: {role}</p>
                  {(requirement.dependsOn?.length ?? 0) > 0 ? (
                    <p className="ops-work-meta">
                      {labels.dependsOn}:{' '}
                      {requirement.dependsOn!.map((dep) => `${dep.title} (${dep.status})`).join(', ')}
                    </p>
                  ) : null}
                </div>
                {canPrepare ? (
                  <form action={prepareOpportunityAction}>
                    <input type="hidden" name="projectId" value={projectId} />
                    <input type="hidden" name="requirementId" value={requirement.id} />
                    <button className="primary" type="submit">{labels.prepareRequirement}</button>
                  </form>
                ) : requirement.opportunityId ? (
                  <Link className="button ghost" href={`/admin/opportunities/${requirement.opportunityId}`}>
                    {labels.openOpportunity}
                  </Link>
                ) : null}
              </div>

              <p>{requirement.reason}</p>
              {requirement.description ? <p className="ops-work-meta">{requirement.description}</p> : null}

              {!readiness.ready && canPrepare ? (
                <div className="ops-readiness">
                  <strong>{labels.readinessHeading}</strong>
                  <ul>
                    {readiness.reasons.map((reason) => (
                      <li key={reason}>{reason}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {(requirement.clarificationMessages && requirement.clarificationMessages.length > 0)
                || requirement.clarificationQuestion ? (
                <div className="ops-analysis-panel">
                  <p className="ops-analysis-kicker">
                    {requirement.clarificationAnswer
                      || requirement.status === 'suggested'
                      ? labels.answeredClarification
                      : labels.waitingClarification}
                  </p>
                  {requirement.clarificationMessages && requirement.clarificationMessages.length > 0 ? (
                    <ul className="summary-list">
                      {requirement.clarificationMessages.map((message) => (
                        <li key={message.id}>
                          <strong>{message.authorKind === 'ops' ? 'Ops' : 'Buyer'}</strong>
                          <span className="muted"> · {message.createdAt}</span>
                          <div>{message.body}</div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <>
                      <p><strong>{labels.clarificationQuestion}:</strong> {requirement.clarificationQuestion}</p>
                      {requirement.clarificationAnswer ? (
                        <p><strong>{labels.clarificationAnswer}:</strong> {requirement.clarificationAnswer}</p>
                      ) : null}
                    </>
                  )}
                </div>
              ) : null}

              {canEdit ? (
                <details className="ops-req-editor">
                  <summary>{labels.editRequirement}</summary>
                  <form action={updateRequirementAction} className="ops-req-form">
                    <input type="hidden" name="requirementId" value={requirement.id} />
                    <label>
                      <span>{labels.title}</span>
                      <input name="title" defaultValue={requirement.title} required minLength={2} maxLength={160} />
                    </label>
                    <label>
                      <span>{labels.description}</span>
                      <textarea name="description" defaultValue={requirement.description} rows={3} maxLength={2000} />
                    </label>
                    <label>
                      <span>{labels.category}</span>
                      <select name="categorySlug" defaultValue={requirement.categorySlug ?? ''}>
                        <option value="">—</option>
                        {categoryCatalog.map((category) => (
                          <option key={category.slug} value={category.slug}>{category.label}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      <span>{labels.priority}</span>
                      <select name="priority" defaultValue={requirement.priority}>
                        {['critical', 'high', 'medium', 'low', 'optional'].map((priority) => (
                          <option key={priority} value={priority}>{priority}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      <span>{labels.reason}</span>
                      <textarea name="reason" defaultValue={requirement.reason} required minLength={8} maxLength={600} rows={2} />
                    </label>
                    <div className="dash-action-buttons">
                      <button className="primary" type="submit">{labels.saveRequirement}</button>
                    </div>
                  </form>
                  <form action={requestRequirementClarificationAction} className="ops-req-form">
                    <input type="hidden" name="requirementId" value={requirement.id} />
                    <label>
                      <span>{labels.askClarification}</span>
                      <textarea name="question" required minLength={12} maxLength={1000} rows={2} />
                    </label>
                    <button className="ghost" type="submit">{labels.sendClarification}</button>
                  </form>
                  <div className="dash-action-buttons">
                    <form action={rejectRequirementAction}>
                      <input type="hidden" name="requirementId" value={requirement.id} />
                      <button className="ghost" type="submit">{labels.rejectRequirement}</button>
                    </form>
                    <form action={cancelRequirementAction}>
                      <input type="hidden" name="requirementId" value={requirement.id} />
                      <button className="ghost" type="submit">{labels.cancelRequirement}</button>
                    </form>
                  </div>
                </details>
              ) : null}
            </li>
          );
        })}
      </ul>

      <details className="ops-req-editor">
        <summary>{labels.addRequirement}</summary>
        <form action={createRequirementAction} className="ops-req-form">
          <input type="hidden" name="projectId" value={projectId} />
          <label>
            <span>{labels.title}</span>
            <input name="title" required minLength={2} maxLength={160} />
          </label>
          <label>
            <span>{labels.description}</span>
            <textarea name="description" rows={3} maxLength={2000} />
          </label>
          <label>
            <span>{labels.category}</span>
            <select name="categorySlug" defaultValue="">
              <option value="">—</option>
              {categoryCatalog.map((category) => (
                <option key={category.slug} value={category.slug}>{category.label}</option>
              ))}
            </select>
          </label>
          <label>
            <span>{labels.priority}</span>
            <select name="priority" defaultValue="medium">
              {['critical', 'high', 'medium', 'low', 'optional'].map((priority) => (
                <option key={priority} value={priority}>{priority}</option>
              ))}
            </select>
          </label>
          <label>
            <span>{labels.reason}</span>
            <textarea name="reason" required minLength={8} maxLength={600} rows={2} />
          </label>
          <button className="primary" type="submit">{labels.addRequirement}</button>
        </form>
      </details>
    </div>
  );
}
