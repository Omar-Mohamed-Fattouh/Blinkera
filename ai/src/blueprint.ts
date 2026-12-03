import {
  buildDeterministicBusinessBlueprint,
  businessBlueprintSchema,
  type BusinessBlueprint
} from '@blinkera/domain/business-blueprint';
import {
  assessDiscoveryCompleteness,
  type DiscoveryAnswer
} from '@blinkera/domain/business-discovery';
import { readAiEnvironment, type AiEnvironment } from './config';
import { getPrompt, promptVersionLabel } from './prompt-registry';
import { createMemoryAiUsageRecorder, type AiUsageRecorder } from './usage';

export type GenerateBlueprintResult = {
  status: 'ok';
  adapter: 'deterministic_dev' | 'openai';
  requestedProvider: AiEnvironment['provider'];
  fallbackReason: string | null;
  promptVersion: string;
  blueprint: BusinessBlueprint;
};

/**
 * Generate a Business Blueprint from discovery context.
 * Uses OpenAI when configured; always Zod-validates; falls back to labeled deterministic.
 */
export async function generateBusinessBlueprint(
  input: { idea: string; answers: DiscoveryAnswer[] },
  options: {
    environment?: Readonly<Record<string, string | undefined>>;
    usage?: AiUsageRecorder;
    organizationId?: string | null;
  } = {}
): Promise<GenerateBlueprintResult> {
  const env = readAiEnvironment(options.environment ?? process.env);
  const usage = options.usage ?? createMemoryAiUsageRecorder();
  const started = Date.now();
  const completeness = assessDiscoveryCompleteness(input);
  const baseline = buildDeterministicBusinessBlueprint({
    idea: input.idea,
    answers: input.answers,
    completeness
  });
  const promptVersion = promptVersionLabel('business-blueprint.generate.v1');
  const validatedBaseline = businessBlueprintSchema.parse(baseline);

  if (env.provider === 'openai' && env.openaiConfigured) {
    const prompt = getPrompt('business-blueprint.generate.v1');
    try {
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.openaiApiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: env.model,
          temperature: prompt.modelHints.temperature,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: prompt.systemInstructions.join(' ') },
            {
              role: 'user',
              content: JSON.stringify({
                idea: input.idea,
                answers: input.answers,
                completeness,
                deterministicBaseline: validatedBaseline,
                rules: [
                  'Preserve CUSTOMER_CONFIRMED values from answers.',
                  'Label inferences as AI_INFERRED.',
                  'Do not invent supplier quotes or profit guarantees.',
                  'Return the full blueprint object matching the baseline shape.'
                ]
              })
            }
          ]
        })
      });
      if (!response.ok) {
        throw new Error(`OpenAI HTTP ${response.status}`);
      }
      const payload = await response.json() as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      const content = payload.choices?.[0]?.message?.content;
      if (!content) {
        throw new Error('OpenAI returned empty blueprint content');
      }
      const parsed = businessBlueprintSchema.safeParse(JSON.parse(content));
      if (!parsed.success) {
        throw new Error('OpenAI blueprint failed Zod validation');
      }

      await usage.record({
        provider: 'openai',
        model: env.model,
        promptVersion,
        requestType: 'business_blueprint_generate',
        inputTokens: payload.usage?.prompt_tokens ?? null,
        outputTokens: payload.usage?.completion_tokens ?? null,
        estimatedCostUsd: null,
        durationMs: Date.now() - started,
        success: true,
        errorCode: null,
        organizationId: options.organizationId ?? null,
        projectId: null,
        createdAt: new Date()
      });

      return {
        status: 'ok',
        adapter: 'openai',
        requestedProvider: 'openai',
        fallbackReason: null,
        promptVersion,
        blueprint: parsed.data
      };
    } catch {
      await usage.record({
        provider: 'deterministic_dev',
        model: null,
        promptVersion,
        requestType: 'business_blueprint_generate',
        inputTokens: null,
        outputTokens: null,
        estimatedCostUsd: null,
        durationMs: Date.now() - started,
        success: true,
        errorCode: 'openai_blueprint_fallback',
        organizationId: options.organizationId ?? null,
        projectId: null,
        createdAt: new Date()
      });
      return {
        status: 'ok',
        adapter: 'deterministic_dev',
        requestedProvider: 'openai',
        fallbackReason: 'OpenAI blueprint failed validation/transport; used labeled deterministic blueprint.',
        promptVersion,
        blueprint: validatedBaseline
      };
    }
  }

  const fallbackReason = env.provider === 'openai'
    ? 'OpenAI requested but OPENAI_API_KEY missing; used labeled deterministic blueprint.'
    : null;

  await usage.record({
    provider: 'deterministic_dev',
    model: null,
    promptVersion,
    requestType: 'business_blueprint_generate',
    inputTokens: null,
    outputTokens: null,
    estimatedCostUsd: null,
    durationMs: Date.now() - started,
    success: true,
    errorCode: fallbackReason ? 'openai_credentials_missing' : null,
    organizationId: options.organizationId ?? null,
    projectId: null,
    createdAt: new Date()
  });

  return {
    status: 'ok',
    adapter: 'deterministic_dev',
    requestedProvider: env.provider,
    fallbackReason,
    promptVersion,
    blueprint: validatedBaseline
  };
}
