import { z } from 'zod';
import { readAiEnvironment, type AiEnvironment } from './config';
import { promptVersionLabel } from './prompt-registry';
import { estimateUsdCost } from './pricing';
import { createMemoryAiUsageRecorder, type AiUsageRecorder } from './usage';

const proposalDraftSchema = z.object({
  summary: z.string().min(8).max(800),
  approach: z.string().min(8).max(1200),
  deliveryTimelineDraft: z.string().min(4).max(400),
  commercialTermsDraft: z.string().min(4).max(800),
  clarifyingQuestions: z.array(z.string().max(300)).max(8),
  honesty: z.string().min(8).max(500)
});

export type ProposalDraftResult = z.infer<typeof proposalDraftSchema> & {
  adapter: 'deterministic_dev' | 'openai';
  requestedProvider: AiEnvironment['provider'];
  fallbackReason: string | null;
  promptVersion: string;
  estimatedCostUsd: string | null;
};

export type ProposalDraftInput = {
  opportunityTitle: string;
  publicBrief: string;
  categorySlug: string | null;
  providerDisplayName: string;
  providerServiceArea: string;
  providerCapabilities: string[];
  projectBudgetNote: string;
};

function buildDeterministic(input: ProposalDraftInput): ProposalDraftResult {
  const caps = input.providerCapabilities.slice(0, 5).join(', ') || 'capabilities on your profile';
  return {
    adapter: 'deterministic_dev',
    requestedProvider: 'deterministic_dev',
    fallbackReason: null,
    promptVersion: promptVersionLabel('provider.proposal_draft.v1'),
    estimatedCostUsd: '0.000000',
    summary:
      `Draft response for "${input.opportunityTitle.slice(0, 100)}" from ${input.providerDisplayName}. Review every sentence before submitting.`,
    approach:
      `Propose a structured delivery aligned to the public brief: ${input.publicBrief.slice(0, 400)}. Highlight relevant experience (${caps}). Do not invent certifications or past clients.`,
    deliveryTimelineDraft:
      'Propose phased milestones with review gates. Replace this placeholder with dates you can honor.',
    commercialTermsDraft: input.projectBudgetNote.trim()
      ? `Buyer budget note on file: ${input.projectBudgetNote.slice(0, 200)}. Quote only what you can deliver; AI did not invent a price.`
      : 'No buyer budget note — ask clarifying questions before locking a fixed price.',
    clarifyingQuestions: [
      'What acceptance criteria and samples are required before production or go-live?',
      'Are logistics, taxes, and revisions included in the requested commercial terms?'
    ],
    honesty:
      'This is a draft for human edit. It is not submitted, not a price quote, and not proof of capacity.'
  };
}

export async function draftProviderProposal(
  input: ProposalDraftInput,
  options: {
    environment?: Readonly<Record<string, string | undefined>>;
    usage?: AiUsageRecorder;
    organizationId?: string | null;
    projectId?: string | null;
  } = {}
): Promise<ProposalDraftResult> {
  const env = readAiEnvironment(options.environment ?? process.env);
  const usage = options.usage ?? createMemoryAiUsageRecorder();
  const started = Date.now();
  const baseline = buildDeterministic(input);
  proposalDraftSchema.parse(baseline);

  if (env.provider === 'openai' && env.openaiConfigured) {
    try {
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.openaiApiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: env.model,
          temperature: 0,
          response_format: { type: 'json_object' },
          messages: [
            {
              role: 'system',
              content:
                'You are Blinkera provider proposal draft assist. Never invent prices, clients, or certifications. Return JSON: summary, approach, deliveryTimelineDraft, commercialTermsDraft, clarifyingQuestions, honesty.'
            },
            { role: 'user', content: JSON.stringify(input) }
          ]
        })
      });
      if (!response.ok) {
        throw new Error(`OpenAI proposal draft HTTP ${response.status}`);
      }
      const payload = await response.json() as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      const content = payload.choices?.[0]?.message?.content;
      if (!content) {
        throw new Error('Empty proposal draft completion');
      }
      const parsed = proposalDraftSchema.parse(JSON.parse(content));
      const estimatedCostUsd = estimateUsdCost({
        model: env.model,
        inputTokens: payload.usage?.prompt_tokens ?? null,
        outputTokens: payload.usage?.completion_tokens ?? null
      });
      await usage.record({
        provider: 'openai',
        model: env.model,
        promptVersion: promptVersionLabel('provider.proposal_draft.v1'),
        requestType: 'proposal_draft',
        inputTokens: payload.usage?.prompt_tokens ?? null,
        outputTokens: payload.usage?.completion_tokens ?? null,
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
        adapter: 'openai',
        requestedProvider: env.provider,
        fallbackReason: null,
        promptVersion: promptVersionLabel('provider.proposal_draft.v1'),
        estimatedCostUsd
      };
    } catch {
      // fall through
    }
  }

  await usage.record({
    provider: 'deterministic_dev',
    model: null,
    promptVersion: promptVersionLabel('provider.proposal_draft.v1'),
    requestType: 'proposal_draft',
    inputTokens: null,
    outputTokens: null,
    estimatedCostUsd: '0.000000',
    durationMs: Date.now() - started,
    success: true,
    errorCode: env.provider === 'openai' && !env.openaiConfigured ? 'openai_credentials_missing' : null,
    organizationId: options.organizationId ?? null,
    projectId: options.projectId ?? null,
    createdAt: new Date()
  });

  return {
    ...baseline,
    requestedProvider: env.provider,
    fallbackReason: env.provider === 'openai'
      ? 'OpenAI proposal draft unavailable; used labeled deterministic draft.'
      : null
  };
}
