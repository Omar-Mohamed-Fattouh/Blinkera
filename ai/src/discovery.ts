import { z } from 'zod';
import {
  assessDiscoveryCompleteness,
  discoveryAnswerSchema,
  discoveryDimensions,
  discoveryQuestionBank,
  selectNextDiscoveryQuestion,
  type DiscoveryAnswer,
  type DiscoveryDimension,
  type DiscoveryQuestion
} from '@blinkera/domain/business-discovery';
import { readAiEnvironment, sanitizeAiErrorMessage, type AiEnvironment } from './config';
import { asBoolean, clipStringArray, clipText } from './json-normalize';
import { generateLiveJson, isLiveLlmConfigured, isLiveLlmProvider } from './live-llm';
import { estimateUsdCost } from './pricing';
import { promptVersionLabel, getPrompt } from './prompt-registry';
import { createMemoryAiUsageRecorder, type AiUsageRecorder } from './usage';

const discoveryFactSchema = z.object({
  key: z.string().min(1).max(80),
  value: z.string().min(1).max(400),
  provenance: z.enum([
    'customer_confirmed',
    'ai_suggested',
    'inferred',
    'unknown',
    'requires_confirmation'
  ])
});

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
  stageHint: z.string().max(64).optional(),
  suggestedAnswerChips: z.array(z.string().max(120)).max(8).optional(),
  extractedFacts: z.array(discoveryFactSchema).max(20).optional(),
  missingInfo: z.array(z.string().max(200)).max(12).optional(),
  stopReason: z.string().max(200).optional()
});

export type DiscoveryTurnResult = {
  status: 'ok';
  adapter: 'deterministic_dev' | 'openai' | 'gemini';
  requestedProvider: AiEnvironment['provider'];
  fallbackReason: string | null;
  promptVersion: string;
  summary: string;
  nextQuestion: DiscoveryQuestion | null;
  completeness: ReturnType<typeof assessDiscoveryCompleteness>;
  answers: DiscoveryAnswer[];
  suggestedAnswerChips: string[];
  extractedFacts: Array<z.infer<typeof discoveryFactSchema>>;
  missingInfo: string[];
  stopReason: string | null;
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
  researchContext?: string | null;
};

function isDontKnow(answer: string): boolean {
  const normalized = answer.trim().toLowerCase();
  return normalized === "i don't know"
    || normalized === 'i dont know'
    || normalized === 'not sure'
    || normalized === 'مش عارف'
    || normalized === 'مش عارفة'
    || normalized === 'لست متأكدا'
    || normalized === 'لست متأكدة';
}

function mergeAnswers(input: RunDiscoveryTurnInput): DiscoveryAnswer[] {
  const base = [...input.answers];
  if (!input.latestAnswer) {
    return base;
  }
  const source = input.latestAnswer.skipped || isDontKnow(input.latestAnswer.answer)
    ? 'unknown'
    : 'customer_confirmed';
  const parsed = discoveryAnswerSchema.safeParse({
    dimension: input.latestAnswer.dimension,
    questionId: input.latestAnswer.questionId,
    question: input.latestAnswer.question,
    answer: input.latestAnswer.answer,
    skipped: Boolean(input.latestAnswer.skipped),
    source
  });
  if (!parsed.success) {
    return base;
  }
  const without = base.filter((row) => row.questionId !== parsed.data.questionId);
  return [...without, parsed.data];
}

function answeredDimensions(answers: DiscoveryAnswer[]): Set<string> {
  return new Set(
    answers
      .filter((row) => !row.skipped && row.source === 'customer_confirmed')
      .map((row) => row.dimension)
  );
}

function bankIds(): Set<string> {
  return new Set(discoveryQuestionBank.map((q) => q.id));
}

