export type DashJourneyStep = {
  id: string;
  label: string;
  state: 'done' | 'current' | 'upcoming';
};

export function DashJourneyRail({
  title,
  steps
}: {
  title: string;
  steps: DashJourneyStep[];
}) {
  return (
    <section className="dash-journey-rail" aria-label={title}>
      <p className="dash-journey-rail-title">{title}</p>
      <ol className="dash-journey-rail-list">
        {steps.map((step) => (
          <li key={step.id} className={`dash-journey-rail-item is-${step.state}`}>
            <span className="dash-journey-rail-dot" aria-hidden />
            <span className="dash-journey-rail-label">{step.label}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
