import { goldenScenarios } from './scenarios';
import type { GoldenScenario, GoldenScenarioResult, GoldenSuiteResult } from './types';

export async function runGoldenScenario(scenario: GoldenScenario): Promise<GoldenScenarioResult> {
  const started = Date.now();
  try {
    const checks = await scenario.run();
    return {
      scenarioId: scenario.id,
      title: scenario.title,
      passed: checks.every((check) => check.pass),
      checks,
      durationMs: Date.now() - started
    };
  } catch (error) {
    return {
      scenarioId: scenario.id,
      title: scenario.title,
      passed: false,
      checks: [{
        id: 'uncaught_error',
        pass: false,
        detail: error instanceof Error ? error.message : 'Unknown golden scenario failure.'
      }],
      durationMs: Date.now() - started
    };
  }
}

/**
 * Deterministic-dev golden suite for Blinkera AI workflows.
 * Live OpenAI/NLP adapters are intentionally out of scope for this harness —
 * they remain labeled fallbacks in production code paths.
 */
export async function runGoldenSuite(options?: {
  scenarioIds?: string[];
}): Promise<GoldenSuiteResult> {
  const selected = options?.scenarioIds?.length
    ? goldenScenarios.filter((scenario) => options.scenarioIds!.includes(scenario.id))
    : goldenScenarios;

  const scenarios: GoldenScenarioResult[] = [];
  for (const scenario of selected) {
    scenarios.push(await runGoldenScenario(scenario));
  }

  const passedCount = scenarios.filter((row) => row.passed).length;
  const failedCount = scenarios.length - passedCount;

  return {
    suiteId: 'blinkera-ai-golden.v1',
    adapter: 'deterministic_dev',
    passed: failedCount === 0,
    scenarioCount: scenarios.length,
    passedCount,
    failedCount,
    scenarios,
    honesty: 'Golden suite validates labeled deterministic AI behavior and honesty constraints. It is not a live-model quality score and does not claim production LLM accuracy.',
    ranAt: new Date().toISOString()
  };
}

export function formatGoldenSuiteSummary(result: GoldenSuiteResult): string {
  const lines = [
    `${result.suiteId} · ${result.passed ? 'PASS' : 'FAIL'} · ${result.passedCount}/${result.scenarioCount} scenarios`,
    result.honesty
  ];
  for (const scenario of result.scenarios) {
    lines.push(`${scenario.passed ? '✓' : '✗'} ${scenario.scenarioId} (${scenario.durationMs}ms)`);
    for (const check of scenario.checks.filter((row) => !row.pass)) {
      lines.push(`  - ${check.id}: ${check.detail}`);
    }
  }
  return lines.join('\n');
}
