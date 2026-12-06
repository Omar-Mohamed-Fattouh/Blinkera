import type { AiEnvironment } from './config';
import { sanitizeAiErrorMessage } from './config';
import { geminiGenerateJson } from './providers/gemini';

export type LiveLlmProvider = 'openai' | 'gemini';

export function isLiveLlmProvider(provider: AiEnvironment['provider']): provider is LiveLlmProvider {
  return provider === 'openai' || provider === 'gemini';
}

export function isLiveLlmConfigured(env: AiEnvironment): boolean {
  if (env.provider === 'openai') {
    return env.openaiConfigured;
  }
  if (env.provider === 'gemini') {
    return env.geminiConfigured;
  }
  return false;
}

export type LiveLlmJsonResult = {
  provider: LiveLlmProvider;
  model: string;
  content: string;
  inputTokens: number | null;
  outputTokens: number | null;
  latencyMs: number;
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableOpenAiError(message: string): boolean {
  return /429|500|502|503|504|timeout|ECONNRESET|ETIMEDOUT/i.test(message);
}

async function generateOpenAiJson(input: {
  env: AiEnvironment;
  system: string;
  user: string;
  temperature?: number;
}): Promise<LiveLlmJsonResult> {
  if (!input.env.openaiConfigured || !input.env.openaiApiKey) {
    throw new Error('OpenAI is not configured.');
  }

  const started = Date.now();
  let lastError: unknown;

  for (let attempt = 0; attempt <= input.env.maxRetries; attempt += 1) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), input.env.timeoutMs);
      let response: Response;
      try {
        response = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          signal: controller.signal,
          headers: {
            Authorization: `Bearer ${input.env.openaiApiKey}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model: input.env.model,
            temperature: input.temperature ?? 0,
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: input.system },
              { role: 'user', content: input.user }
            ]
          })
        });
      } finally {
        clearTimeout(timer);
      }

      if (!response.ok) {
        throw new Error(`OpenAI returned HTTP ${response.status}`);
      }
      const payload = await response.json() as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      const content = payload.choices?.[0]?.message?.content;
      if (!content?.trim()) {
        throw new Error('OpenAI returned no JSON content.');
      }
      return {
        provider: 'openai',
        model: input.env.model,
        content: content.trim(),
        inputTokens: payload.usage?.prompt_tokens ?? null,
        outputTokens: payload.usage?.completion_tokens ?? null,
        latencyMs: Date.now() - started
      };
    } catch (error) {
      lastError = error;
      const message = sanitizeAiErrorMessage(error);
      if (attempt >= input.env.maxRetries || !isRetryableOpenAiError(message)) {
        break;
      }
      await sleep(250 * (2 ** attempt));
    }
  }

  throw new Error(`OpenAI chat completion failed: ${sanitizeAiErrorMessage(lastError)}`);
}

/**
 * Shared JSON chat for OpenAI Chat Completions and Gemini generateContent.
 * Always requests JSON-shaped text; callers validate with Zod.
 * Failures throw — callers must not report a live provider success on fallback.
 */
export async function generateLiveJson(input: {
  env: AiEnvironment;
  system: string;
  user: string;
  temperature?: number;
}): Promise<LiveLlmJsonResult> {
  if (input.env.provider === 'gemini') {
    const live = await geminiGenerateJson(input);
    return {
      provider: 'gemini',
      model: live.model,
      content: live.content,
      inputTokens: live.inputTokens,
      outputTokens: live.outputTokens,
      latencyMs: live.latencyMs
    };
  }

  if (input.env.provider === 'openai') {
    return generateOpenAiJson(input);
  }

  throw new Error(`Provider ${input.env.provider} is not a live LLM adapter.`);
}
