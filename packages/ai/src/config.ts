import { z } from 'zod';

const aiEnvironmentSchema = z.object({
  BLINKERA_AI_PROVIDER: z.enum(['deterministic_dev', 'openai']).default('deterministic_dev'),
  BLINKERA_AI_MODEL: z.string().min(1).default('gpt-4.1-mini'),
  OPENAI_API_KEY: z.string().min(1).optional()
});

export type AiEnvironment = {
  provider: 'deterministic_dev' | 'openai';
  model: string;
  openaiApiKey: string | null;
  openaiConfigured: boolean;
};

/**
 * Reads AI configuration without throwing when the live provider is unavailable.
 * Missing OpenAI credentials are reported as openaiConfigured=false — never fabricated.
 */
export function readAiEnvironment(
  environment: Readonly<Record<string, string | undefined>>
): AiEnvironment {
  const parsed = aiEnvironmentSchema.safeParse({
    BLINKERA_AI_PROVIDER: environment.BLINKERA_AI_PROVIDER ?? 'deterministic_dev',
    BLINKERA_AI_MODEL: environment.BLINKERA_AI_MODEL ?? 'gpt-4.1-mini',
    OPENAI_API_KEY: environment.OPENAI_API_KEY || undefined
  });

  if (!parsed.success) {
    return {
      provider: 'deterministic_dev',
      model: 'gpt-4.1-mini',
      openaiApiKey: null,
      openaiConfigured: false
    };
  }

  return {
    provider: parsed.data.BLINKERA_AI_PROVIDER,
    model: parsed.data.BLINKERA_AI_MODEL,
    openaiApiKey: parsed.data.OPENAI_API_KEY ?? null,
    openaiConfigured: Boolean(parsed.data.OPENAI_API_KEY)
  };
}
