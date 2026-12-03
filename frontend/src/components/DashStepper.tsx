export type DashStep = {
  id: string;
  label: string;
  state: 'done' | 'current' | 'upcoming';
};

export function DashStepper({ steps }: { steps: DashStep[] }) {
  return (
    <ol className="dash-stepper" aria-label="Progress">
      {steps.map((step, index) => (
        <li
          key={step.id}
          className={`dash-stepper-item is-${step.state}`}
          aria-current={step.state === 'current' ? 'step' : undefined}
        >
          <span className="dash-stepper-index" aria-hidden>
            {step.state === 'done' ? '✓' : index + 1}
          </span>
          <span className="dash-stepper-label">{step.label}</span>
        </li>
      ))}
    </ol>
  );
}
