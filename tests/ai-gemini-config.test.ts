import { describe, expect, it } from 'vitest';
import { readAiEnvironment, sanitizeAiErrorMessage } from '../ai/src/config';
import { analyzeProjectRequest } from '../ai/src/project-analysis';

describe('Gemini config (mocked / offline)', () => {
  it('selects GEMINI_MODEL when provider is gemini', () => {
    const env = readAiEnvironment({
      BLINKERA_AI_PROVIDER: 'gemini',
      GEMINI_API_KEY: 'test-key-not-used',
      GEMINI_MODEL: 'gemini-3.8-flash'
    });
    expect(env.provider).toBe('gemini');
    expect(env.model).toBe('gemini-3.8-flash');
    expect(env.geminiConfigured).toBe(true);
  });

  it('defaults Gemini model to gemini-3.8-flash', () => {
    const env = readAiEnvironment({
      BLINKERA_AI_PROVIDER: 'gemini',
      GEMINI_API_KEY: 'test-key-not-used'
    });
    expect(env.model).toBe('gemini-3.8-flash');
  });

  it('falls back to labeled deterministic when Gemini is requested without a key', async () => {
    const result = await analyzeProjectRequest(
      {
        name: 'Metal parts',
        objective: 'CNC machining of stainless brackets',
        budget: '',
        deadline: ''
      },
      { environment: { BLINKERA_AI_PROVIDER: 'gemini' } }
    );

    expect(result.status).toBe('ok');
    if (result.status !== 'ok') return;
    expect(result.requestedProvider).toBe('gemini');
    expect(result.usedProvider).toBe('deterministic_dev');
    expect(result.fallbackReason).toContain('GEMINI_API_KEY');
  });

  it('redacts credential-looking strings from error messages', () => {
    const redacted = sanitizeAiErrorMessage(
      new Error('failed key=AIzaSyTEST_PLACEHOLDER_NOT_A_REAL_SECRET Bearer sk-test-placeholder')
    );
    expect(redacted).not.toContain('AIzaSyTEST_PLACEHOLDER_NOT_A_REAL_SECRET');
    expect(redacted).not.toContain('sk-test-placeholder');
    expect(redacted).toContain('REDACTED');
  });

  it('populates default Gemini fallback models excluding primary and supports GEMINI_FALLBACK_MODELS override', () => {
    const defaults = readAiEnvironment({
      BLINKERA_AI_PROVIDER: 'gemini',
      GEMINI_API_KEY: 'test-key',
      GEMINI_MODEL: 'gemini-3.8-flash'
    });
    expect(defaults.geminiFallbackModels).toEqual(['gemini-3.1-flash-lite', 'gemini-flash-lite-latest']);

    const custom = readAiEnvironment({
      BLINKERA_AI_PROVIDER: 'gemini',
      GEMINI_API_KEY: 'test-key',
      GEMINI_MODEL: 'gemini-3.1-flash-lite',
      GEMINI_FALLBACK_MODELS: 'gemini-3.1-flash-lite, gemini-flash-lite-latest'
    });
    expect(custom.geminiFallbackModels).toEqual(['gemini-flash-lite-latest']);
  });
});
