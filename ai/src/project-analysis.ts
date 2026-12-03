import { z } from 'zod';
import {
  buildDeterministicProjectAnalysis,
  type DeterministicProjectAnalysis,
  type ProjectAnalysisInput
} from '@blinkera/domain/project-analysis';
import { categoryCatalog } from '@blinkera/domain/categories';
import { readAiEnvironment, type AiEnvironment } from './config';
import { createMemoryAiUsageRecorder, type AiUsageRecorder } from './usage';

export const projectAnalysisPromptVersion = 'project-analysis.v2';
export const pythonNlpPromptVersion = 'python-nlp.category-v1';

type StructuredAnalysis = {
  adapter: 'deterministic_dev' | 'openai' | 'python_nlp';
  summary: string;
  suggestedCategorySlug: string | null;
  completenessScore: number;
  items: DeterministicProjectAnalysis['items'];
  suggestedRequirements: DeterministicProjectAnalysis['suggestedRequirements'];
};

export type ProjectAnalysisResult =
  | {
      status: 'ok';
      analysis: StructuredAnalysis;
      requestedProvider: AiEnvironment['provider'];
      usedProvider: 'deterministic_dev' | 'openai' | 'python_nlp';
      fallbackReason: string | null;
    }
  | {
      status: 'unavailable';
      requestedProvider: 'openai' | 'python_nlp';
      reason: string;
    };

export type AnalyzeProjectOptions = {
  environment?: Readonly<Record<string, string | undefined>>;
  usage?: AiUsageRecorder;
  organizationId?: string | null;
  projectId?: string | null;
};

const suggestedRequirementSchema = z.object({
  title: z.string().min(2).max(160),
  description: z.string().max(2000).optional().default(''),
  categorySlug: z.string().max(80).nullable().optional(),
  category_slug: z.string().max(80).nullable().optional(),
  priority: z.enum(['critical', 'high', 'medium', 'low', 'optional']).optional().default('medium'),
  origin: z.enum(['customer_provided', 'ai_inferred', 'ai_assumption', 'ops_added']).optional().default('ai_inferred'),
  confidence: z.number().int().min(0).max(100).optional().default(50),
  reason: z.string().min(8).max(600)
});

const structuredAnalysisSchema = z.object({
  summary: z.string().min(1).max(1000),
  suggestedCategorySlug: z.string().max(80).nullable().optional(),
  suggested_category_slug: z.string().max(80).nullable().optional(),
  completenessScore: z.number().int().min(0).max(100).optional(),
  completeness_score: z.number().int().min(0).max(100).optional(),
  items: z.array(z.object({
    kind: z.enum(['confirmed', 'suggested', 'missing', 'question', 'risk']),
    content: z.string().min(1).max(2000),
    decision: z.enum(['pending', 'accepted', 'rejected'])
  })).min(1).max(40),
  suggestedRequirements: z.array(suggestedRequirementSchema).max(8).optional(),
  suggested_requirements: z.array(suggestedRequirementSchema).max(8).optional()
});

/**
 * Provider-independent project analysis entry point.
 * Live OpenAI / Python NLP calls are not fabricated: missing credentials or service
 * availability fall back to labeled deterministic_dev or return unavailable.
 */
