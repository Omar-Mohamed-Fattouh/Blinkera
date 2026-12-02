import { z } from 'zod';

export const discoveryStages = [
  'EARLY_IDEA',
  'DISCOVERY_IN_PROGRESS',
  'NEEDS_CLARIFICATION',
  'BLUEPRINT_READY_FOR_REVIEW',
  'APPROVED_BY_BUYER',
  'SUBMITTED_FOR_OPERATIONS_REVIEW'
] as const;

export type DiscoveryStage = (typeof discoveryStages)[number];

export const discoveryDimensions = [
  'goal',
  'situation',
  'financial',
  'experience',
  'location',
  'time',
  'scope',
  'constraints',
  'risk'
] as const;

export type DiscoveryDimension = (typeof discoveryDimensions)[number];

export const discoveryAnswerSchema = z.object({
  dimension: z.enum(discoveryDimensions),
  questionId: z.string().min(2).max(80),
  question: z.string().min(4).max(400),
  answer: z.string().min(1).max(2000),
  skipped: z.boolean().default(false),
  source: z.enum(['customer_confirmed', 'ai_inferred', 'unknown']).default('customer_confirmed')
});

export type DiscoveryAnswer = z.infer<typeof discoveryAnswerSchema>;

export type DiscoveryQuestion = {
  id: string;
  dimension: DiscoveryDimension;
  prompt: string;
  whyItMatters: string;
  essential: boolean;
  options?: string[];
};

/** Ordered question bank. Next question depends on missing essentials + idea keywords. */
export const discoveryQuestionBank: readonly DiscoveryQuestion[] = [
  {
    id: 'goal_outcome',
    dimension: 'goal',
    prompt: 'In plain words, what do you want to achieve?',
    whyItMatters: 'Everything else depends on the outcome you care about.',
    essential: true
  },
  {
    id: 'situation_new_or_existing',
    dimension: 'situation',
    prompt: 'Is this a brand-new business, or an existing one you want to improve?',
    whyItMatters: 'New vs existing changes legal, facilities, and supplier needs.',
    essential: true,
    options: ['Brand new', 'Existing business', 'Not sure']
  },
  {
    id: 'financial_budget',
    dimension: 'financial',
    prompt: 'Roughly how much money can you put into this now (currency + amount, or “not sure”)?',
    whyItMatters: 'Budget shapes feasible models and prevents over-scoping.',
    essential: true
  },
  {
    id: 'experience_level',
    dimension: 'experience',
    prompt: 'How much experience do you have in this industry?',
    whyItMatters: 'Guides how much explanation and professional services you may need.',
    essential: false,
    options: ['None', 'Some', 'Experienced', 'Not sure']
  },
  {
    id: 'location_ops',
    dimension: 'location',
    prompt: 'Where do you want to operate (country / city), and do you prefer local or import sourcing?',
    whyItMatters: 'Location affects suppliers, logistics, and regulations.',
    essential: true
  },
  {
    id: 'time_deadline',
    dimension: 'time',
    prompt: 'Do you have a target launch date, or is timing flexible?',
    whyItMatters: 'Deadlines change sequencing and provider capacity needs.',
    essential: false
  },
  {
    id: 'scope_offer',
    dimension: 'scope',
    prompt: 'What will you sell or deliver first (product, service, software, or something else)?',
    whyItMatters: 'Scope drives which provider categories are required.',
    essential: true
  },
  {
    id: 'scope_make_or_buy',
    dimension: 'scope',
    prompt: 'Will you manufacture, buy ready-made, import, or hire others to build it?',
    whyItMatters: 'Make vs buy changes factories, traders, and software vendors.',
    essential: true,
    options: ['Manufacture', 'Buy ready-made', 'Import', 'Hire builders/providers', 'Not sure']
  },
  {
    id: 'constraints_musts',
    dimension: 'constraints',
    prompt: 'Any hard constraints (licenses, quality, space, certifications, language)?',
    whyItMatters: 'Hard constraints become matching filters — not optional tips.',
    essential: false
  },
  {
    id: 'risk_preference',
    dimension: 'risk',
    prompt: 'Do you prefer lower risk / slower growth, or higher risk / faster growth?',
    whyItMatters: 'Risk preference changes phased execution advice.',
    essential: false,
    options: ['Lower risk', 'Balanced', 'Higher risk', 'Not sure']
  }
] as const;

