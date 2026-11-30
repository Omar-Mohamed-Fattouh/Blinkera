import {
  buildDeterministicProjectAnalysis,
  type DeterministicProjectAnalysis,
  type ProjectAnalysisInput
} from '@blinkera/domain/project-analysis';
import { readAiEnvironment, type AiEnvironment } from './config';
import { createMemoryAiUsageRecorder, type AiUsageRecorder } from './usage';

export const projectAnalysisPromptVersion = 'project-analysis.v1';

export type ProjectAnalysisResult =
  | {
      status: 'ok';
      analysis: DeterministicProjectAnalysis;
      requestedProvider: AiEnvironment['provider'];
      usedProvider: 'deterministic_dev';
      fallbackReason: string | null;
    }
  | {
      status: 'unavailable';
      requestedProvider: 'openai';
      reason: string;
    };

export type AnalyzeProjectOptions = {
  environment?: Readonly<Record<string, string | undefined>>;
  usage?: AiUsageRecorder;
  organizationId?: string | null;
  projectId?: string | null;
};

/**
 * Provider-independent project analysis entry point.
 * Live OpenAI calls are not fabricated: without credentials the deterministic adapter runs
 * and the fallback is labeled, or openai is reported unavailable when forced without a key.
 */
export async function analyzeProjectRequest(
  input: ProjectAnalysisInput,
  options: AnalyzeProjectOptions = {}
): Promise<ProjectAnalysisResult> {
  const env = readAiEnvironment(options.environment ?? process.env);
  const usage = options.usage ?? createMemoryAiUsageRecorder();
  const started = Date.now();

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
      errorCode: 'openai_adapter_not_wired',
      organizationId: options.organizationId ?? null,
      projectId: options.projectId ?? null,
      createdAt: new Date()
    });
    return {
      status: 'unavailable',
      requestedProvider: 'openai',
      reason:
        'OpenAI credentials are present but the live model adapter is not wired yet. Refusing to fabricate AI output.'
    };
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