function sanitizeAdaptiveQuestion(
  candidate: z.infer<typeof discoveryTurnSchema>['nextQuestion'],
  answers: DiscoveryAnswer[],
  baseline: DiscoveryQuestion | null
): DiscoveryQuestion | null {
  if (!candidate) {
    return baseline;
  }
  const dimensionCandidate = candidate.dimension;
  const dimension: DiscoveryDimension = discoveryDimensions.includes(dimensionCandidate as DiscoveryDimension)
    ? (dimensionCandidate as DiscoveryDimension)
    : (baseline?.dimension ?? 'goal');

  const confirmed = answeredDimensions(answers);
  // Adaptive questions may not repeat a fully confirmed dimension unless bank still needs it.
  if (confirmed.has(dimension) && !bankIds().has(candidate.id) && baseline && baseline.dimension !== dimension) {
    return baseline;
  }

  // Prefer bank id when OpenAI echoes an existing bank question.
  const bankHit = discoveryQuestionBank.find((q) => q.id === candidate.id);
  if (bankHit) {
    return {
      ...bankHit,
      prompt: candidate.prompt || bankHit.prompt,
      whyItMatters: candidate.whyItMatters || bankHit.whyItMatters,
      options: candidate.options ?? bankHit.options
    };
  }

  // Outside-bank adaptive question: only one at a time, non-essential by default.
  return {
    id: candidate.id.startsWith('adaptive_') ? candidate.id : `adaptive_${candidate.id}`.slice(0, 80),
    dimension,
    prompt: candidate.prompt,
    whyItMatters: candidate.whyItMatters,
    essential: false,
    options: candidate.options
  };
}

function deterministicTurn(idea: string, answers: DiscoveryAnswer[]): Omit<
  DiscoveryTurnResult,
  'requestedProvider' | 'fallbackReason'
> {
  const completeness = assessDiscoveryCompleteness({ idea, answers });
  const next = selectNextDiscoveryQuestion({ idea, answers });
  const summary = next
    ? `Discovery ${completeness.score}% complete (${completeness.stage}). Next: clarify ${next.dimension}.`
    : `Discovery essentials complete (${completeness.stage}). Ready for blueprint review.`;
  const missingInfo = completeness.missingEssentialQuestionIds.map((id) => `Missing essential: ${id}`);
  return {
    status: 'ok',
    adapter: 'deterministic_dev',
    promptVersion: promptVersionLabel('business-discovery.turn.v1'),
    summary,
    nextQuestion: next,
    completeness,
    answers,
    suggestedAnswerChips: next?.options ? [...next.options] : [],
    extractedFacts: [],
    missingInfo,
    stopReason: next ? null : 'essentials_complete'
  };
}

