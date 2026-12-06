import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from 'dotenv';
import { buildDeterministicProjectAnalysis } from '@blinkera/domain/project-analysis';
import { analyzeProjectRequest } from '../../src/project-analysis';
import { createMemoryAiUsageRecorder } from '../../src/usage';
import { batch01Scenarios } from './batch-01-scenarios';
import { batch02Scenarios } from './batch-02-scenarios';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, '../../..');
for (const relative of ['.env', 'frontend/.env', 'frontend/.env.local']) {
  config({ path: resolve(repoRoot, relative), override: false });
}

const batchId = process.env.BLINKERA_EVOLUTION_BATCH ?? '01';
const scenarios = batchId === '02' ? batch02Scenarios : batch01Scenarios;
const forceDeterministic = process.env.BLINKERA_EVOLUTION_DETERMINISTIC === '1';

type ScenarioResult = {
  id: string;
  title: string;
  language: string;
  complexity: string;
  industry: string;
  status: 'passed' | 'failed' | 'blocked' | 'partial';
  usedProvider: string | null;
  requestedProvider: string | null;
  fallbackReason: string | null;
  suggestedCategorySlug: string | null;
  requirementSlugs: string[];
  expectedHits: string[];
  expectedMisses: string[];
  completenessScore: number | null;
  latencyMs: number;
  issues: string[];
};

function evaluateHints(actual: string[], expected: string[]): { hits: string[]; misses: string[] } {
  const set = new Set(actual.filter(Boolean));
  const hits = expected.filter((slug) => set.has(slug));
  const misses = expected.filter((slug) => !set.has(slug));
  return { hits, misses };
}