export type DiscoveryCompleteness = {
  score: number;
  stage: DiscoveryStage;
  answeredEssential: number;
  totalEssential: number;
  missingEssentialQuestionIds: string[];
  criticalUnknowns: string[];
  contradictions: string[];
};

export function assessDiscoveryCompleteness(input: {
  idea: string;
  answers: DiscoveryAnswer[];
}): DiscoveryCompleteness {
  const answeredIds = new Set(
    input.answers.filter((row) => !row.skipped && row.answer.trim().length > 0).map((row) => row.questionId)
  );
  const essential = discoveryQuestionBank.filter((q) => q.essential);
  const missingEssentialQuestionIds = essential
    .filter((q) => !answeredIds.has(q.id))
    .map((q) => q.id);
  const answeredEssential = essential.length - missingEssentialQuestionIds.length;
  const score = Math.round((100 * answeredEssential) / Math.max(essential.length, 1));

  const criticalUnknowns: string[] = [];
  if (!input.idea.trim()) {
    criticalUnknowns.push('No starting idea or goal text yet.');
  }
  for (const id of missingEssentialQuestionIds) {
    const question = discoveryQuestionBank.find((row) => row.id === id);
    if (question) {
      criticalUnknowns.push(question.prompt);
    }
  }

  const contradictions: string[] = [];
  const makeBuy = input.answers.find((row) => row.questionId === 'scope_make_or_buy')?.answer.toLowerCase() ?? '';
  const budget = input.answers.find((row) => row.questionId === 'financial_budget')?.answer.toLowerCase() ?? '';
  const unclearBudget = /not sure|unknown|unsure/.test(budget) || /^0+(\.0+)?$/.test(budget.trim());
  if (makeBuy.includes('manufacture') && unclearBudget) {
    contradictions.push('Manufacturing intent with unclear/zero budget needs clarification before sourcing factories.');
  }

  let stage: DiscoveryStage = 'EARLY_IDEA';
  if (answeredEssential === 0 && input.idea.trim()) {
    stage = 'EARLY_IDEA';
  } else if (missingEssentialQuestionIds.length > 0) {
    stage = contradictions.length > 0 ? 'NEEDS_CLARIFICATION' : 'DISCOVERY_IN_PROGRESS';
  } else if (contradictions.length > 0) {
    stage = 'NEEDS_CLARIFICATION';
  } else {
    stage = 'BLUEPRINT_READY_FOR_REVIEW';
  }

  return {
    score,
    stage,
    answeredEssential,
    totalEssential: essential.length,
    missingEssentialQuestionIds,
    criticalUnknowns,
    contradictions
  };
}

export function selectNextDiscoveryQuestion(input: {
  idea: string;
  answers: DiscoveryAnswer[];
}): DiscoveryQuestion | null {
  const completeness = assessDiscoveryCompleteness(input);
  if (completeness.stage === 'BLUEPRINT_READY_FOR_REVIEW') {
    return null;
  }

  const answeredIds = new Set(input.answers.map((row) => row.questionId));
  const idea = input.idea.toLowerCase();

  const prioritized = [...discoveryQuestionBank].sort((a, b) => {
    // Soft priority boosts from idea keywords — still deterministic.
    const score = (q: DiscoveryQuestion) => {
      let value = q.essential ? 10 : 0;
      if (q.id === 'scope_make_or_buy' && /(factory|manufactur|إنتاج|مصنع|ورشة)/i.test(idea)) value += 5;
      if (q.id === 'location_ops' && /(import|شحن|استيراد|export)/i.test(idea)) value += 3;
      if (q.id === 'financial_budget' && /(budget|رأس مال|فلوس|egp|usd)/i.test(idea)) value += 2;
      return value;
    };
    return score(b) - score(a);
  });

  return prioritized.find((q) => !answeredIds.has(q.id)) ?? null;
}

export function composeDiscoveryContextBrief(input: {
  idea: string;
  answers: DiscoveryAnswer[];
}): string {
  const lines = [
    'AI business discovery context (structured — not a supplier quote).',
    `Idea: ${input.idea.trim() || '(empty)'}`
  ];
  for (const answer of input.answers) {
    lines.push(
      `[${answer.dimension}/${answer.questionId}] Q: ${answer.question} | A: ${answer.skipped ? '(skipped)' : answer.answer} | source=${answer.source}`
    );
  }
  return lines.join('\n');
}
