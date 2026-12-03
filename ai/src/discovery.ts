import { z } from 'zod';
import {
  assessDiscoveryCompleteness,
  discoveryAnswerSchema,
  discoveryDimensions,
  selectNextDiscoveryQuestion,
  type DiscoveryAnswer,
  type DiscoveryDimension,
  type DiscoveryQuestion
} from '@blinkera/domain/business-discovery';
import { readAiEnvironment, type AiEnvironment } from './config';
import { promptVersionLabel, getPrompt } from './prompt-registry';
import { createMemoryAiUsageRecorder, type AiUsageRecorder } from './usage';

const discoveryTurnSchema = z.object({
  summary: z.string().min(1).max(800),
  nextQuestion: z.object({
    id: z.string().min(2).max(80),
    dimension: z.string().min(2).max(40),
    prompt: z.string().min(4).max(400),
    whyItMatters: z.string().min(4).max(400),
    essential: z.boolean(),
    options: z.array(z.string().max(120)).max(8).optional()
  }).nullable(),
  stageHint: z.string().max(64).optional()
});

export type DiscoveryTurnResult = {
  status: 'ok';
  adapter: 'deterministic_dev' | 'openai';
  requestedProvider: AiEnvironment['provider'];
  fallbackReason: string | null;
  promptVersion: string;
  summary: string;
  nextQuestion: DiscoveryQuestion | null;
  completeness: ReturnType<typeof assessDiscoveryCompleteness>;
  answers: DiscoveryAnswer[];
};

export type RunDiscoveryTurnInput = {
  idea: string;
  answers: DiscoveryAnswer[];
  latestAnswer?: {
    questionId: string;
    question: string;
    dimension: string;
    answer: string;
    skipped?: boolean;
  };
};

function mergeAnswers(input: RunDiscoveryTurnInput): DiscoveryAnswer[] {
  const base = [...input.answers];
  if (!input.latestAnswer) {
    return base;
  }
  const parsed = discoveryAnswerSchema.safeParse({
    dimension: input.latestAnswer.dimension,
    questionId: input.latestAnswer.questionId,
    question: input.latestAnswer.question,
    answer: input.latestAnswer.answer,
    skipped: Boolean(input.latestAnswer.skipped),
    source: 'customer_confirmed'
  });
  if (!parsed.success) {
    return base;
  }
  const without = base.filter((row) => row.questionId !== parsed.data.questionId);
  return [...without, parsed.data];
}

function deterministicTurn(idea: string, answers: DiscoveryAnswer[]): Omit<DiscoveryTurnResult, 'requestedProvider' | 'fallbackReason'> {
  const completeness = assessDiscoveryCompleteness({ idea, answers });
  const next = selectNextDiscoveryQuestion({ idea, answers });
  const summary = next
    ? `Discovery ${completeness.score}% complete (${completeness.stage}). Next: clarify ${next.dimension}.`
    : `Discovery essentials complete (${completeness.stage}). Ready for blueprint review.`;
  return {
    status: 'ok',
    adapter: 'deterministic_dev',
    promptVersion: promptVersionLabel('business-discovery.turn.v1'),
    summary,
    nextQuestion: next,
    completeness,
    answers
  };
}

/**
 * One discovery turn: merge the latest answer, assess completeness, return next question.
 * OpenAI may refine wording when configured; structure always falls back to the deterministic bank.
 */
