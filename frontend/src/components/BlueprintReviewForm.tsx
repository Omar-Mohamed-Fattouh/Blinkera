import type { BusinessBlueprint, BlueprintField } from '@blinkera/domain/business-blueprint';
import { Link } from '@/i18n/navigation';
import {
  approveBlueprintAction,
  reviseBlueprintOverviewAction,
  reviseBlueprintRequirementsAction
} from '@/lib/server/discovery-actions';

type Labels = {
  overview: string;
  budget: string;
  product: string;
  execution: string;
  risks: string;
  nextSteps: string;
  idea: string;
  objective: string;
  model: string;
  market: string;
  outcome: string;
  location: string;
  experience: string;
  constraints: string;
  offerWhat: string;
  offerQuantity: string;
  offerQuality: string;
  makeOrBuy: string;
  saveOverview: string;
  confirmed: string;
  assumption: string;
  missing: string;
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
  blockers: string;
  missingInfo: string;
  dependsOn: string;
};

function provenanceTone(field: BlueprintField): 'confirmed' | 'assumption' | 'missing' {
  if (!field.value.trim() || field.value === 'Unknown' || field.source === 'UNKNOWN') {
    return 'missing';
  }
  if (field.source === 'CUSTOMER_CONFIRMED' || field.verified) {
    return 'confirmed';
  }
  if (field.assumption || field.source === 'AI_SUGGESTED' || field.source === 'AI_INFERRED' || field.source === 'NEEDS_CONFIRMATION') {
    return 'assumption';
  }
  return 'assumption';
}

