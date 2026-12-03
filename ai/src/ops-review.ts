import { z } from 'zod';
import { buildDeterministicProjectAnalysis } from '@blinkera/domain/project-analysis';
import { readAiEnvironment, type AiEnvironment } from './config';
import { promptVersionLabel } from './prompt-registry';
import { createMemoryAiUsageRecorder, type AiUsageRecorder } from './usage';

const opsReviewSchema = z.object({
  projectSummary: z.string().min(8).max(1000),
  customerObjective: z.string().min(4).max(800),
  budgetInterpretation: z.string().min(4).max(600),
  missingInformation: z.array(z.string().max(300)).max(12),
  contradictions: z.array(z.string().max(300)).max(8),
  suggestedCategories: z.array(z.string().max(80)).max(8),
  suggestedQuestions: z.array(z.string().max(300)).max(10),
  risks: z.array(z.string().max(300)).max(10),
  publishingStrategy: z.string().min(8).max(800),
  honesty: z.string().min(8).max(400)
});

export type OpsReviewPackage = z.infer<typeof opsReviewSchema> & {
  adapter: 'deterministic_dev' | 'openai';
  requestedProvider: AiEnvironment['provider'];
  fallbackReason: string | null;
  promptVersion: string;
};

function buildDeterministicOpsReview(input: {
  name: string;
  objective: string;
  budget: string;
  deadline: string;
  analysisSummary?: string | null;
  requirementTitles?: string[];
}): OpsReviewPackage {
  const analysis = buildDeterministicProjectAnalysis({
    name: input.name,
    objective: input.objective,
    budget: input.budget,
    deadline: input.deadline
  });
  const missing = analysis.items.filter((item) => item.kind === 'missing' || item.kind === 'question').map((item) => item.content);
  const risks = analysis.items.filter((item) => item.kind === 'risk').map((item) => item.content);
  const categories = [
    analysis.suggestedCategorySlug,
    ...analysis.suggestedRequirements.map((row) => row.categorySlug)
  ].filter((value): value is string => Boolean(value));

  return {
    adapter: 'deterministic_dev',
    requestedProvider: 'deterministic_dev',
    fallbackReason: null,
    promptVersion: promptVersionLabel('project-analysis.v2'),
    projectSummary: input.analysisSummary?.trim() || analysis.summary,
    customerObjective: input.objective.slice(0, 800),
    budgetInterpretation: input.budget.trim()
      ? `Customer budget note on file: ${input.budget.trim()}. Treat as a constraint, not a quote.`
      : 'No budget note provided — ask before publishing priced opportunities.',
    missingInformation: missing.slice(0, 12),
    contradictions: [],
    suggestedCategories: [...new Set(categories)].slice(0, 8),
    suggestedQuestions: analysis.items
      .filter((item) => item.kind === 'question')
      .map((item) => item.content)
      .slice(0, 10),
    risks: risks.slice(0, 10),
    publishingStrategy: (input.requirementTitles && input.requirementTitles.length > 0)
      ? `Publish one opportunity per approved requirement (${input.requirementTitles.length} currently listed). Do not auto-publish AI suggestions.`
      : 'Review AI-suggested requirements, approve/edit/reject, then prepare one opportunity per approved need.',
    honesty:
      'Ops review package is advisory. Humans must approve before prepare/publish. Deterministic baseline unless a live model validates.'
  };
}

export async function buildOpsReviewPackage(
  input: {
    name: string;
    objective: string;
    budget: string;
    deadline: string;
    analysisSummary?: string | null;
    requirementTitles?: string[];
  },
  options: {
    environment?: Readonly<Record<string, string | undefined>>;
    usage?: AiUsageRecorder;
    organizationId?: string | null;
    projectId?: string | null;
  } = {}
): Promise<OpsReviewPackage> {
  const env = readAiEnvironment(options.environment ?? process.env);
  const usage = options.usage ?? createMemoryAiUsageRecorder();
  const started = Date.now();
  const baseline = buildDeterministicOpsReview(input);
  const validated = opsReviewSchema.parse(baseline);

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
              content: [
                'You are Blinkera Operations Copilot.',
                'Return JSON with keys: projectSummary, customerObjective, budgetInterpretation, missingInformation, contradictions, suggestedCategories, suggestedQuestions, risks, publishingStrategy, honesty.',
                'Do not invent providers, prices, or certifications.',
                'Do not instruct auto-publish.'
              ].join(' ')
            },
            {
              role: 'user',
              content: JSON.stringify({
                project: input,
                deterministicBaseline: validated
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
        throw new Error('Empty OpenAI content');
      }
      const parsed = opsReviewSchema.safeParse(JSON.parse(content));
      if (!parsed.success) {
        throw new Error('Invalid ops review JSON');
      }
      await usage.record({
        provider: 'openai',
        model: env.model,
        promptVersion: baseline.promptVersion,
        requestType: 'ops_review_package',
        inputTokens: payload.usage?.prompt_tokens ?? null,
        outputTokens: payload.usage?.completion_tokens ?? null,
        estimatedCostUsd: null,
        durationMs: Date.now() - started,
        success: true,
        errorCode: null,
        organizationId: options.organizationId ?? null,
        projectId: options.projectId ?? null,
        createdAt: new Date()
      });
      return {
        ...parsed.data,
        adapter: 'openai',
        requestedProvider: 'openai',
        fallbackReason: null,
        promptVersion: baseline.promptVersion
      };
    } catch {
      await usage.record({
        provider: 'deterministic_dev',
        model: null,
        promptVersion: baseline.promptVersion,
        requestType: 'ops_review_package',
        inputTokens: null,
        outputTokens: null,
        estimatedCostUsd: null,
        durationMs: Date.now() - started,
        success: true,
        errorCode: 'openai_ops_review_fallback',
        organizationId: options.organizationId ?? null,
        projectId: options.projectId ?? null,
        createdAt: new Date()
      });
      return {
        ...validated,
        adapter: 'deterministic_dev',
        requestedProvider: 'openai',
        fallbackReason: 'OpenAI ops review failed; used labeled deterministic package.',
        promptVersion: baseline.promptVersion
      };
    }
  }

  await usage.record({
    provider: 'deterministic_dev',
    model: null,
    promptVersion: baseline.promptVersion,
    requestType: 'ops_review_package',
    inputTokens: null,
    outputTokens: null,
    estimatedCostUsd: null,
    durationMs: Date.now() - started,
    success: true,
    errorCode: env.provider === 'openai' ? 'openai_credentials_missing' : null,
    organizationId: options.organizationId ?? null,
    projectId: options.projectId ?? null,
    createdAt: new Date()
  });

  return {
    ...validated,
    adapter: 'deterministic_dev',
    requestedProvider: env.provider,
    fallbackReason: env.provider === 'openai'
      ? 'OpenAI requested but not configured; used labeled deterministic ops package.'
      : null,
    promptVersion: baseline.promptVersion
  };
}
