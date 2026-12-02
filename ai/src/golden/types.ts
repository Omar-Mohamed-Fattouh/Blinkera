export type GoldenCheck = {
  id: string;
  pass: boolean;
  detail: string;
};

export type GoldenScenarioResult = {
  scenarioId: string;
  title: string;
  passed: boolean;
  checks: GoldenCheck[];
  durationMs: number;
};

export type GoldenSuiteResult = {
  suiteId: 'blinkera-ai-golden.v1';
  adapter: 'deterministic_dev';
  passed: boolean;
  scenarioCount: number;
  passedCount: number;
  failedCount: number;
  scenarios: GoldenScenarioResult[];
  honesty: string;
  ranAt: string;
};

export type GoldenScenario = {
  id: string;
  title: string;
  run: () => Promise<GoldenCheck[]>;
};