export async function runDiscoveryTurn(
  input: RunDiscoveryTurnInput,
  options: {
    environment?: Readonly<Record<string, string | undefined>>;
    usage?: AiUsageRecorder;
    organizationId?: string | null;
  } = {}
): Promise<DiscoveryTurnResult> {
  const env = readAiEnvironment(options.environment ?? process.env);
  const usage = options.usage ?? createMemoryAiUsageRecorder();
  const started = Date.now();
  const answers = mergeAnswers(input);
  const baseline = deterministicTurn(input.idea, answers);
  const prompt = getPrompt('business-discovery.turn.v1');

  if (env.provider !== 'openai' || !env.openaiConfigured) {
    const fallbackReason = env.provider === 'openai'
      ? 'OpenAI requested but OPENAI_API_KEY missing; used labeled deterministic discovery.'
      : null;
    await usage.record({
      provider: 'deterministic_dev',
      model: null,
      promptVersion: baseline.promptVersion,
      requestType: 'business_discovery_turn',
      inputTokens: null,
      outputTokens: null,
      estimatedCostUsd: null,
      durationMs: Date.now() - started,
      success: true,
      errorCode: fallbackReason ? 'openai_credentials_missing' : null,
      organizationId: options.organizationId ?? null,
      projectId: null,
      createdAt: new Date()
    });
    return {
      ...baseline,
      requestedProvider: env.provider,
      fallbackReason
    };
  }

  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.openaiApiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: env.model,
        temperature: prompt.modelHints.temperature,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: prompt.systemInstructions.join(' ') },
          {
            role: 'user',
            content: JSON.stringify({
              idea: input.idea,
              answers,
              completeness: baseline.completeness,
              deterministicNext: baseline.nextQuestion,
              rules: [
                'Prefer the deterministic next question when present (including clarify_* follow-ups).',
                'You may rephrase the prompt for clarity in the buyer language (EN or AR).',
                'Keep asking while completeness.stage is DISCOVERY_IN_PROGRESS or NEEDS_CLARIFICATION.',
                'Only set nextQuestion null when stage is BLUEPRINT_READY_FOR_REVIEW.',
                'Do not invent facts, prices, suppliers, or profits.'
              ]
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
      throw new Error('OpenAI returned empty content');
    }
    const parsed = discoveryTurnSchema.safeParse(JSON.parse(content));
    if (!parsed.success) {
      throw new Error('OpenAI discovery JSON invalid');
    }

    await usage.record({
      provider: 'openai',
      model: env.model,
      promptVersion: baseline.promptVersion,
      requestType: 'business_discovery_turn',
      inputTokens: payload.usage?.prompt_tokens ?? null,
      outputTokens: payload.usage?.completion_tokens ?? null,
      estimatedCostUsd: null,
      durationMs: Date.now() - started,
      success: true,
      errorCode: null,
      organizationId: options.organizationId ?? null,
      projectId: null,
      createdAt: new Date()
    });

    const dimensionCandidate = parsed.data.nextQuestion?.dimension;
    const dimension: DiscoveryDimension = discoveryDimensions.includes(dimensionCandidate as DiscoveryDimension)
      ? (dimensionCandidate as DiscoveryDimension)
      : (baseline.nextQuestion?.dimension ?? 'goal');
    const nextQuestion: DiscoveryQuestion | null = parsed.data.nextQuestion
      ? {
          id: parsed.data.nextQuestion.id,
          dimension,
          prompt: parsed.data.nextQuestion.prompt,
          whyItMatters: parsed.data.nextQuestion.whyItMatters,
          essential: parsed.data.nextQuestion.essential,
          options: parsed.data.nextQuestion.options
        }
      : baseline.nextQuestion;

    return {
      status: 'ok',
      adapter: 'openai',
      requestedProvider: 'openai',
      fallbackReason: null,
      promptVersion: baseline.promptVersion,
      summary: parsed.data.summary,
      // Keep asking past essentials while clarity gaps / vague answers remain.
      nextQuestion: baseline.completeness.stage === 'BLUEPRINT_READY_FOR_REVIEW'
        ? null
        : (nextQuestion ?? baseline.nextQuestion),
      completeness: baseline.completeness,
      answers
    };
  } catch {
    await usage.record({
      provider: 'deterministic_dev',
      model: null,
      promptVersion: baseline.promptVersion,
      requestType: 'business_discovery_turn',
      inputTokens: null,
      outputTokens: null,
      estimatedCostUsd: null,
      durationMs: Date.now() - started,
      success: true,
      errorCode: 'openai_discovery_fallback',
      organizationId: options.organizationId ?? null,
      projectId: null,
      createdAt: new Date()
    });
    return {
      ...baseline,
      requestedProvider: 'openai',
      fallbackReason: 'OpenAI discovery failed validation or transport; used labeled deterministic discovery.'
    };
  }
}
