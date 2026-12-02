import { z } from 'zod';
import {
  scoreProposalDeterministic,
  type DeterministicProposalScore,
  type DeterministicProposalScoreInput
} from '@blinkera/domain/proposal-scoring';
import { readAiEnvironment, type AiEnvironment } from './config';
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
 * Proposal evaluation with optional OpenAI enrichment.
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
                'You are Blinkera proposal evaluation for ops.',
                'Return JSON: totalScore, criteria[6] with keys technicalCompliance, priceCompetitiveness, providerReliability, deliveryTimeline, experienceCertifications, commercialTerms (weights must sum 100), risks, summary.',
                'Do not invent certifications or completed work.',
                'Do not declare a winner or award the project.'
              ].join(' ')
            },
            {
              role: 'user',
              content: JSON.stringify({
                proposal: input,
                deterministicBaseline: baseline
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
        throw new Error('Empty evaluation content');
      }
      const parsed = aiProposalScoreSchema.safeParse(JSON.parse(content));
      if (!parsed.success) {
        throw new Error('Invalid evaluation JSON');
      }
      const weightSum = parsed.data.criteria.reduce((sum, row) => sum + row.weight, 0);
      if (weightSum !== 100) {
        throw new Error('Evaluation weights must sum to 100');
      }

      await usage.record({
        provider: 'openai',
        model: env.model,
        promptVersion,
        requestType: 'proposal_evaluation',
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
        adapter: 'openai',
        totalScore: parsed.data.totalScore,
        criteria: parsed.data.criteria,
        risks: parsed.data.risks,
        summary: `${parsed.data.summary} (OpenAI-assisted; human award required.)`,
        requestedProvider: 'openai',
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
        errorCode: 'openai_proposal_eval_fallback',
        organizationId: options.organizationId ?? null,
        projectId: options.projectId ?? null,
        createdAt: new Date()
      });
      return {
        ...baseline,
        requestedProvider: 'openai',
        fallbackReason: 'OpenAI proposal evaluation failed; used labeled deterministic scoring.',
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
    errorCode: env.provider === 'openai' ? 'openai_credentials_missing' : null,
    organizationId: options.organizationId ?? null,
    projectId: options.projectId ?? null,
    createdAt: new Date()
  });

  return {
    ...baseline,
    requestedProvider: env.provider,
    fallbackReason: env.provider === 'openai'
      ? 'OpenAI requested but not configured; used labeled deterministic scoring.'
      : null,
    promptVersion: promptVersionLabel('project-analysis.v2')
  };
}
