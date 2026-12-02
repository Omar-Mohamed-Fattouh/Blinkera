import type { BusinessBlueprint } from '@blinkera/domain/business-blueprint';
import { Link } from '@/i18n/navigation';
import {
  approveBlueprintAction,
  reviseBlueprintRequirementsAction
} from '@/lib/server/discovery-actions';

type Labels = {
  requirements: string;
  requirementsHint: string;
  reviewHint: string;
  accept: string;
  reject: string;
  pending: string;
  priority: string;
  requiredness: string;
  confidence: string;
  saveDecisions: string;
  approve: string;
  approved: string;
  createProject: string;
  backDiscovery: string;
  sourceLabel: string;
};

export function BlueprintReviewForm({
  sessionId,
  blueprint,
  approved,
  labels,
  createProjectHref,
  backHref
}: {
  sessionId: string;
  blueprint: BusinessBlueprint;
  approved: boolean;
  labels: Labels;
  createProjectHref: string;
  backHref: string;
}) {
  return (
    <div className="stack-lg">
      <section>
        <h2>{labels.requirements}</h2>
        <p className="notice">{labels.requirementsHint}</p>
        {!approved ? <p className="muted">{labels.reviewHint}</p> : null}

        <form action={reviseBlueprintRequirementsAction} className="stack-md">
          <input type="hidden" name="sessionId" value={sessionId} />
          {blueprint.operationalNeeds.map((need) => (
            <fieldset key={need.id} className="card-panel" disabled={approved}>
              <legend>
                <strong>{need.title}</strong>
                {' · '}
                <span className="muted">{need.requiredness}</span>
              </legend>
              <input type="hidden" name="needId" value={need.id} />
              <p>{need.reason}</p>
              {need.categoryHint ? <p className="muted">{need.categoryHint}</p> : null}
              <p className="muted">
                {labels.confidence}: {need.confidence}% · {labels.sourceLabel}: AI_SUGGESTED
              </p>
              <div className="form-row">
                <label>
                  {labels.accept}/{labels.reject}
                  <select name={`decision_${need.id}`} defaultValue={need.decision} required={!approved}>
                    <option value="pending">{labels.pending}</option>
                    <option value="accepted">{labels.accept}</option>
                    <option value="rejected">{labels.reject}</option>
                  </select>
                </label>
                <label>
                  {labels.priority}
                  <select name={`priority_${need.id}`} defaultValue={need.priority}>
                    <option value="critical">critical</option>
                    <option value="high">high</option>
                    <option value="medium">medium</option>
                    <option value="low">low</option>
                    <option value="optional">optional</option>
                  </select>
                </label>
              </div>
            </fieldset>
          ))}

          {!approved ? (
            <div className="dash-action-buttons">
              <button type="submit" className="button ghost">{labels.saveDecisions}</button>
              <button
                type="submit"
                className="button primary"
                formAction={approveBlueprintAction}
              >
                {labels.approve}
              </button>
            </div>
          ) : (
            <p className="notice">{labels.approved}</p>
          )}
        </form>
      </section>

      <div className="dash-action-buttons">
        {approved ? (
          <Link className="button primary" href={createProjectHref}>{labels.createProject}</Link>
        ) : (
          <button type="button" className="button primary" disabled title={labels.reviewHint}>
            {labels.createProject}
          </button>
        )}
        <Link className="button ghost" href={backHref}>{labels.backDiscovery}</Link>
      </div>
    </div>
  );
}
