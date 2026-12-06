import {
  buildDeterministicBusinessBlueprint,
  businessBlueprintSchema,
  type BusinessBlueprint
} from '@blinkera/domain/business-blueprint';
import {
  assessDiscoveryCompleteness,
  type DiscoveryAnswer
} from '@blinkera/domain/business-discovery';
import { readAiEnvironment, sanitizeAiErrorMessage, type AiEnvironment } from './config';
import { deepMergeRecords } from './json-normalize';
import { generateLiveJson, isLiveLlmConfigured, isLiveLlmProvider } from './live-llm';
import { estimateUsdCost } from './pricing';
import { getPrompt, promptVersionLabel } from './prompt-registry';
import { createMemoryAiUsageRecorder, type AiUsageRecorder } from './usage';

export type GenerateBlueprintResult = {
  status: 'ok';
  adapter: 'deterministic_dev' | 'openai' | 'gemini';
  requestedProvider: AiEnvironment['provider'];
  fallbackReason: string | null;
  promptVersion: string;
  blueprint: BusinessBlueprint;
};

/**
 * Generate a Business Blueprint from discovery context.
 * Uses OpenAI/Gemini when configured; always Zod-validates; falls back to labeled deterministic.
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

  if (isLiveLlmProvider(env.provider) && isLiveLlmConfigured(env)) {
    const prompt = getPrompt('business-blueprint.generate.v1');
    try {
      const live = await generateLiveJson({
        env,
        temperature: prompt.modelHints.temperature,
        system: prompt.systemInstructions.join(' '),
        user: JSON.stringify({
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
      });
      const raw = JSON.parse(live.content) as Record<string, unknown>;
      const merged = deepMergeRecords(
        validatedBaseline as unknown as Record<string, unknown>,
        raw
      );
      const parsed = businessBlueprintSchema.safeParse(merged);
      if (!parsed.success) {
        throw new Error(`${live.provider} blueprint failed Zod validation`);
      }

      const estimatedCostUsd = estimateUsdCost({
        model: live.model,
        inputTokens: live.inputTokens,
        outputTokens: live.outputTokens
      });
      await usage.record({
        provider: live.provider,
        model: live.model,
        promptVersion,
        requestType: 'business_blueprint_generate',
        inputTokens: live.inputTokens,
        outputTokens: live.outputTokens,
        estimatedCostUsd,
        durationMs: Date.now() - started,
        success: true,
        errorCode: null,
        organizationId: options.organizationId ?? null,
        projectId: null,
        createdAt: new Date()
      });

      return {
        status: 'ok',
        adapter: live.provider,
        requestedProvider: env.provider,
        fallbackReason: null,
        promptVersion,
        blueprint: parsed.data
      };
    } catch (error) {
      await usage.record({
        provider: env.provider,
        model: env.model,
        promptVersion,
        requestType: 'business_blueprint_generate',
        inputTokens: null,
        outputTokens: null,
        estimatedCostUsd: null,
        durationMs: Date.now() - started,
        success: false,
        errorCode: sanitizeAiErrorMessage(error).slice(0, 80) || 'live_llm_blueprint_fallback',
        organizationId: options.organizationId ?? null,
        projectId: null,
        createdAt: new Date()
      });
      return {
        status: 'ok',
        adapter: 'deterministic_dev',
        requestedProvider: env.provider,
        fallbackReason: `${env.provider} blueprint failed validation/transport; used labeled deterministic blueprint.`,
        promptVersion,
        blueprint: validatedBaseline
      };
    }
  }

  const fallbackReason = env.provider === 'openai'
    ? 'OpenAI requested but OPENAI_API_KEY missing; used labeled deterministic blueprint.'
    : env.provider === 'gemini'
      ? 'Gemini requested but GEMINI_API_KEY missing; used labeled deterministic blueprint.'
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
    errorCode: fallbackReason
      ? (env.provider === 'gemini' ? 'gemini_credentials_missing' : 'openai_credentials_missing')
      : null,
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
