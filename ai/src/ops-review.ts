import { z } from 'zod';
import { buildDeterministicProjectAnalysis } from '@blinkera/domain/project-analysis';
import { readAiEnvironment, type AiEnvironment } from './config';
import { generateLiveJson, isLiveLlmConfigured, isLiveLlmProvider } from './live-llm';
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
  adapter: 'deterministic_dev' | 'openai' | 'gemini';
  requestedProvider: AiEnvironment['provider'];
  fallbackReason: string | null;
  promptVersion: string;
};

function clipText(value: string, max: number): string {
  const trimmed = value.trim().replace(/\s+/g, ' ');
  if (trimmed.length <= max) {
    return trimmed;
  }
  return `${trimmed.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

function clipList(values: string[], maxItems: number, maxChars: number): string[] {
  return values
    .map((value) => clipText(value, maxChars))
    .filter((value) => value.length > 0)
    .slice(0, maxItems);
}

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
  const missing = analysis.items
    .filter((item) => item.kind === 'missing' || item.kind === 'question')
    .map((item) => item.content);
  const risks = analysis.items.filter((item) => item.kind === 'risk').map((item) => item.content);
  const categories = [
    analysis.suggestedCategorySlug,
    ...analysis.suggestedRequirements.map((row) => row.categorySlug)
  ].filter((value): value is string => Boolean(value));

  const budgetNote = input.budget.trim()
    ? `Customer budget note on file: ${clipText(input.budget, 480)}. Treat as a constraint, not a quote.`
    : 'No budget note provided — ask before publishing priced opportunities.';

  return {
    adapter: 'deterministic_dev',
    requestedProvider: 'deterministic_dev',
    fallbackReason: null,
    promptVersion: promptVersionLabel('project-analysis.v2'),
    projectSummary: clipText(input.analysisSummary?.trim() || analysis.summary, 1000),
    customerObjective: clipText(input.objective, 800),
    budgetInterpretation: clipText(budgetNote, 600),
    missingInformation: clipList(missing, 12, 300),
    contradictions: [],
    suggestedCategories: clipList([...new Set(categories)], 8, 80),
    suggestedQuestions: clipList(
      analysis.items.filter((item) => item.kind === 'question').map((item) => item.content),
      10,
      300
    ),
    risks: clipList(risks, 10, 300),
    publishingStrategy: clipText(
      input.requirementTitles && input.requirementTitles.length > 0
        ? `Publish one opportunity per approved requirement (${input.requirementTitles.length} currently listed). Do not auto-publish AI suggestions.`
        : 'Review AI-suggested requirements, approve/edit/reject, then prepare one opportunity per approved need.',
      800
    ),
    honesty: clipText(
      'Ops review package is advisory. Humans must approve before prepare/publish. Deterministic baseline unless a live model validates.',
      400
    )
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

  if (isLiveLlmProvider(env.provider) && isLiveLlmConfigured(env)) {
    try {
      const live = await generateLiveJson({
        env,
        temperature: 0,
        system: [
          'You are Blinkera Operations Copilot.',
          'Return JSON with keys: projectSummary, customerObjective, budgetInterpretation, missingInformation, contradictions, suggestedCategories, suggestedQuestions, risks, publishingStrategy, honesty.',
          'Do not invent providers, prices, or certifications.',
          'Do not instruct auto-publish.'
        ].join(' '),
        user: JSON.stringify({
          project: input,
          deterministicBaseline: validated
        })
      });
      const raw = JSON.parse(live.content) as Record<string, unknown>;
      const normalized = {
        ...raw,
        projectSummary: typeof raw.projectSummary === 'string' ? clipText(raw.projectSummary, 1000) : raw.projectSummary,
        customerObjective: typeof raw.customerObjective === 'string' ? clipText(raw.customerObjective, 800) : raw.customerObjective,
        budgetInterpretation: typeof raw.budgetInterpretation === 'string' ? clipText(raw.budgetInterpretation, 600) : raw.budgetInterpretation,
        publishingStrategy: typeof raw.publishingStrategy === 'string' ? clipText(raw.publishingStrategy, 800) : raw.publishingStrategy,
        honesty: typeof raw.honesty === 'string' ? clipText(raw.honesty, 400) : raw.honesty,
        missingInformation: Array.isArray(raw.missingInformation)
          ? clipList(raw.missingInformation.map(String), 12, 300)
          : raw.missingInformation,
        contradictions: Array.isArray(raw.contradictions)
          ? clipList(raw.contradictions.map(String), 8, 300)
          : raw.contradictions,
        suggestedCategories: Array.isArray(raw.suggestedCategories)
          ? clipList(raw.suggestedCategories.map(String), 8, 80)
          : raw.suggestedCategories,
        suggestedQuestions: Array.isArray(raw.suggestedQuestions)
          ? clipList(raw.suggestedQuestions.map(String), 10, 300)
          : raw.suggestedQuestions,
        risks: Array.isArray(raw.risks) ? clipList(raw.risks.map(String), 10, 300) : raw.risks
      };
      const parsed = opsReviewSchema.safeParse(normalized);
      if (!parsed.success) {
        throw new Error('Invalid ops review JSON');
      }
      await usage.record({
        provider: live.provider,
        model: live.model,
        promptVersion: baseline.promptVersion,
        requestType: 'ops_review_package',
        inputTokens: live.inputTokens,
        outputTokens: live.outputTokens,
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
        adapter: live.provider,
        requestedProvider: env.provider,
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
        errorCode: 'live_llm_ops_review_fallback',
        organizationId: options.organizationId ?? null,
        projectId: options.projectId ?? null,
        createdAt: new Date()
      });
      return {
        ...validated,
        adapter: 'deterministic_dev',
        requestedProvider: env.provider,
        fallbackReason: `${env.provider} ops review failed; used labeled deterministic package.`,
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
    errorCode: env.provider === 'openai'
      ? 'openai_credentials_missing'
      : env.provider === 'gemini'
        ? 'gemini_credentials_missing'
        : null,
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
      : env.provider === 'gemini'
        ? 'Gemini requested but not configured; used labeled deterministic ops package.'
        : null,
    promptVersion: baseline.promptVersion
  };
}
