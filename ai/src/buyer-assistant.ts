import { z } from 'zod';
import { readAiEnvironment, type AiEnvironment } from './config';
import { generateLiveJson, isLiveLlmConfigured, isLiveLlmProvider } from './live-llm';
import { promptVersionLabel } from './prompt-registry';
import { estimateUsdCost } from './pricing';
import { createMemoryAiUsageRecorder, type AiUsageRecorder } from './usage';

const buyerAssistSchema = z.object({
  headline: z.string().min(4).max(200),
  nextSteps: z.array(z.string().max(300)).min(1).max(8),
  recommendationNotes: z.array(z.string().max(400)).max(8),
  risksToWatch: z.array(z.string().max(300)).max(6),
  honesty: z.string().min(8).max(500)
});

export type BuyerAssistantResult = z.infer<typeof buyerAssistSchema> & {
  adapter: 'deterministic_dev' | 'openai' | 'gemini';
  requestedProvider: AiEnvironment['provider'];
  fallbackReason: string | null;
  promptVersion: string;
  estimatedCostUsd: string | null;
};

export type BuyerAssistantInput = {
  projectName: string;
  projectStatus: string;
  objective: string;
  budget: string;
  shortlistedCount: number;
  publishedOpportunityCount: number;
  requirementCount: number;
  recommendationSummaries?: string[];
};

function buildDeterministic(input: BuyerAssistantInput): BuyerAssistantResult {
  const nextSteps: string[] = [];
  if (input.requirementCount === 0) {
    nextSteps.push('Review analysis items and approve requirements before publishing opportunities.');
  }
  if (input.publishedOpportunityCount === 0) {
    nextSteps.push('Prepare and publish opportunities only after human approval of requirements.');
  }
  if (input.shortlistedCount === 0) {
    nextSteps.push('Wait for provider proposals, then ask ops to shortlist with labeled evaluation reasons.');
  } else {
    nextSteps.push('Open Recommendations and compare shortlisted proposals using evaluation notes — not price alone.');
  }
  nextSteps.push('Keep budget notes as constraints; do not treat AI text as a supplier quote.');

  return {
    adapter: 'deterministic_dev',
    requestedProvider: 'deterministic_dev',
    fallbackReason: null,
    promptVersion: promptVersionLabel('buyer.assist.v1'),
    estimatedCostUsd: '0.000000',
    headline: `Guidance for ${input.projectName.slice(0, 80) || 'your project'}`,
    nextSteps: nextSteps.slice(0, 8),
    recommendationNotes: (input.recommendationSummaries ?? []).slice(0, 8).map((row) => row.slice(0, 400)),
    risksToWatch: [
      input.budget.trim() ? 'Budget note exists — confirm currency and inclusions with providers.' : 'No budget note yet — clarify before awarding.',
      'AI assistance does not award work or invent provider capacity.'
    ],
    honesty:
      'Buyer assistant is advisory from project state on file. It does not create agreements, payments, or fabricated rankings.'
  };
}

export async function assistBuyerProject(
  input: BuyerAssistantInput,
  options: {
    environment?: Readonly<Record<string, string | undefined>>;
    usage?: AiUsageRecorder;
    organizationId?: string | null;
    projectId?: string | null;
  } = {}
): Promise<BuyerAssistantResult> {
  const env = readAiEnvironment(options.environment ?? process.env);
  const usage = options.usage ?? createMemoryAiUsageRecorder();
  const started = Date.now();
  const baseline = buildDeterministic(input);
  buyerAssistSchema.parse(baseline);

  if (isLiveLlmProvider(env.provider) && isLiveLlmConfigured(env)) {
    try {
      const live = await generateLiveJson({
        env,
        temperature: 0,
        system:
          'You are Blinkera buyer assistant. Use only provided project state. Do not invent providers, prices, or GMV. Return JSON: headline, nextSteps, recommendationNotes, risksToWatch, honesty.',
        user: JSON.stringify(input)
      });
      const parsed = buyerAssistSchema.parse(JSON.parse(live.content));
      const estimatedCostUsd = estimateUsdCost({
        model: live.model,
        inputTokens: live.inputTokens,
        outputTokens: live.outputTokens
      });
      await usage.record({
        provider: live.provider,
        model: live.model,
        promptVersion: promptVersionLabel('buyer.assist.v1'),
        requestType: 'buyer_assist',
        inputTokens: live.inputTokens,
        outputTokens: live.outputTokens,
        estimatedCostUsd,
        durationMs: Date.now() - started,
        success: true,
        errorCode: null,
        organizationId: options.organizationId ?? null,
        projectId: options.projectId ?? null,
        createdAt: new Date()
      });
      return {
        ...parsed,
        adapter: live.provider,
        requestedProvider: env.provider,
        fallbackReason: null,
        promptVersion: promptVersionLabel('buyer.assist.v1'),
        estimatedCostUsd
      };
    } catch {
      // fall through
    }
  }

  await usage.record({
    provider: 'deterministic_dev',
    model: null,
    promptVersion: promptVersionLabel('buyer.assist.v1'),
    requestType: 'buyer_assist',
    inputTokens: null,
    outputTokens: null,
    estimatedCostUsd: '0.000000',
    durationMs: Date.now() - started,
    success: true,
    errorCode: env.provider === 'openai' && !env.openaiConfigured
      ? 'openai_credentials_missing'
      : env.provider === 'gemini' && !env.geminiConfigured
        ? 'gemini_credentials_missing'
        : null,
    organizationId: options.organizationId ?? null,
    projectId: options.projectId ?? null,
    createdAt: new Date()
  });

  return {
    ...baseline,
    requestedProvider: env.provider,
    fallbackReason: env.provider === 'openai'
      ? 'OpenAI buyer assist unavailable; used labeled deterministic guidance.'
      : env.provider === 'gemini'
        ? 'Gemini buyer assist unavailable; used labeled deterministic guidance.'
        : null
  };
}
