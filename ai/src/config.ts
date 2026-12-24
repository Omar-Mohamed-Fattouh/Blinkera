import { z } from 'zod';

const DEFAULT_OPENAI_MODEL = 'gpt-4.1-mini';
const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash';
const DEFAULT_GEMINI_FALLBACK_MODELS = ['gemini-3.1-flash-lite', 'gemini-flash-lite-latest'] as const;

const aiEnvironmentSchema = z.object({
  BLINKERA_AI_PROVIDER: z
    .enum(['deterministic_dev', 'openai', 'python_nlp', 'gemini'])
    .default('deterministic_dev'),
  BLINKERA_AI_MODEL: z.string().min(1).optional(),
  OPENAI_API_KEY: z.string().min(1).optional(),
  GEMINI_API_KEY: z.string().min(1).optional(),
  GEMINI_MODEL: z.string().min(1).optional(),
  GEMINI_FALLBACK_MODELS: z.string().optional(),
  BLINKERA_NLP_URL: z.string().url().optional(),
  BLINKERA_AI_TIMEOUT_MS: z.coerce.number().int().positive().max(120_000).optional(),
  BLINKERA_AI_MAX_RETRIES: z.coerce.number().int().min(0).max(5).optional()
});

export type AiEnvironment = {
  provider: 'deterministic_dev' | 'openai' | 'python_nlp' | 'gemini';
  model: string;
  openaiApiKey: string | null;
  openaiConfigured: boolean;
  geminiApiKey: string | null;
  geminiConfigured: boolean;
  geminiFallbackModels: string[];
  nlpServiceUrl: string | null;
  nlpConfigured: boolean;
  timeoutMs: number;
  maxRetries: number;
};

function parseGeminiFallbackModels(raw: string | undefined, primaryModel: string): string[] {
  if (raw !== undefined) {
    return Array.from(
      new Set(
        raw
          .split(',')
          .map((item) => item.trim())
          .filter((item) => item.length > 0 && item !== primaryModel)
      )
    );
  }
  return DEFAULT_GEMINI_FALLBACK_MODELS.filter((m) => m !== primaryModel);
}

/**
 * Reads AI configuration without throwing when the live provider is unavailable.
 * Missing credentials / NLP URL are reported honestly — never fabricated.
 * API keys are retained only in-process for server-side adapters.
 */
export function readAiEnvironment(
  environment: Readonly<Record<string, string | undefined>>
): AiEnvironment {
  const provider = environment.BLINKERA_AI_PROVIDER ?? 'deterministic_dev';
  const geminiModel = environment.GEMINI_MODEL
    || (provider === 'gemini' ? (environment.BLINKERA_AI_MODEL || DEFAULT_GEMINI_MODEL) : undefined);
  const defaultModel = provider === 'gemini'
    ? (geminiModel || DEFAULT_GEMINI_MODEL)
    : (environment.BLINKERA_AI_MODEL || DEFAULT_OPENAI_MODEL);

  const parsed = aiEnvironmentSchema.safeParse({
    BLINKERA_AI_PROVIDER: provider,
    BLINKERA_AI_MODEL: defaultModel,
    OPENAI_API_KEY: environment.OPENAI_API_KEY || undefined,
    GEMINI_API_KEY: environment.GEMINI_API_KEY || undefined,
    GEMINI_MODEL: geminiModel || undefined,
    GEMINI_FALLBACK_MODELS: environment.GEMINI_FALLBACK_MODELS,
    BLINKERA_NLP_URL: environment.BLINKERA_NLP_URL || undefined,
    BLINKERA_AI_TIMEOUT_MS: environment.BLINKERA_AI_TIMEOUT_MS || undefined,
    BLINKERA_AI_MAX_RETRIES: environment.BLINKERA_AI_MAX_RETRIES || undefined
  });

  if (!parsed.success) {
    return {
      provider: 'deterministic_dev',
      model: DEFAULT_OPENAI_MODEL,
      openaiApiKey: null,
      openaiConfigured: false,
      geminiApiKey: null,
      geminiConfigured: false,
      geminiFallbackModels: [],
      nlpServiceUrl: null,
      nlpConfigured: false,
      timeoutMs: 45_000,
      maxRetries: 2
    };
  }

  const nlpServiceUrl = parsed.data.BLINKERA_NLP_URL ?? null;
  const model = parsed.data.BLINKERA_AI_PROVIDER === 'gemini'
    ? (parsed.data.GEMINI_MODEL || parsed.data.BLINKERA_AI_MODEL || DEFAULT_GEMINI_MODEL)
    : (parsed.data.BLINKERA_AI_MODEL || DEFAULT_OPENAI_MODEL);

  return {
    provider: parsed.data.BLINKERA_AI_PROVIDER,
    model,
    openaiApiKey: parsed.data.OPENAI_API_KEY ?? null,
    openaiConfigured: Boolean(parsed.data.OPENAI_API_KEY),
    geminiApiKey: parsed.data.GEMINI_API_KEY ?? null,
    geminiConfigured: Boolean(parsed.data.GEMINI_API_KEY),
    geminiFallbackModels: parseGeminiFallbackModels(parsed.data.GEMINI_FALLBACK_MODELS, model),
    nlpServiceUrl,
    nlpConfigured: Boolean(nlpServiceUrl),
    timeoutMs: parsed.data.BLINKERA_AI_TIMEOUT_MS ?? 45_000,
    maxRetries: parsed.data.BLINKERA_AI_MAX_RETRIES ?? 2
  };
}

/** Redact credentials from provider error strings before logging or usage records. */
export function sanitizeAiErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  return raw
    .replace(/key=[^&\s'"]+/gi, 'key=REDACTED')
    .replace(/Bearer\s+[A-Za-z0-9._\-]+/gi, 'Bearer REDACTED')
    .replace(/AQ\.[A-Za-z0-9_\-]+/g, 'REDACTED_KEY')
    .replace(/AIza[A-Za-z0-9_\-]+/g, 'REDACTED_KEY')
    .replace(/sk-[A-Za-z0-9_\-]+/g, 'REDACTED_KEY')
    .slice(0, 240);
}