export async function analyzeProjectRequest(
  input: ProjectAnalysisInput,
  options: AnalyzeProjectOptions = {}
): Promise<ProjectAnalysisResult> {
  const env = readAiEnvironment(options.environment ?? process.env);
  const usage = options.usage ?? createMemoryAiUsageRecorder();
  const started = Date.now();

  if (env.provider === 'python_nlp') {
    if (!env.nlpConfigured || !env.nlpServiceUrl) {
      const analysis = buildDeterministicProjectAnalysis(input);
      const fallbackReason =
        'python_nlp was requested but BLINKERA_NLP_URL is not configured. Used labeled deterministic_dev fallback.';
      await usage.record({
        provider: 'deterministic_dev',
        model: null,
        promptVersion: pythonNlpPromptVersion,
        requestType: 'project_analysis',
        inputTokens: null,
        outputTokens: null,
        estimatedCostUsd: null,
        durationMs: Date.now() - started,
        success: true,
        errorCode: 'nlp_service_url_missing',
        organizationId: options.organizationId ?? null,
        projectId: options.projectId ?? null,
        createdAt: new Date()
      });
      return {
        status: 'ok',
        analysis: {
          ...analysis,
          summary: `${analysis.summary} ${fallbackReason}`
        },
        requestedProvider: 'python_nlp',
        usedProvider: 'deterministic_dev',
        fallbackReason
      };
    }

    try {
      const response = await fetch(`${env.nlpServiceUrl.replace(/\/$/, '')}/v1/analyze/project`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: input.name,
          objective: input.objective,
          budget: input.budget,
          deadline: input.deadline,
          attached_draft_objectives: input.attachedDraftObjectives ?? []
        })
      });
      if (!response.ok) {
        throw new Error(`Python NLP returned HTTP ${response.status}`);
      }

      const payload: unknown = await response.json();
      const parsed = structuredAnalysisSchema.safeParse(payload);
      if (!parsed.success) {
        throw new Error('Python NLP returned invalid project-analysis JSON.');
      }

      const suggestedCategorySlug =
        parsed.data.suggestedCategorySlug
        ?? parsed.data.suggested_category_slug
        ?? null;
      const completenessScore =
        parsed.data.completenessScore
        ?? parsed.data.completeness_score
        ?? 0;
      const modelVersion =
        payload
        && typeof payload === 'object'
        && 'model_version' in payload
        && typeof (payload as { model_version?: unknown }).model_version === 'string'
          ? (payload as { model_version: string }).model_version
          : 'python_nlp';

      await usage.record({
        provider: 'python_nlp',
        model: modelVersion,
        promptVersion: pythonNlpPromptVersion,
        requestType: 'project_analysis',
        inputTokens: null,
        outputTokens: null,
        estimatedCostUsd: null,
        durationMs: Date.now() - started,
        success: true,
        errorCode: null,
        organizationId: options.organizationId ?? null,
        projectId: options.projectId ?? null,
        createdAt: new Date()
      });

      const nlpRequirements = (parsed.data.suggested_requirements ?? parsed.data.suggestedRequirements ?? [])
        .map((row) => ({
          title: row.title,
          description: row.description ?? '',
          categorySlug: row.category_slug ?? row.categorySlug ?? null,
          priority: row.priority ?? 'medium',
          origin: row.origin ?? 'ai_inferred',
          confidence: row.confidence ?? 50,
          reason: row.reason
        }));
      const requirementHints = nlpRequirements.length > 0
        ? nlpRequirements
        : buildDeterministicProjectAnalysis(input).suggestedRequirements;
      return {
        status: 'ok',
        analysis: {
          adapter: 'python_nlp',
          summary: parsed.data.summary,
          suggestedCategorySlug,
          completenessScore,
          items: parsed.data.items,
          suggestedRequirements: requirementHints
        },
        requestedProvider: 'python_nlp',
        usedProvider: 'python_nlp',
        fallbackReason: nlpRequirements.length > 0
          ? null
          : 'python_nlp response omitted suggested_requirements; grafted labeled deterministic pack.'
      };
    } catch (error) {
      await usage.record({
        provider: 'python_nlp',
        model: 'python_nlp',
        promptVersion: pythonNlpPromptVersion,
        requestType: 'project_analysis',
        inputTokens: null,
        outputTokens: null,
        estimatedCostUsd: null,
        durationMs: Date.now() - started,
        success: false,
        errorCode: error instanceof Error ? error.message.slice(0, 80) : 'nlp_request_failed',
        organizationId: options.organizationId ?? null,
        projectId: options.projectId ?? null,
        createdAt: new Date()
      });
      return {
        status: 'unavailable',
        requestedProvider: 'python_nlp',
        reason: 'Python NLP analysis failed; no AI output was accepted.'
      };
    }
  }

  if (env.provider === 'openai' && !env.openaiConfigured) {
    const analysis = buildDeterministicProjectAnalysis(input);
    const fallbackReason =
      'OpenAI was requested but OPENAI_API_KEY is not configured. Used labeled deterministic_dev fallback.';
    await usage.record({
      provider: 'deterministic_dev',
      model: null,
      promptVersion: projectAnalysisPromptVersion,
      requestType: 'project_analysis',
      inputTokens: null,
      outputTokens: null,
      estimatedCostUsd: null,
      durationMs: Date.now() - started,
      success: true,
      errorCode: 'openai_credentials_missing',
      organizationId: options.organizationId ?? null,
      projectId: options.projectId ?? null,
      createdAt: new Date()
    });
    return {
      status: 'ok',
      analysis: {
        ...analysis,
        summary: `${analysis.summary} ${fallbackReason}`
      },
      requestedProvider: 'openai',
      usedProvider: 'deterministic_dev',
      fallbackReason
    };
  }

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
                'You are Blinkera marketplace analysis for B2B sourcing.',
                'Return only JSON with keys: summary, suggestedCategorySlug, completenessScore, items.',
                'Do not invent facts that are absent from the brief.',
                'Item kinds: confirmed | suggested | missing | question | risk.',
                'Item decisions: accepted for confirmed facts from the brief; pending for suggestions/questions/missing/risk.',
                'Always recommend one suggestedCategorySlug from the provided catalog for provider matching.',
                'Explain what providers must supply (MOQ, pricing, lead time, capability, certifications) so ops can publish a category-matched opportunity.',
                'Keep each item content under 2000 characters. Keep summary under 1000 characters.',
                'completenessScore is 0-100 based on readiness for provider matching.'
              ].join(' ')
            },
            {
              role: 'user',
              content: JSON.stringify({
                project: {
                  name: input.name,
                  objective: input.objective,
                  budget: input.budget,
                  deadline: input.deadline,
                  attachedDraftObjectives: input.attachedDraftObjectives ?? []
                },
                categoryCatalog: categoryCatalog.map((category) => ({
                  slug: category.slug,
                  label: category.label
                })),
                goals: [
                  'Extract what the buyer needs',
                  'Flag missing fields providers need to quote',
                  'Recommend the best opportunity category for matching listed providers',
                  'Draft what the ops public brief should ask providers for'
                ]
              })
            }
          ]
        })
      });

      if (!response.ok) {
        throw new Error(`OpenAI returned HTTP ${response.status}`);
      }

      const payload = await response.json() as {
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { prompt_tokens?: number; completion_tokens?: number };
      };
      const content = payload.choices?.[0]?.message?.content;
      if (!content) {
        throw new Error('OpenAI returned no JSON content.');
      }

      const parsed = z.object({
        summary: z.string().min(1).max(1000),
        suggestedCategorySlug: z.string().max(80).nullable(),
        completenessScore: z.number().int().min(0).max(100),
        items: z.array(z.object({
          kind: z.enum(['confirmed', 'suggested', 'missing', 'question', 'risk']),
          content: z.string().min(1).max(2000),
          decision: z.enum(['pending', 'accepted', 'rejected'])
        })).min(4).max(40)
      }).safeParse(JSON.parse(content));
      if (!parsed.success) {
        throw new Error('OpenAI returned invalid project-analysis JSON.');
      }

      await usage.record({
        provider: 'openai',
        model: env.model,
        promptVersion: projectAnalysisPromptVersion,
        requestType: 'project_analysis',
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

      const graftedRequirements = buildDeterministicProjectAnalysis(input).suggestedRequirements;
      const graftNote =
        'Multi-requirement pack grafted from labeled deterministic_dev (OpenAI items validated separately).';
      return {
        status: 'ok',
        analysis: {
          adapter: 'openai',
          ...parsed.data,
          summary: `${parsed.data.summary} ${graftNote}`.trim().slice(0, 1000),
          suggestedRequirements: graftedRequirements
        },
        requestedProvider: 'openai',
        usedProvider: 'openai',
        fallbackReason: graftNote
      };
    } catch (error) {
      await usage.record({
        provider: 'openai',
        model: env.model,
        promptVersion: projectAnalysisPromptVersion,
        requestType: 'project_analysis',
        inputTokens: null,
        outputTokens: null,
        estimatedCostUsd: null,
        durationMs: Date.now() - started,
        success: false,
        errorCode: error instanceof Error ? error.message.slice(0, 80) : 'openai_request_failed',
        organizationId: options.organizationId ?? null,
        projectId: options.projectId ?? null,
        createdAt: new Date()
      });
      return {
        status: 'unavailable',
        requestedProvider: 'openai',
        reason: 'OpenAI live analysis failed; no AI output was accepted.'
      };
    }
  }

  const analysis = buildDeterministicProjectAnalysis(input);
  await usage.record({
    provider: 'deterministic_dev',
    model: null,
    promptVersion: projectAnalysisPromptVersion,
    requestType: 'project_analysis',
    inputTokens: null,
    outputTokens: null,
    estimatedCostUsd: null,
    durationMs: Date.now() - started,
    success: true,
    errorCode: null,
    organizationId: options.organizationId ?? null,
    projectId: options.projectId ?? null,
    createdAt: new Date()
  });

  return {
    status: 'ok',
    analysis,
    requestedProvider: 'deterministic_dev',
    usedProvider: 'deterministic_dev',
    fallbackReason: null
  };
}
