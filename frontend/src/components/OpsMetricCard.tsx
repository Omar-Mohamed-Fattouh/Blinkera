import type { ComponentType, ReactNode, SVGProps } from 'react';

type HeroIcon = ComponentType<SVGProps<SVGSVGElement>>;

export type OpsMetricTone = 'accent' | 'warn' | 'info' | 'violet' | 'rose' | 'slate';

export function OpsMetricCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'accent',
  children
}: {
  label: string;
  value?: ReactNode;
  hint?: ReactNode;
  icon: HeroIcon;
  tone?: OpsMetricTone;
  children?: ReactNode;
}) {
  return (
    <article className={`dash-metric-card is-${tone}`}>
      <div className="dash-metric-top">
        <span className="dash-metric-icon" aria-hidden>
          <Icon />
        </span>
        <p className="dash-metric-label">{label}</p>
      </div>
      {value != null ? <div className="dash-metric-value-slot">{value}</div> : null}
      {children}
      {hint != null ? <p className="dash-metric-hint">{hint}</p> : null}
    </article>
  );
}

export function OpsSectionHead({
  title,
  copy,
  icon: Icon,
  tone = 'accent'
}: {
  title: string;
  copy?: string;
  icon: HeroIcon;
  tone?: OpsMetricTone;
}) {
  return (
    <div className={`dash-section-head is-${tone}`}>
      <div className="dash-section-head-title">
        <span className="dash-section-icon" aria-hidden>
          <Icon />
        </span>
        <h2>{title}</h2>
      </div>
      {copy ? <p>{copy}</p> : null}
    </div>
  );
}