async function main() {
  const runId = `run-${new Date().toISOString().slice(0, 10)}-evolution-batch-${batchId}`;
  const outDir = resolve(repoRoot, 'run-artifacts', runId);
  await mkdir(outDir, { recursive: true });

  const results: ScenarioResult[] = [];
  let liveOk = 0;
  let fallbackOk = 0;
  let failed = 0;
  let liveProviderDisabled = forceDeterministic;
  let liveDisableReason: string | null = forceDeterministic
    ? 'BLINKERA_EVOLUTION_DETERMINISTIC=1'
    : null;

  for (const scenario of scenarios) {
    const started = Date.now();
    const usage = createMemoryAiUsageRecorder();
    const issues: string[] = [];
    try {
      const environment = liveProviderDisabled
        ? { ...process.env, BLINKERA_AI_PROVIDER: 'deterministic_dev' }
        : process.env;
      const resolved = await analyzeProjectRequest({
        name: scenario.name,
        objective: scenario.objective,
        budget: scenario.budget,
        deadline: scenario.deadline,
        locale: scenario.language === 'ar' ? 'ar' : 'en'
      }, { usage, environment });

      if (
        !liveProviderDisabled
        && resolved.status === 'ok'
        && resolved.fallbackReason
        && /quota|429|fetch failed|rate limit|timeout|live analysis failed/i.test(resolved.fallbackReason)
      ) {
        liveProviderDisabled = true;
        liveDisableReason = resolved.fallbackReason;
        issues.push(`Live provider disabled for remaining scenarios: ${resolved.fallbackReason}`);
      }

      const deterministic = buildDeterministicProjectAnalysis({
        name: scenario.name,
        objective: scenario.objective,
        budget: scenario.budget,
        deadline: scenario.deadline,
        locale: scenario.language === 'ar' ? 'ar' : 'en'
      });

      if (resolved.status !== 'ok') {
        failed += 1;
        results.push({
          id: scenario.id,
          title: scenario.title,
          language: scenario.language,
          complexity: scenario.complexity,
          industry: scenario.industry,
          status: 'blocked',
          usedProvider: null,
          requestedProvider: resolved.requestedProvider,
          fallbackReason: resolved.reason,
          suggestedCategorySlug: null,
          requirementSlugs: [],
          expectedHits: [],
          expectedMisses: scenario.expectedCategoryHints,
          completenessScore: null,
          latencyMs: Date.now() - started,
          issues: [resolved.reason]
        });
        continue;
      }

      const requirementSlugs = [
        resolved.analysis.suggestedCategorySlug,
        ...resolved.analysis.suggestedRequirements.map((row) => row.categorySlug)
      ].filter((slug): slug is string => Boolean(slug));

      const { hits, misses } = evaluateHints(requirementSlugs, scenario.expectedCategoryHints);
      if (misses.length > 0) {
        issues.push(`Missing expected categories: ${misses.join(', ')}`);
      }
      if (resolved.fallbackReason) {
        issues.push(resolved.fallbackReason);
      }
      if (
        resolved.usedProvider === 'deterministic_dev'
        && deterministic.suggestedCategorySlug !== resolved.analysis.suggestedCategorySlug
      ) {
        issues.push('Live path and deterministic path disagreed on top category.');
      }

      const status =
        misses.length === 0
          ? (resolved.fallbackReason ? 'partial' : 'passed')
          : (hits.length > 0 ? 'partial' : 'failed');

      if (resolved.usedProvider !== 'deterministic_dev' && !resolved.fallbackReason) {
        liveOk += 1;
      } else {
        fallbackOk += 1;
      }
      if (status === 'failed') {
        failed += 1;
      }

      results.push({
        id: scenario.id,
        title: scenario.title,
        language: scenario.language,
        complexity: scenario.complexity,
        industry: scenario.industry,
        status,
        usedProvider: resolved.usedProvider,
        requestedProvider: resolved.requestedProvider,
        fallbackReason: resolved.fallbackReason,
        suggestedCategorySlug: resolved.analysis.suggestedCategorySlug,
        requirementSlugs: [...new Set(requirementSlugs)],
        expectedHits: hits,
        expectedMisses: misses,
        completenessScore: resolved.analysis.completenessScore,
        latencyMs: Date.now() - started,
        issues
      });
    } catch (error) {
      failed += 1;
      results.push({
        id: scenario.id,
        title: scenario.title,
        language: scenario.language,
        complexity: scenario.complexity,
        industry: scenario.industry,
        status: 'failed',
        usedProvider: null,
        requestedProvider: process.env.BLINKERA_AI_PROVIDER ?? null,
        fallbackReason: null,
        suggestedCategorySlug: null,
        requirementSlugs: [],
        expectedHits: [],
        expectedMisses: scenario.expectedCategoryHints,
        completenessScore: null,
        latencyMs: Date.now() - started,
        issues: [error instanceof Error ? error.message : 'unknown_error']
      });
    }
  }

  const summary = {
    runId,
    batchId,
    completedAt: new Date().toISOString(),
    requestedProvider: process.env.BLINKERA_AI_PROVIDER ?? 'deterministic_dev',
    geminiModel: process.env.GEMINI_MODEL ?? null,
    totals: {
      planned: scenarios.length,
      executed: results.length,
      passed: results.filter((row) => row.status === 'passed').length,
      partial: results.filter((row) => row.status === 'partial').length,
      failed: results.filter((row) => row.status === 'failed').length,
      blocked: results.filter((row) => row.status === 'blocked').length,
      liveInferenceOk: liveOk,
      labeledFallbackOk: fallbackOk,
      hardFailures: failed
    },
    categoryMissFrequency: Object.fromEntries(
      Object.entries(
        results
          .flatMap((row) => row.expectedMisses)
          .reduce<Record<string, number>>((acc, slug) => {
            acc[slug] = (acc[slug] ?? 0) + 1;
            return acc;
          }, {})
      ).sort((left, right) => right[1] - left[1])
    ),
    nextTask: 'Fix highest-frequency category/matching misses, then run batch 02'
  };

  const manifest = {
    runId,
    phase: 'batch-execution',
    currentBatch: Number(batchId),
    scenarioIds: scenarios.map((row) => row.id),
    completedScenarios: results.filter((row) => row.status === 'passed' || row.status === 'partial').map((row) => row.id),
    failedScenarios: results.filter((row) => row.status === 'failed').map((row) => row.id),
    blockedScenarios: results.filter((row) => row.status === 'blocked').map((row) => row.id),
    discoveredDefects: results.flatMap((row) => row.issues.map((issue) => ({ scenarioId: row.id, issue }))),
    aiModel: process.env.GEMINI_MODEL ?? process.env.BLINKERA_AI_MODEL ?? null,
    tokenUsage: usageSnapshot(results),
    nextTask: summary.nextTask,
    lastCheckpoint: new Date().toISOString()
  };

  await writeFile(resolve(outDir, 'batch-results.json'), JSON.stringify({ summary, results }, null, 2));
  await writeFile(resolve(outDir, 'run-manifest.json'), JSON.stringify(manifest, null, 2));
  console.log(JSON.stringify(summary, null, 2));
}

function usageSnapshot(results: ScenarioResult[]) {
  return {
    scenarioCount: results.length,
    avgLatencyMs: Math.round(
      results.reduce((sum, row) => sum + row.latencyMs, 0) / Math.max(1, results.length)
    ),
    providers: [...new Set(results.map((row) => row.usedProvider).filter(Boolean))]
  };
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
