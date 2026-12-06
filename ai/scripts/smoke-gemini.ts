/**
 * Real Gemini inference smoke for Blinkera workflows.
 * Never prints API keys. Exit 0 only when live Gemini adapter succeeds.
 */
import { generateBusinessBlueprint } from '../src/blueprint.ts';
import { checkAiProviderHealth } from '../src/health.ts';
import { runDiscoveryTurn } from '../src/discovery.ts';
import { buildOpsReviewPackage } from '../src/ops-review.ts';
import { analyzeProjectRequest } from '../src/project-analysis.ts';
import { createMemoryAiUsageRecorder } from '../src/usage.ts';
import { loadRootEnv } from './load-root-env.ts';

type CaseResult = {
  workflow: string;
  ok: boolean;
  adapter: string | null;
  provider: string | null;
  model: string | null;
  promptVersion: string | null;
  latencyMs: number | null;
  inputTokens: number | null;
  outputTokens: number | null;
  estimatedCostUsd: string | null;
  error: string | null;
};

function usageFor(usage: ReturnType<typeof createMemoryAiUsageRecorder>, requestType: string) {
  return [...usage.entries].reverse().find((row) => row.requestType === requestType) ?? null;
}

async function main() {
  const environment = loadRootEnv();
  if (environment.BLINKERA_AI_PROVIDER !== 'gemini') {
    console.error('BLINKERA_AI_PROVIDER must be gemini for this smoke.');
    process.exitCode = 1;
    return;
  }
  if (!environment.GEMINI_API_KEY) {
    console.error('GEMINI_API_KEY is missing on the server env.');
    process.exitCode = 1;
    return;
  }

  const health = await checkAiProviderHealth(environment);
  console.log(JSON.stringify({ phase: 'health', ...health }, null, 2));
  if (!health.ok) {
    process.exitCode = 1;
    return;
  }

  const cases: CaseResult[] = [];

  // English incomplete idea
  {
    const usage = createMemoryAiUsageRecorder();
    const started = Date.now();
    const result = await analyzeProjectRequest(
      {
        name: 'Cairo coffee concept',
        objective: 'Maybe a coffee thing near Zamalek, not sure about seating or license',
        budget: '',
        deadline: ''
      },
      { environment, usage }
    );
    const row = usageFor(usage, 'project_analysis');
    cases.push({
      workflow: 'project_analysis_en_incomplete',
      ok: result.status === 'ok' && result.usedProvider === 'gemini',
      adapter: result.status === 'ok' ? result.analysis.adapter : null,
      provider: result.status === 'ok' ? result.usedProvider : result.requestedProvider,
      model: row?.model ?? null,
      promptVersion: row?.promptVersion ?? null,
      latencyMs: row?.durationMs ?? (Date.now() - started),
      inputTokens: row?.inputTokens ?? null,
      outputTokens: row?.outputTokens ?? null,
      estimatedCostUsd: row?.estimatedCostUsd ?? null,
      error: result.status === 'unavailable' ? result.reason : null
    });
  }

  // Arabic + mixed discovery
  {
    const usage = createMemoryAiUsageRecorder();
    const result = await runDiscoveryTurn(
      {
        idea: 'عايز أفتح specialty coffee في التجمع مع delivery focus, budget around 500k EGP',
        answers: []
      },
      { environment, usage }
    );
    const row = usageFor(usage, 'business_discovery_turn');
    cases.push({
      workflow: 'business_discovery_ar_mixed',
      ok: result.adapter === 'gemini' && !result.fallbackReason,
      adapter: result.adapter,
      provider: result.requestedProvider,
      model: row?.model ?? null,
      promptVersion: result.promptVersion,
      latencyMs: row?.durationMs ?? null,
      inputTokens: row?.inputTokens ?? null,
      outputTokens: row?.outputTokens ?? null,
      estimatedCostUsd: row?.estimatedCostUsd ?? null,
      error: result.fallbackReason
    });
  }

  // Contradiction / incomplete answers → blueprint
  {
    const usage = createMemoryAiUsageRecorder();
    const result = await generateBusinessBlueprint(
      {
        idea: 'Import cosmetics and also manufacture them locally with zero inventory',
        answers: [
          {
            dimension: 'location',
            questionId: 'location_primary',
            question: 'Where will this operate?',
            answer: 'Online only / also need a factory in Alexandria',
            skipped: false,
            source: 'customer_confirmed'
          },
          {
            dimension: 'constraints',
            questionId: 'constraints_inventory',
            question: 'What inventory constraints matter?',
            answer: 'Zero inventory while manufacturing locally',
            skipped: false,
            source: 'customer_confirmed'
          }
        ]
      },
      { environment, usage }
    );
    const row = usageFor(usage, 'business_blueprint_generate');
    cases.push({
      workflow: 'business_blueprint_contradiction',
      ok: result.adapter === 'gemini' && !result.fallbackReason,
      adapter: result.adapter,
      provider: result.requestedProvider,
      model: row?.model ?? null,
      promptVersion: result.promptVersion,
      latencyMs: row?.durationMs ?? null,
      inputTokens: row?.inputTokens ?? null,
      outputTokens: row?.outputTokens ?? null,
      estimatedCostUsd: row?.estimatedCostUsd ?? null,
      error: result.fallbackReason
    });
  }

  // Ops review
  {
    const usage = createMemoryAiUsageRecorder();
    const result = await buildOpsReviewPackage(
      {
        name: 'Restaurant fit-out RFP',
        objective: 'Need kitchen equipment and fit-out for 80-seat restaurant in New Cairo',
        budget: 'EGP 2,000,000 but also said under 800k earlier',
        deadline: 'ASAP / maybe Q3',
        analysisSummary: 'Incomplete location permits and contradictory budget notes.',
        requirementTitles: ['Commercial kitchen equipment', 'Interior fit-out']
      },
      { environment, usage }
    );
    const row = usageFor(usage, 'ops_review_package');
    cases.push({
      workflow: 'ops_review_package',
      ok: result.adapter === 'gemini' && !result.fallbackReason,
      adapter: result.adapter,
      provider: result.requestedProvider,
      model: row?.model ?? null,
      promptVersion: result.promptVersion,
      latencyMs: row?.durationMs ?? null,
      inputTokens: row?.inputTokens ?? null,
      outputTokens: row?.outputTokens ?? null,
      estimatedCostUsd: row?.estimatedCostUsd ?? null,
      error: result.fallbackReason
    });
  }

  const failed = cases.filter((row) => !row.ok);
  console.log(JSON.stringify({
    phase: 'workflows',
    provider: 'gemini',
    model: health.model,
    passed: cases.length - failed.length,
    failed: failed.length,
    cases
  }, null, 2));

  if (failed.length > 0) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