/**
 * One discovery turn: merge the latest answer, assess completeness, return next question.
 * OpenAI may refine wording and propose one adaptive follow-up; structure falls back to the bank.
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
  const researchContext = input.researchContext?.trim() || null;

  if (!isLiveLlmProvider(env.provider) || !isLiveLlmConfigured(env)) {
    const fallbackReason = env.provider === 'openai'
      ? 'OpenAI requested but OPENAI_API_KEY missing; used labeled deterministic discovery.'
      : env.provider === 'gemini'
        ? 'Gemini requested but GEMINI_API_KEY missing; used labeled deterministic discovery.'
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
      errorCode: fallbackReason
        ? (env.provider === 'gemini' ? 'gemini_credentials_missing' : 'openai_credentials_missing')
        : null,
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
    const live = await generateLiveJson({
      env,
      temperature: prompt.modelHints.temperature,
      system: prompt.systemInstructions.join(' '),
      user: JSON.stringify({
        idea: input.idea,
        answers,
        researchContext,
        completeness: baseline.completeness,
        deterministicNext: baseline.nextQuestion,
        rules: [
          'Prefer the deterministic next question when present (including clarify_* follow-ups).',
          'You may rephrase the prompt for clarity in the buyer language (EN or AR).',
          'You may propose ONE adaptive nextQuestion outside the bank only if essentials are covered and a material decision remains; prefix id with adaptive_.',
          'Do not repeat answered dimensions without a new material gap.',
          'Include suggestedAnswerChips when helpful.',
          'Label extractedFacts provenance honestly; never invent suppliers, prices, or profits.',
          'Keep asking while completeness.stage is DISCOVERY_IN_PROGRESS or NEEDS_CLARIFICATION.',
          'Only set nextQuestion null when stage is BLUEPRINT_READY_FOR_REVIEW.'
        ]
      })
    });
    const raw = JSON.parse(live.content) as Record<string, unknown>;
    const nextRaw = raw.nextQuestion && typeof raw.nextQuestion === 'object'
      ? raw.nextQuestion as Record<string, unknown>
      : null;
    const normalized = {
      summary: clipText(raw.summary, 800, baseline.summary),
      nextQuestion: nextRaw
        ? {
            id: clipText(nextRaw.id, 80, 'adaptive_followup'),
            dimension: clipText(nextRaw.dimension, 40, baseline.nextQuestion?.dimension ?? 'goal'),
            prompt: clipText(nextRaw.prompt, 400, baseline.nextQuestion?.prompt ?? 'What else matters?'),
            whyItMatters: clipText(
              nextRaw.whyItMatters,
              400,
              baseline.nextQuestion?.whyItMatters ?? 'Clarifies an open decision.'
            ),
            essential: asBoolean(nextRaw.essential, Boolean(baseline.nextQuestion?.essential)),
            options: clipStringArray(nextRaw.options, 8, 120)
          }
        : null,
      stageHint: raw.stageHint == null ? undefined : clipText(raw.stageHint, 64),
      suggestedAnswerChips: clipStringArray(raw.suggestedAnswerChips, 8, 120),
      extractedFacts: Array.isArray(raw.extractedFacts)
        ? raw.extractedFacts.slice(0, 20).map((row) => {
            const fact = row && typeof row === 'object' ? row as Record<string, unknown> : {};
            const allowed = new Set([
              'customer_confirmed',
              'ai_suggested',
              'inferred',
              'unknown',
              'requires_confirmation'
            ]);
            const provenanceRaw = clipText(fact.provenance, 40, 'requires_confirmation');
            const provenance = allowed.has(provenanceRaw) ? provenanceRaw : 'requires_confirmation';
            return {
              key: clipText(fact.key, 80, 'fact'),
              value: clipText(fact.value, 400, 'unspecified'),
              provenance
            };
          })
        : [],
      missingInfo: clipStringArray(raw.missingInfo, 12, 200),
      stopReason: raw.stopReason == null ? undefined : clipText(raw.stopReason, 200)
    };
    const parsed = discoveryTurnSchema.safeParse(normalized);
    if (!parsed.success) {
      throw new Error(`${live.provider} discovery JSON invalid`);
    }

    const estimatedCostUsd = estimateUsdCost({
      model: live.model,
      inputTokens: live.inputTokens,
      outputTokens: live.outputTokens
    });
    await usage.record({
      provider: live.provider,
      model: live.model,
      promptVersion: baseline.promptVersion,
      requestType: 'business_discovery_turn',
      inputTokens: live.inputTokens,
      outputTokens: live.outputTokens,
      estimatedCostUsd,
      durationMs: Date.now() - started,
      success: true,
      errorCode: null,
      organizationId: options.organizationId ?? null,
      projectId: null,
      createdAt: new Date()
    });

    const nextQuestion = baseline.completeness.stage === 'BLUEPRINT_READY_FOR_REVIEW'
      ? null
      : sanitizeAdaptiveQuestion(parsed.data.nextQuestion, answers, baseline.nextQuestion);

    return {
      status: 'ok',
      adapter: live.provider,
      requestedProvider: env.provider,
      fallbackReason: null,
      promptVersion: baseline.promptVersion,
      summary: parsed.data.summary,
      nextQuestion: nextQuestion ?? baseline.nextQuestion,
      completeness: baseline.completeness,
      answers,
      suggestedAnswerChips: parsed.data.suggestedAnswerChips
        ?? (nextQuestion?.options ? [...nextQuestion.options] : []),
      extractedFacts: parsed.data.extractedFacts ?? [],
      missingInfo: parsed.data.missingInfo ?? baseline.missingInfo,
      stopReason: parsed.data.stopReason
        ?? (nextQuestion ? null : 'essentials_complete')
    };
  } catch (error) {
    await usage.record({
      provider: env.provider,
      model: env.model,
      promptVersion: baseline.promptVersion,
      requestType: 'business_discovery_turn',
      inputTokens: null,
      outputTokens: null,
      estimatedCostUsd: null,
      durationMs: Date.now() - started,
      success: false,
      errorCode: sanitizeAiErrorMessage(error).slice(0, 80) || 'live_llm_discovery_fallback',
      organizationId: options.organizationId ?? null,
      projectId: null,
      createdAt: new Date()
    });
    return {
      ...baseline,
      requestedProvider: env.provider,
      fallbackReason: `${env.provider} discovery failed validation or transport; used labeled deterministic discovery.`
    };
  }
}
