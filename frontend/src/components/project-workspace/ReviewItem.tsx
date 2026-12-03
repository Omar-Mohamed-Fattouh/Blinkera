'use client';

import { ExpandableText } from './ExpandableText';

export function ReviewItem({
  kindLabel,
  decisionLabel,
  decision,
  content,
  expandLabel,
  collapseLabel,
  actions
}: {
  kindLabel: string;
  decisionLabel: string;
  decision: string;
  content: string;
  expandLabel: string;
  collapseLabel: string;
  actions?: React.ReactNode;
}) {
  return (
    <li className={`pw-review-item kind-${decision}`}>
      <div className="pw-review-head">
        <span className="pw-chip">{kindLabel}</span>
        <span className={`analysis-decision is-${decision}`}>{decisionLabel}</span>
      </div>
      <ExpandableText
        text={content}
        limit={180}
        expandLabel={expandLabel}
        collapseLabel={collapseLabel}
        className="pw-review-body"
      />
      {actions ? <div className="pw-review-actions">{actions}</div> : null}
    </li>
  );
}