function ProvenancePill({
  field,
  labels
}: {
  field: BlueprintField;
  labels: Pick<Labels, 'confirmed' | 'assumption' | 'missing' | 'sourceLabel'>;
}) {
  const tone = provenanceTone(field);
  const text = tone === 'confirmed'
    ? labels.confirmed
    : tone === 'missing'
      ? labels.missing
      : labels.assumption;
  return (
    <span className={`blueprint-provenance is-${tone}`} title={`${labels.sourceLabel}: ${field.source}`}>
      {text}
    </span>
  );
}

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
  const pendingRequired = blueprint.operationalNeeds.filter(
    (need) => need.decision === 'pending' && need.requiredness === 'required'
  );
  const unknowns = blueprint.completeness.criticalUnknowns;

  return (
    <div className="stack-lg blueprint-review">
      {!approved && (pendingRequired.length > 0 || unknowns.length > 0) ? (
        <section className="blueprint-blockers">
          <h2>{labels.blockers}</h2>
          {pendingRequired.length > 0 ? (
            <p className="notice">{labels.reviewHint}</p>
          ) : null}
          {unknowns.length > 0 ? (
            <ul className="summary-list">
              {unknowns.map((item) => (
                <li key={item}>
                  <span className="blueprint-provenance is-missing">{labels.missingInfo}</span>
                  {' '}
                  {item}
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      <section className="blueprint-section">
        <h2>{labels.overview}</h2>
        <form action={reviseBlueprintOverviewAction} className="stack-md">
          <input type="hidden" name="sessionId" value={sessionId} />
          <p className="muted">
            {labels.idea}: {blueprint.overview.idea.value}{' '}
            <ProvenancePill field={blueprint.overview.idea} labels={labels} />
          </p>
          <label className="blueprint-field">
            <span>
              {labels.objective}
              <ProvenancePill field={blueprint.overview.objective} labels={labels} />
            </span>
            <textarea name="objective" defaultValue={blueprint.overview.objective.value} rows={2} disabled={approved} />
          </label>
          <label className="blueprint-field">
            <span>
              {labels.model}
              <ProvenancePill field={blueprint.overview.businessModel} labels={labels} />
            </span>
            <textarea name="businessModel" defaultValue={blueprint.overview.businessModel.value} rows={2} disabled={approved} />
          </label>
          <label className="blueprint-field">
            <span>
              {labels.market}
              <ProvenancePill field={blueprint.overview.targetMarket} labels={labels} />
            </span>
            <textarea name="targetMarket" defaultValue={blueprint.overview.targetMarket.value} rows={2} disabled={approved} />
          </label>
          <label className="blueprint-field">
            <span>
              {labels.outcome}
              <ProvenancePill field={blueprint.overview.intendedOutcome} labels={labels} />
            </span>
            <textarea name="intendedOutcome" defaultValue={blueprint.overview.intendedOutcome.value} rows={2} disabled={approved} />
          </label>
          {!approved ? (
            <button type="submit" className="button ghost">{labels.saveOverview}</button>
          ) : null}
        </form>
      </section>

      <section className="blueprint-section">
        <h2>{labels.budget}</h2>
        <form action={reviseBlueprintOverviewAction} className="stack-md">
          <input type="hidden" name="sessionId" value={sessionId} />
          <label className="blueprint-field">
            <span>
              {labels.budget}
              <ProvenancePill field={blueprint.customerContext.budget} labels={labels} />
            </span>
            <input name="budget" defaultValue={blueprint.customerContext.budget.value} disabled={approved} />
          </label>
          <label className="blueprint-field">
            <span>
              {labels.location}
              <ProvenancePill field={blueprint.customerContext.location} labels={labels} />
            </span>
            <input name="location" defaultValue={blueprint.customerContext.location.value} disabled={approved} />
          </label>
          <label className="blueprint-field">
            <span>
              {labels.experience}
              <ProvenancePill field={blueprint.customerContext.experience} labels={labels} />
            </span>
            <input name="experience" defaultValue={blueprint.customerContext.experience.value} disabled={approved} />
          </label>
          <label className="blueprint-field">
            <span>
              {labels.constraints}
              <ProvenancePill field={blueprint.customerContext.constraints} labels={labels} />
            </span>
            <textarea name="constraints" defaultValue={blueprint.customerContext.constraints.value} rows={2} disabled={approved} />
          </label>
          <p className="notice">{blueprint.financialNotes.disclaimer}</p>
          {!approved ? (
            <button type="submit" className="button ghost">{labels.saveOverview}</button>
          ) : null}
        </form>
      </section>

      <section className="blueprint-section">
        <h2>{labels.product}</h2>
        <form action={reviseBlueprintOverviewAction} className="stack-md">
          <input type="hidden" name="sessionId" value={sessionId} />
          <label className="blueprint-field">
            <span>
              {labels.offerWhat}
              <ProvenancePill field={blueprint.offer.what} labels={labels} />
            </span>
            <textarea name="offerWhat" defaultValue={blueprint.offer.what.value} rows={2} disabled={approved} />
          </label>
          <label className="blueprint-field">
            <span>
              {labels.offerQuantity}
              <ProvenancePill field={blueprint.offer.quantity} labels={labels} />
            </span>
            <input name="offerQuantity" defaultValue={blueprint.offer.quantity.value} disabled={approved} />
          </label>
          <label className="blueprint-field">
            <span>
              {labels.offerQuality}
              <ProvenancePill field={blueprint.offer.quality} labels={labels} />
            </span>
            <input name="offerQuality" defaultValue={blueprint.offer.quality.value} disabled={approved} />
          </label>
          <label className="blueprint-field">
            <span>
              {labels.makeOrBuy}
              <ProvenancePill field={blueprint.offer.makeOrBuy} labels={labels} />
            </span>
            <input name="makeOrBuy" defaultValue={blueprint.offer.makeOrBuy.value} disabled={approved} />
          </label>
          {!approved ? (
            <button type="submit" className="button ghost">{labels.saveOverview}</button>
          ) : null}
        </form>
      </section>

      <section className="blueprint-section">
        <h2>{labels.execution}</h2>
        <h3>{labels.requirements}</h3>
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
              {need.missingInformation ? (
                <p className="muted">
                  <span className="blueprint-provenance is-missing">{labels.missingInfo}</span>
                  {' '}
                  {need.missingInformation}
                </p>
              ) : null}
              {need.dependsOnIds.length > 0 ? (
                <p className="muted">{labels.dependsOn}: {need.dependsOnIds.join(', ')}</p>
              ) : null}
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

        {blueprint.timelinePhases.length > 0 ? (
          <ul className="summary-list">
            {blueprint.timelinePhases.map((phase) => (
              <li key={phase.name}>
                <strong>{phase.name}</strong>
                <div>{phase.note}</div>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      <section className="blueprint-section">
        <h2>{labels.risks}</h2>
        <ul className="summary-list">
          {blueprint.risks.map((risk) => (
            <li key={`${risk.title}-${risk.detail}`}>
              <strong>{risk.title}</strong> · {risk.severity}
              <div>{risk.detail}</div>
            </li>
          ))}
        </ul>
      </section>

      <section className="blueprint-section">
        <h2>{labels.nextSteps}</h2>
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
      </section>
    </div>
  );
}
