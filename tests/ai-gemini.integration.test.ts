/**
 * REAL Gemini inference tests.
 * Skipped unless GEMINI_API_KEY is set and BLINKERA_RUN_GEMINI_LIVE=1.
 * Never prints credentials.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { runDiscoveryTurn } from '../ai/src/discovery';
import { checkAiProviderHealth } from '../ai/src/health';
import { analyzeProjectRequest } from '../ai/src/project-analysis';
import { draftProviderProposal } from '../ai/src/proposal-draft';
import { createMemoryAiUsageRecorder } from '../ai/src/usage';

function loadRootEnv(): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = { ...process.env };
  try {
    for (const line of readFileSync(resolve(process.cwd(), '.env'), 'utf8').split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      let value = trimmed.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"'))
        || (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      out[key] = value;
    }
  } catch {
    // ignore
  }
  return out;
}

const environment = loadRootEnv();
const runLive = environment.BLINKERA_RUN_GEMINI_LIVE === '1' && Boolean(environment.GEMINI_API_KEY);
const liveEnv = {
  ...environment,
  BLINKERA_AI_PROVIDER: 'gemini',
  GEMINI_MODEL: environment.GEMINI_MODEL || 'gemini-3.8-flash'
};

describe.skipIf(!runLive)('Gemini live integration (REAL inference)', () => {
  it('passes provider health with real Gemini inference', async () => {
    const health = await checkAiProviderHealth(liveEnv);
    expect(health.provider).toBe('gemini');
    expect(health.ok).toBe(true);
    expect(health.model).toBeTruthy();
    expect(health.latencyMs).toBeTypeOf('number');
  }, 60_000);

  it('runs English incomplete project analysis on Gemini', async () => {
    const usage = createMemoryAiUsageRecorder();
    const result = await analyzeProjectRequest(
      {
        name: 'Ambiguous cafe',
        objective: 'Thinking about coffee somewhere in Cairo, details unclear',
        budget: '',
        deadline: ''
      },
      { environment: liveEnv, usage }
    );
    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.usedProvider).toBe('gemini');
    expect(result.analysis.adapter).toBe('gemini');
    expect(result.fallbackReason).toBeNull();
    expect(usage.entries[0]?.success).toBe(true);
    expect(usage.entries[0]?.provider).toBe('gemini');
  }, 90_000);

  it('runs Arabic/mixed discovery turn on Gemini', async () => {
    const usage = createMemoryAiUsageRecorder();
    const result = await runDiscoveryTurn(
      {
        idea: 'محتاج مورد زيوت تجميل private label في مصر with export option',
        answers: []
      },
      { environment: liveEnv, usage }
    );
    expect(result.adapter).toBe('gemini');
    expect(result.fallbackReason).toBeNull();
    expect(result.nextQuestion || result.stopReason).toBeTruthy();
    expect(usage.entries.at(-1)?.provider).toBe('gemini');
  }, 90_000);

  it('drafts provider assistance JSON on Gemini without claiming deterministic success', async () => {
    const usage = createMemoryAiUsageRecorder();
    const result = await draftProviderProposal(
      {
        opportunityTitle: 'Commercial kitchen equipment',
        publicBrief: 'Supply stainless kitchen line for 80-seat restaurant; incomplete power specs.',
        categorySlug: 'food-beverage-equipment',
        providerDisplayName: 'Nile Kitchen Supply',
        providerServiceArea: 'Greater Cairo',
        providerCapabilities: ['kitchen equipment', 'installation'],
        projectBudgetNote: 'Buyer mentioned EGP 2M then 800k — clarify before quoting.'
      },
      { environment: liveEnv, usage }
    );
    expect(result.adapter).toBe('gemini');
    expect(result.fallbackReason).toBeNull();
    expect(result.honesty.length).toBeGreaterThan(8);
  }, 90_000);
});

describe('Gemini live integration gate (mocked)', () => {
  it('documents that real tests require BLINKERA_RUN_GEMINI_LIVE=1', () => {
    if (!runLive) {
      expect(runLive).toBe(false);
    } else {
      expect(Boolean(environment.GEMINI_API_KEY)).toBe(true);
    }
  });
});
