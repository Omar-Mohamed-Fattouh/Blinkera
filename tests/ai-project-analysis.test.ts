import { describe, expect, it } from 'vitest';
import { analyzeProjectRequest } from '../ai/src/project-analysis';
import { createMemoryAiUsageRecorder } from '../ai/src/usage';

describe('analyzeProjectRequest', () => {
  it('uses deterministic_dev by default and records usage', async () => {
    const usage = createMemoryAiUsageRecorder();
    const result = await analyzeProjectRequest(
      {
        name: 'Export cartons',
        objective: 'Need printed export cartons for food packaging.',
        budget: 'EGP 40,000',
        deadline: 'June'
      },
      { usage, environment: {} }
    );

    expect(result.status).toBe('ok');
    if (result.status !== 'ok') {
      return;
    }
    expect(result.usedProvider).toBe('deterministic_dev');
    expect(result.analysis.adapter).toBe('deterministic_dev');
    expect(result.analysis.summary).toContain('not a live AI model');
    expect(usage.entries).toHaveLength(1);
    expect(usage.entries[0]?.success).toBe(true);
  });

  it('falls back to deterministic when python_nlp is requested without service URL', async () => {
    const result = await analyzeProjectRequest(
      {
        name: 'Private label tees',
        objective: 'Cotton t-shirt manufacturing partner in Egypt for 5000 units',
        budget: 'EGP 400,000',
        deadline: '8 weeks'
      },
      { environment: { BLINKERA_AI_PROVIDER: 'python_nlp' } }
    );

    expect(result.status).toBe('ok');
    if (result.status !== 'ok') {
      return;
    }
    expect(result.requestedProvider).toBe('python_nlp');
    expect(result.usedProvider).toBe('deterministic_dev');
    expect(result.fallbackReason).toContain('BLINKERA_NLP_URL');
  });

  it('falls back to deterministic when openai is requested without credentials', async () => {
    const result = await analyzeProjectRequest(
      {
        name: 'Metal parts',
        objective: 'CNC machining of stainless brackets',
        budget: '',
        deadline: ''
      },
      { environment: { BLINKERA_AI_PROVIDER: 'openai' } }
    );

    expect(result.status).toBe('ok');
    if (result.status !== 'ok') {
      return;
    }
    expect(result.requestedProvider).toBe('openai');
    expect(result.usedProvider).toBe('deterministic_dev');
    expect(result.fallbackReason).toContain('OPENAI_API_KEY');
  });

  it('refuses to fabricate live openai output when a key is present but the adapter is unwired', async () => {
    const result = await analyzeProjectRequest(
      {
        name: 'Metal parts',
        objective: 'CNC machining of stainless brackets',
        budget: 'EGP 10,000',
        deadline: 'Q3'
      },
      {
        environment: {
          BLINKERA_AI_PROVIDER: 'openai',
          OPENAI_API_KEY: 'sk-test-not-a-real-key-for-boundary-check'
        }
      }
    );

    expect(result.status).toBe('unavailable');
    if (result.status !== 'unavailable') {
      return;
    }
    expect(result.reason).toMatch(/failed|no AI output was accepted/i);
  });
});
