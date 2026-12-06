import { readAiEnvironment, type AiEnvironment } from './config';
import { geminiHealthCheck, type GeminiHealthResult } from './providers/gemini';

export type AiProviderHealth =
  | {
      provider: AiEnvironment['provider'];
      ok: boolean;
      configured: boolean;
      model: string | null;
      latencyMs: number | null;
      errorCode: string | null;
      detail: string | null;
      checkedAt: string;
    }
  | (GeminiHealthResult & { checkedAt: string });

/**
 * Provider health probe. Live Gemini uses a tiny real inference when keyed.
 * OpenAI/python_nlp report configuration readiness only unless extended later.
 */
export async function checkAiProviderHealth(
  environment: Readonly<Record<string, string | undefined>> = process.env
): Promise<AiProviderHealth> {
  const env = readAiEnvironment(environment);
  const checkedAt = new Date().toISOString();

  if (env.provider === 'gemini') {
    const gemini = await geminiHealthCheck(env);
    return { ...gemini, checkedAt };
  }

  if (env.provider === 'openai') {
    return {
      provider: 'openai',
      ok: env.openaiConfigured,
      configured: env.openaiConfigured,
      model: env.openaiConfigured ? env.model : null,
      latencyMs: null,
      errorCode: env.openaiConfigured ? null : 'openai_credentials_missing',
      detail: env.openaiConfigured
        ? 'OPENAI_API_KEY present; live OpenAI probe not executed by this health check.'
        : 'OPENAI_API_KEY is not configured on the server.',
      checkedAt
    };
  }

  if (env.provider === 'python_nlp') {
    if (!env.nlpConfigured || !env.nlpServiceUrl) {
      return {
        provider: 'python_nlp',
        ok: false,
        configured: false,
        model: null,
        latencyMs: null,
        errorCode: 'nlp_url_missing',
        detail: 'BLINKERA_NLP_URL is not configured.',
        checkedAt
      };
    }
    const started = Date.now();
    try {
      const response = await fetch(`${env.nlpServiceUrl.replace(/\/$/, '')}/health`, {
        method: 'GET',
        signal: AbortSignal.timeout(env.timeoutMs)
      });
      return {
        provider: 'python_nlp',
        ok: response.ok,
        configured: true,
        model: 'python_nlp',
        latencyMs: Date.now() - started,
        errorCode: response.ok ? null : `nlp_http_${response.status}`,
        detail: response.ok ? null : `NLP health endpoint returned HTTP ${response.status}`,
        checkedAt
      };
    } catch (error) {
      return {
        provider: 'python_nlp',
        ok: false,
        configured: true,
        model: 'python_nlp',
        latencyMs: Date.now() - started,
        errorCode: 'nlp_health_failed',
        detail: error instanceof Error ? error.message.slice(0, 200) : 'NLP health failed',
        checkedAt
      };
    }
  }

  return {
    provider: 'deterministic_dev',
    ok: true,
    configured: true,
    model: null,
    latencyMs: 0,
    errorCode: null,
    detail: 'Deterministic adapter is always available (labeled non-LLM).',
    checkedAt
  };
}
