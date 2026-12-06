'use client';

import { useState } from 'react';
import { ExpandableText } from './ExpandableText';

export function RequirementReviewCard({
  title,
  requirednessLabel,
  decisionLabel,
  decision,
  explanation,
  whyNeeded,
  missingInformation,
  dependencies,
  readinessLabel,
  readinessReady,
  detailsLabel,
  expandLabel,
  collapseLabel,
  editLabel,
  explainLabel,
  actionsEnabled,
  confirmAction,
  rejectAction,
  laterAction,
  editForm
}: {
  title: string;
  requirednessLabel: string;
  decisionLabel: string;
  decision: string;
  explanation: string;
  whyNeeded: string;
  missingInformation?: string;
  dependencies?: string[];
  readinessLabel: string;
  readinessReady: boolean;
  detailsLabel: string;
  expandLabel: string;
  collapseLabel: string;
  editLabel: string;
  explainLabel: string;
  actionsEnabled: boolean;
  confirmAction?: React.ReactNode;
  rejectAction?: React.ReactNode;
  laterAction?: React.ReactNode;
  editForm?: React.ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const [showExplain, setShowExplain] = useState(false);
  const decisionClass =
    decision === 'confirmed' ? 'accepted' : decision === 'rejected' ? 'rejected' : 'pending';

  return (
    <li className={`pw-req-review kind-${decision}`}>
      <div className="pw-req-review-head">
        <h3 className="pw-req-review-title">{title}</h3>
        <div className="pw-req-review-chips">
          <span className="pw-chip">{requirednessLabel}</span>
          <span className={`analysis-decision is-${decisionClass}`}>{decisionLabel}</span>
          <span className={`pw-chip ${readinessReady ? 'is-ok' : 'is-warn'}`}>{readinessLabel}</span>
        </div>
      </div>

      <p className="pw-req-review-summary">{explanation}</p>

      <details className="pw-req-review-details">
        <summary>{detailsLabel}</summary>
        <div className="pw-req-review-detail-body">
          {whyNeeded ? <p className="pw-body">{whyNeeded}</p> : null}
          {missingInformation ? (
            <p className="notice pw-req-missing">{missingInformation}</p>
          ) : null}
          {dependencies && dependencies.length > 0 ? (
            <ul className="pw-bullet-list">
              {dependencies.map((dep) => (
                <li key={dep}>{dep}</li>
              ))}
            </ul>
          ) : null}
          {editForm && actionsEnabled ? (
            editing ? (
              <div className="pw-req-edit">
                {editForm}
                <button className="ghost" type="button" onClick={() => setEditing(false)}>
                  {collapseLabel}
                </button>
              </div>
            ) : (
              <button className="ghost" type="button" onClick={() => setEditing(true)}>
                {editLabel}
              </button>
            )
          ) : null}
        </div>
      </details>

      {showExplain ? (
        <ExpandableText
          text={whyNeeded || explanation}
          limit={320}
          expandLabel={expandLabel}
          collapseLabel={collapseLabel}
          className="pw-req-explain"
        />
      ) : null}

      {actionsEnabled ? (
        <div className="pw-req-review-actions">
          {confirmAction}
          {rejectAction}
          {laterAction}
          <button className="ghost" type="button" onClick={() => setShowExplain((value) => !value)}>
            {explainLabel}
          </button>
        </div>
      ) : null}
    </li>
  );
}
