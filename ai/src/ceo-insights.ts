import { z } from 'zod';
import { readAiEnvironment, type AiEnvironment } from './config';
import { promptVersionLabel } from './prompt-registry';
import { estimateUsdCost } from './pricing';
import { createMemoryAiUsageRecorder, type AiUsageRecorder } from './usage';

const ceoInsightsSchema = z.object({
  narrative: z.string().min(8).max(1200),
  observations: z.array(z.string().max(300)).min(1).max(10),
  attentionItems: z.array(z.string().max(300)).max(8),
  honesty: z.string().min(8).max(500)
});

export type CeoInsightsResult = z.infer<typeof ceoInsightsSchema> & {
  adapter: 'deterministic_dev' | 'openai';
  requestedProvider: AiEnvironment['provider'];
  fallbackReason: string | null;
  promptVersion: string;
  estimatedCostUsd: string | null;
};

export type CeoMetricsInput = {
  customerOrganizations: number;
  providerOrganizations: number;
  listedProviders: number;
  verifiedProviders: number;
  projects: number;
  opportunities: number;
  publishedOpportunities: number;
  proposals: number;
  agreements: number;
  recordedAgreements: number;
  publishedReviews: number;
};

function buildDeterministic(metrics: CeoMetricsInput): CeoInsightsResult {
  const observations: string[] = [
    `${metrics.customerOrganizations} customer orgs and ${metrics.providerOrganizations} provider orgs are on file.`,
    `${metrics.listedProviders} providers listed · ${metrics.verifiedProviders} verified.`,
    `${metrics.publishedOpportunities} of ${metrics.opportunities} opportunities are published.`,
    `${metrics.proposals} proposals and ${metrics.recordedAgreements} recorded agreements exist.`
  ];
  const attentionItems: string[] = [];
  if (metrics.listedProviders > 0 && metrics.verifiedProviders === 0) {
    attentionItems.push('Listed providers exist without verified statuses — review the verification queue.');
  }
  if (metrics.publishedOpportunities > 0 && metrics.proposals === 0) {
    attentionItems.push('Published opportunities have no proposals yet — check matching and provider outreach.');
  }
  if (metrics.agreements > 0 && metrics.recordedAgreements === 0) {
    attentionItems.push('Agreements exist but none are recorded — confirm ops recording workflow.');
  }
  if (attentionItems.length === 0) {
    attentionItems.push('No automated attention flags from these counts alone.');
  }

  return {
    adapter: 'deterministic_dev',
    requestedProvider: 'deterministic_dev',
    fallbackReason: null,
    promptVersion: promptVersionLabel('ceo.insights.v1'),
    estimatedCostUsd: '0.000000',
    narrative:
      'Interpretive summary of live operational counts only. No GMV, conversion rates, or forecasts were computed because ledger commerce metrics for those claims are not wired here.',
    observations,
    attentionItems,
    honesty:
      'CEO insights restate live counts with operational commentary. They do not invent revenue, win rates, or market share.'
  };
}

export async function interpretCeoMetrics(
  metrics: CeoMetricsInput,
  options: {
    environment?: Readonly<Record<string, string | undefined>>;
    usage?: AiUsageRecorder;
    organizationId?: string | null;
  } = {}
): Promise<CeoInsightsResult> {
  const env = readAiEnvironment(options.environment ?? process.env);
  const usage = options.usage ?? createMemoryAiUsageRecorder();
  const started = Date.now();
  const baseline = buildDeterministic(metrics);
  ceoInsightsSchema.parse(baseline);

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
                'You are Blinkera CEO insights. Use only provided metrics. Never invent GMV, forecasts, or conversion rates. Return JSON: narrative, observations, attentionItems, honesty.'
            },
            { role: 'user', content: JSON.stringify(metrics) }
          ]
        })
      });
      if (!response.ok) {
        throw new Error(`OpenAI CEO insights HTTP ${response.status}`);
      }
      const payload = await response.json() as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      const content = payload.choices?.[0]?.message?.content;
      if (!content) {
        throw new Error('Empty CEO insights completion');
      }
      const parsed = ceoInsightsSchema.parse(JSON.parse(content));
      const estimatedCostUsd = estimateUsdCost({
        model: env.model,
        inputTokens: payload.usage?.prompt_tokens ?? null,
        outputTokens: payload.usage?.completion_tokens ?? null
      });
      await usage.record({
        provider: 'openai',
        model: env.model,
        promptVersion: promptVersionLabel('ceo.insights.v1'),
        requestType: 'ceo_insights',
        inputTokens: payload.usage?.prompt_tokens ?? null,
        outputTokens: payload.usage?.completion_tokens ?? null,
        estimatedCostUsd,
        durationMs: Date.now() - started,
        success: true,
        errorCode: null,
        organizationId: options.organizationId ?? null,
        projectId: null,
        createdAt: new Date()
      });
      return {
        ...parsed,
        adapter: 'openai',
        requestedProvider: env.provider,
        fallbackReason: null,
        promptVersion: promptVersionLabel('ceo.insights.v1'),
        estimatedCostUsd
      };
    } catch {
      // fall through
    }
  }

  await usage.record({
    provider: 'deterministic_dev',
    model: null,
    promptVersion: promptVersionLabel('ceo.insights.v1'),
    requestType: 'ceo_insights',
    inputTokens: null,
    outputTokens: null,
    estimatedCostUsd: '0.000000',
    durationMs: Date.now() - started,
    success: true,
    errorCode: env.provider === 'openai' && !env.openaiConfigured ? 'openai_credentials_missing' : null,
    organizationId: options.organizationId ?? null,
    projectId: null,
    createdAt: new Date()
  });

  return {
    ...baseline,
    requestedProvider: env.provider,
    fallbackReason: env.provider === 'openai'
      ? 'OpenAI CEO insights unavailable; used labeled deterministic interpretation.'
      : null
  };
}
