'use client';

import type { ComponentType, SVGProps } from 'react';
import {
  ExclamationTriangleIcon,
  LightBulbIcon,
  QuestionMarkCircleIcon,
  SparklesIcon
} from '@heroicons/react/24/outline';
import { ExpandableText } from './ExpandableText';
import { splitLabeledContent } from './analysis-display';

type HeroIcon = ComponentType<SVGProps<SVGSVGElement>>;

const KIND_ICONS: Record<string, HeroIcon> = {
  suggested: LightBulbIcon,
  missing: QuestionMarkCircleIcon,
  question: QuestionMarkCircleIcon,
  risk: ExclamationTriangleIcon,
  confirmed: SparklesIcon
};

export function ReviewItem({
  kind,
  kindLabel,
  decisionLabel,
  decision,
  content,
  expandLabel,
  collapseLabel,
  actions
}: {
  kind: string;
  kindLabel: string;
  decisionLabel: string;
  decision: string;
  content: string;
  expandLabel: string;
  collapseLabel: string;
  actions?: React.ReactNode;
}) {
  const Icon = KIND_ICONS[kind] ?? LightBulbIcon;
  const split = splitLabeledContent(content);
  const title = split?.label ?? kindLabel;
  const body = split?.value ?? content;

  return (
    <li className={`pw-review-item kind-${decision} type-${kind}`}>
      <div className="pw-review-rail" aria-hidden>
        <span className="pw-review-icon">
          <Icon />
        </span>
      </div>
      <div className="pw-review-main">
        <div className="pw-review-head">
          <div className="pw-review-titles">
            <span className={`pw-chip is-${kind}`}>{kindLabel}</span>
            <h3 className="pw-review-title">{title}</h3>
          </div>
          <span className={`analysis-decision is-${decision}`}>{decisionLabel}</span>
        </div>
        <ExpandableText
          text={body}
          limit={110}
          expandLabel={expandLabel}
          collapseLabel={collapseLabel}
          className="pw-review-body"
        />
        {actions ? <div className="pw-review-actions">{actions}</div> : null}
      </div>
    </li>
  );
}
