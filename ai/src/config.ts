import { z } from 'zod';

const aiEnvironmentSchema = z.object({
  BLINKERA_AI_PROVIDER: z.enum(['deterministic_dev', 'openai', 'python_nlp']).default('deterministic_dev'),
  BLINKERA_AI_MODEL: z.string().min(1).default('gpt-4.1-mini'),
  OPENAI_API_KEY: z.string().min(1).optional(),
  BLINKERA_NLP_URL: z.string().url().optional()
});

export type AiEnvironment = {
  provider: 'deterministic_dev' | 'openai' | 'python_nlp';
  model: string;
  openaiApiKey: string | null;
  openaiConfigured: boolean;
  nlpServiceUrl: string | null;
  nlpConfigured: boolean;
};

/**
 * Reads AI configuration without throwing when the live provider is unavailable.
 * Missing OpenAI credentials / NLP service URL are reported honestly — never fabricated.
 */
export function readAiEnvironment(
  environment: Readonly<Record<string, string | undefined>>
): AiEnvironment {
  const parsed = aiEnvironmentSchema.safeParse({
    BLINKERA_AI_PROVIDER: environment.BLINKERA_AI_PROVIDER ?? 'deterministic_dev',
    BLINKERA_AI_MODEL: environment.BLINKERA_AI_MODEL ?? 'gpt-4.1-mini',
    OPENAI_API_KEY: environment.OPENAI_API_KEY || undefined,
    BLINKERA_NLP_URL: environment.BLINKERA_NLP_URL || undefined
  });

  if (!parsed.success) {
    return {
      provider: 'deterministic_dev',
      model: 'gpt-4.1-mini',
      openaiApiKey: null,
      openaiConfigured: false,
      nlpServiceUrl: null,
      nlpConfigured: false
    };
  }

  const nlpServiceUrl = parsed.data.BLINKERA_NLP_URL ?? null;

  return {
    provider: parsed.data.BLINKERA_AI_PROVIDER,
    model: parsed.data.BLINKERA_AI_MODEL,
    openaiApiKey: parsed.data.OPENAI_API_KEY ?? null,
    openaiConfigured: Boolean(parsed.data.OPENAI_API_KEY),
    nlpServiceUrl,
    nlpConfigured: Boolean(nlpServiceUrl)
  };
}
