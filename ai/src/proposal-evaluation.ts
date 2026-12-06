import { z } from 'zod';
import {
  scoreProposalDeterministic,
  type DeterministicProposalScore,
  type DeterministicProposalScoreInput
} from '@blinkera/domain/proposal-scoring';
import { readAiEnvironment, type AiEnvironment } from './config';
import { generateLiveJson, isLiveLlmConfigured, isLiveLlmProvider } from './live-llm';
import { promptVersionLabel } from './prompt-registry';
import { createMemoryAiUsageRecorder, type AiUsageRecorder } from './usage';

const aiProposalScoreSchema = z.object({
  totalScore: z.number().int().min(0).max(100),
  criteria: z.array(z.object({
    key: z.enum([
      'technicalCompliance',
      'priceCompetitiveness',
      'providerReliability',
      'deliveryTimeline',
      'experienceCertifications',
      'commercialTerms'
    ]),
    weight: z.number().int().min(0).max(100),
    score: z.number().min(0).max(100),
    explanation: z.string().min(1).max(400)
  })).min(6).max(6),
  risks: z.array(z.string().max(300)).max(12),
  summary: z.string().min(8).max(1000)
});

export type ProposalEvaluationResult = DeterministicProposalScore & {
  requestedProvider: AiEnvironment['provider'];
  fallbackReason: string | null;
  promptVersion: string;
};

/**
 * Proposal evaluation with optional OpenAI/Gemini enrichment.
 * Always returns explainable criteria; never awards work.
 */
export async function evaluateProposalWithAi(
  input: DeterministicProposalScoreInput,
  options: {
    environment?: Readonly<Record<string, string | undefined>>;
    usage?: AiUsageRecorder;
    organizationId?: string | null;
    projectId?: string | null;
  } = {}
): Promise<ProposalEvaluationResult> {
  const env = readAiEnvironment(options.environment ?? process.env);
  const usage = options.usage ?? createMemoryAiUsageRecorder();
  const started = Date.now();
  const baseline = scoreProposalDeterministic(input);
  const promptVersion = 'proposal-evaluation.v1';

  if (isLiveLlmProvider(env.provider) && isLiveLlmConfigured(env)) {
    try {
      const live = await generateLiveJson({
        env,
        temperature: 0,
        system: [
          'You are Blinkera proposal evaluation for ops.',
          'Return JSON: totalScore, criteria[6] with keys technicalCompliance, priceCompetitiveness, providerReliability, deliveryTimeline, experienceCertifications, commercialTerms (weights must sum 100), risks, summary.',
          'Do not invent certifications or completed work.',
          'Do not declare a winner or award the project.'
        ].join(' '),
        user: JSON.stringify({
          proposal: input,
          deterministicBaseline: baseline
        })
      });
      const parsed = aiProposalScoreSchema.safeParse(JSON.parse(live.content));
      if (!parsed.success) {
        throw new Error('Invalid evaluation JSON');
      }
      const weightSum = parsed.data.criteria.reduce((sum, row) => sum + row.weight, 0);
      if (weightSum !== 100) {
        throw new Error('Evaluation weights must sum to 100');
      }

      await usage.record({
        provider: live.provider,
        model: live.model,
        promptVersion,
        requestType: 'proposal_evaluation',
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
        adapter: live.provider,
        totalScore: parsed.data.totalScore,
        criteria: parsed.data.criteria,
        risks: parsed.data.risks,
        summary: `${parsed.data.summary} (${live.provider}-assisted; human award required.)`,
        requestedProvider: env.provider,
        fallbackReason: null,
        promptVersion
      };
    } catch {
      await usage.record({
        provider: 'deterministic_dev',
        model: null,
        promptVersion,
        requestType: 'proposal_evaluation',
        inputTokens: null,
        outputTokens: null,
        estimatedCostUsd: null,
        durationMs: Date.now() - started,
        success: true,
        errorCode: 'live_llm_proposal_eval_fallback',
        organizationId: options.organizationId ?? null,
        projectId: options.projectId ?? null,
        createdAt: new Date()
      });
      return {
        ...baseline,
        requestedProvider: env.provider,
        fallbackReason: `${env.provider} proposal evaluation failed; used labeled deterministic scoring.`,
        promptVersion
      };
    }
  }

  await usage.record({
    provider: 'deterministic_dev',
    model: null,
    promptVersion,
    requestType: 'proposal_evaluation',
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
    ...baseline,
    requestedProvider: env.provider,
    fallbackReason: env.provider === 'openai'
      ? 'OpenAI requested but not configured; used labeled deterministic scoring.'
      : env.provider === 'gemini'
        ? 'Gemini requested but not configured; used labeled deterministic scoring.'
        : null,
    promptVersion: promptVersionLabel('project-analysis.v2')
  };
}
