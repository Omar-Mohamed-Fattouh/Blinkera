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
  source: z.enum([
    'customer_confirmed',
    'ai_suggested',
    'ai_inferred',
    'inferred',
    'unknown',
    'requires_confirmation'
  ]).default('customer_confirmed')
});

export type DiscoveryAnswer = z.infer<typeof discoveryAnswerSchema>;

export type DiscoveryQuestion = {
  id: string;
  dimension: DiscoveryDimension;
  prompt: string;
  whyItMatters: string;
  essential: boolean;
  options?: string[];
  /** Soft topic tags; used for information-value prioritization, not hard gates. */
  topics?: readonly string[];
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
  },
  {
    id: 'scope_software_stack',
    dimension: 'scope',
    prompt: 'For software work: do you already have a product idea, wireframes, or an existing app to improve?',
    whyItMatters: 'Avoids asking every founder the same generic build questions.',
    essential: false,
    topics: ['software', 'app', 'saas', 'marketplace', 'software company', 'برمجة', 'تطبيق'],
    options: ['Idea only', 'Wireframes / mockups', 'Existing app', 'Not sure']
  },
  {
    id: 'scope_apparel_moq',
    dimension: 'scope',
    prompt: 'For clothing/products: do you need sampling first, and do you have a minimum order quantity in mind?',
    whyItMatters: 'Factories need MOQ and sampling clarity before quoting.',
    essential: false,
    topics: ['clothing', 'apparel', 'fashion', 'garment', 'textile', 'ملابس', 'أزياء'],
    options: ['Need samples first', 'Have MOQ in mind', 'Ready-made wholesale', 'Not sure']
  },
  {
    id: 'scope_construction_permits',
    dimension: 'constraints',
    prompt: 'For construction/fit-out: do you already have drawings, permits, or a site address?',
    whyItMatters: 'Engineering and contractor needs change if permits/drawings are missing.',
    essential: false,
    topics: ['construction', 'contractor', 'building', 'fit-out', 'إنشاء', 'مقاول', 'تشطيب'],
    options: ['Have drawings', 'Have permits', 'Have site only', 'None yet', 'Not sure']
  },
  {
    id: 'scope_logistics_lanes',
    dimension: 'location',
    prompt: 'For logistics/shipping: which lanes matter most (local delivery, domestic freight, import/export)?',
    whyItMatters: 'Matching carriers without inventing routes or prices.',
    essential: false,
    topics: ['logistics', 'shipping', 'freight', 'transport', 'شحن', 'نقل'],
    options: ['Local delivery', 'Domestic freight', 'Import/export', 'Warehousing', 'Not sure']
  },
  {
    id: 'scope_factory_facility',
    dimension: 'constraints',
    prompt: 'Do you already have a factory/workshop space, or do you still need to rent or build one?',
    whyItMatters: 'Facility vs equipment vs materials are different sourcing needs — mixing them confuses providers.',
    essential: false,
    topics: [
      'factory', 'manufactur', 'workshop', 'plant', 'مصنع', 'ورشة', 'إنتاج',
      'furniture', 'أثاث', 'خشب', 'wood', 'machine', 'مكن'
    ],
    options: ['Have a space already', 'Need to rent', 'Need to build/fit-out', 'Not sure yet']
  },
  {
    id: 'scope_factory_equipment',
    dimension: 'scope',
    prompt: 'What machinery or equipment do you think you need first (or say “I don’t know — help me list it”)?',
    whyItMatters: 'Beginners often know the dream outcome but not the machine list; we must uncover that before publishing.',
    essential: false,
    topics: [
      'factory', 'manufactur', 'workshop', 'مصنع', 'ورشة', 'مكن', 'machine',
      'equipment', 'CNC', 'furniture', 'أثاث'
    ]
  },
  {
    id: 'scope_factory_materials',
    dimension: 'scope',
    prompt: 'Which raw materials or inputs matter most (wood, metal, fabric, packaging, ingredients…), and will you buy local or import?',
    whyItMatters: 'Materials suppliers are a separate opportunity from machine vendors and fit-out contractors.',
    essential: false,
    topics: [
      'factory', 'manufactur', 'مصنع', 'خشب', 'wood', 'furniture', 'أثاث',
      'raw', 'material', 'مواد', 'fabric', 'textile'
    ]
  },
  {
    id: 'scope_factory_workforce',
    dimension: 'situation',
    prompt: 'Will you hire operators/technicians yourself, or do you need a provider who also trains staff / turns key?',
    whyItMatters: 'Turnkey vs buy-machines-only changes who should be invited.',
    essential: false,
    topics: [
      'factory', 'manufactur', 'مصنع', 'ورشة', 'furniture', 'أثاث', 'workforce', 'عمالة'
    ],
    options: ['I will hire myself', 'Need training help', 'Prefer turnkey operator', 'Not sure']
  },
  {
    id: 'financial_budget_split',
    dimension: 'financial',
    prompt: 'If you have a total budget, how do you want to split it roughly (facility / machines / materials / working capital) — or should we propose a starter split?',
    whyItMatters: 'A single lump sum without a split creates impossible or unsafe opportunity scopes.',
    essential: false,
    topics: [
      'factory', 'manufactur', 'مصنع', 'furniture', 'أثاث', 'budget', 'مليون', 'رأس مال', 'فلوس'
    ]
  },
  {
    id: 'clarity_unknowns_open',
    dimension: 'risk',
    prompt: 'What are you still most unsure about? Write it in your own words — licenses, customers, costing, suppliers, or “I don’t know where to start”.',
    whyItMatters: 'Confused buyers are the core persona; unanswered unknowns must stay visible before blueprint approval.',
    essential: false
  }
] as const;

/** Answers that mean the buyer still needs help — do not treat as sufficient clarity. */
export function isVagueDiscoveryAnswer(answer: string): boolean {
  const text = answer.trim().toLowerCase();
  if (text.length < 2) {
    return true;
  }
  // Short but concrete answers (Cairo, Manufacture, EGP amounts) are OK.
  // Answers that *explain* what help is needed are not vague — only empty uncertainty is.
  return (
    /^(not sure|unsure|i don'?t know|idk|unknown|n\/a|none|maybe|tbd|—|-)\.?$/i.test(text)
    || /^(مش عارف|مش عارفه|مش متأكد|لسه مش عارف|ما اعرف|معرفش|الله اعلم)\.?$/i.test(text)
    || /^(help me|ساعدني|وضحلي|مش فاهم)\.?$/i.test(text)
  );
}

export function ideaSuggestsFactoryOrFacilityBuild(idea: string): boolean {
  return /(factory|manufactur|workshop|plant|مصنع|ورشة|إنتاج|furniture|أثاث|خشب|wood|machine|مكن|equipment)/i
    .test(idea);
}

export type DiscoveryCompleteness = {
  score: number;
  stage: DiscoveryStage;
  answeredEssential: number;
  totalEssential: number;
  missingEssentialQuestionIds: string[];
  /** Topic/clarity questions still needed before blueprint (confused-buyer path). */
  missingClarityQuestionIds: string[];
  criticalUnknowns: string[];
  contradictions: string[];
  vagueAnswerQuestionIds: string[];
};

function topicHitForIdea(idea: string, q: DiscoveryQuestion): boolean {
  const lower = idea.toLowerCase();
  return (q.topics ?? []).some((topic) => lower.includes(topic.toLowerCase()));
}

/**
 * Clarity questions that still matter for this idea — even after essentials —
 * so a confused factory/furniture founder is not rushed into a blueprint.
 */
export function listRelevantClarityQuestionIds(
  idea: string,
  answers: readonly DiscoveryAnswer[] = []
): string[] {
  const makeBuy = answers.find((row) => row.questionId === 'scope_make_or_buy')?.answer ?? '';
  const manufacturingIntent =
    ideaSuggestsFactoryOrFacilityBuild(idea) || /manufacture|تصنيع|مصنع/i.test(makeBuy);
  const enrichedIdea = manufacturingIntent
    ? `${idea} factory manufactur مصنع`
    : idea;

  return discoveryQuestionBank
    .filter((q) => !q.essential)
    .filter((q) => {
      if (!q.topics || q.topics.length === 0) {
        // Open unknowns question always applies once essentials are done.
        return q.id === 'clarity_unknowns_open';
      }
      return topicHitForIdea(enrichedIdea, q);
    })
    .map((q) => q.id);
}

export function buildVagueAnswerFollowUp(input: {
  parent: DiscoveryAnswer;
}): DiscoveryQuestion {
  return {
    id: `clarify_${input.parent.questionId}`,
    dimension: input.parent.dimension,
    prompt:
      `You answered “${input.parent.answer.trim().slice(0, 80)}” for: ${input.parent.question} `
      + 'Can you give one concrete example, number, place, or constraint — or say what help you need from Blinkera?',
    whyItMatters:
      'Vague answers leave Operations unable to publish a safe opportunity. We keep asking until the need is actionable.',
    essential: false
  };
}

export function assessDiscoveryCompleteness(input: {
  idea: string;
  answers: DiscoveryAnswer[];
}): DiscoveryCompleteness {
  const meaningfulAnswers = input.answers.filter((row) => !row.skipped && row.answer.trim().length > 0);
  const answeredIds = new Set(meaningfulAnswers.map((row) => row.questionId));
  const essential = discoveryQuestionBank.filter((q) => q.essential);
  const missingEssentialQuestionIds = essential
    .filter((q) => !answeredIds.has(q.id))
    .map((q) => q.id);
  const answeredEssential = essential.length - missingEssentialQuestionIds.length;

  const clarityIds = listRelevantClarityQuestionIds(input.idea, input.answers);
  const missingClarityQuestionIds = clarityIds.filter((id) => !answeredIds.has(id));

  const vagueAnswerQuestionIds = meaningfulAnswers
    // The open-unknowns prompt is *meant* to capture confusion — do not loop on it.
    .filter((row) => row.questionId !== 'clarity_unknowns_open')
    .filter((row) => isVagueDiscoveryAnswer(row.answer))
    .map((row) => row.questionId);

  // Score: essentials 70% + relevant clarity 30% (confused buyers need both).
  const clarityTotal = Math.max(clarityIds.length, 1);
  const clarityAnswered = clarityTotal - missingClarityQuestionIds.length;
  const essentialScore = (70 * answeredEssential) / Math.max(essential.length, 1);
  const clarityScore = (30 * clarityAnswered) / clarityTotal;
  const score = Math.round(essentialScore + clarityScore);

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
  for (const id of missingClarityQuestionIds.slice(0, 4)) {
    const question = discoveryQuestionBank.find((row) => row.id === id);
    if (question) {
      criticalUnknowns.push(`Still unclear: ${question.prompt}`);
    }
  }
  if (vagueAnswerQuestionIds.length > 0) {
    criticalUnknowns.push(
      `${vagueAnswerQuestionIds.length} answer(s) are still too vague for safe sourcing.`
    );
  }

  const contradictions: string[] = [];
  const makeBuy = input.answers.find((row) => row.questionId === 'scope_make_or_buy')?.answer.toLowerCase() ?? '';
  const budget = input.answers.find((row) => row.questionId === 'financial_budget')?.answer.toLowerCase() ?? '';
  const unclearBudget = isVagueDiscoveryAnswer(budget) || /^0+(\.0+)?$/.test(budget.trim());
  if ((makeBuy.includes('manufacture') || ideaSuggestsFactoryOrFacilityBuild(input.idea)) && unclearBudget) {
    contradictions.push('Manufacturing / factory intent with unclear budget needs clarification before sourcing.');
  }
  if (
    ideaSuggestsFactoryOrFacilityBuild(input.idea)
    && answeredIds.has('scope_factory_facility')
    && isVagueDiscoveryAnswer(
      input.answers.find((row) => row.questionId === 'scope_factory_facility')?.answer ?? ''
    )
  ) {
    contradictions.push('Factory/facility status is still vague — space vs machines vs materials must be separated.');
  }

  const clarityBlocking =
    missingClarityQuestionIds.length > 0
    || vagueAnswerQuestionIds.length > 0
    || contradictions.length > 0;

  let stage: DiscoveryStage = 'EARLY_IDEA';
  if (answeredEssential === 0 && input.idea.trim()) {
    stage = 'EARLY_IDEA';
  } else if (missingEssentialQuestionIds.length > 0) {
    stage = contradictions.length > 0 || vagueAnswerQuestionIds.length > 0
      ? 'NEEDS_CLARIFICATION'
      : 'DISCOVERY_IN_PROGRESS';
  } else if (clarityBlocking) {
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
    missingClarityQuestionIds,
    criticalUnknowns,
    contradictions,
    vagueAnswerQuestionIds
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

  // If an essential/clarity answer was vague, dig deeper before moving on.
  for (const vagueId of completeness.vagueAnswerQuestionIds) {
    const followUpId = `clarify_${vagueId}`;
    if (answeredIds.has(followUpId)) {
      continue;
    }
    const parent = input.answers.find((row) => row.questionId === vagueId);
    if (parent) {
      return buildVagueAnswerFollowUp({ parent });
    }
  }

  const topicHit = (q: DiscoveryQuestion) => topicHitForIdea(idea, q);

  const prioritized = [...discoveryQuestionBank]
    .filter((q) => {
      if (q.topics && q.topics.length > 0 && !topicHit(q)) {
        return false;
      }
      // Hold the open-unknowns prompt until essentials are answered.
      if (q.id === 'clarity_unknowns_open' && completeness.missingEssentialQuestionIds.length > 0) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      const essentialsDone = completeness.missingEssentialQuestionIds.length === 0;
      const score = (q: DiscoveryQuestion) => {
        let value = q.essential ? 12 : 0;
        if (topicHit(q)) value += 8;
        // Clarity dig-deeper only after essentials — confused buyers still answer the basics first.
        if (essentialsDone && completeness.missingClarityQuestionIds.includes(q.id)) value += 10;
        if (essentialsDone && q.id === 'scope_factory_facility' && ideaSuggestsFactoryOrFacilityBuild(idea)) value += 7;
        if (essentialsDone && q.id === 'scope_factory_equipment' && ideaSuggestsFactoryOrFacilityBuild(idea)) value += 6;
        if (q.id === 'scope_make_or_buy' && /(factory|manufactur|إنتاج|مصنع|ورشة)/i.test(idea)) value += 5;
        if (q.id === 'location_ops' && /(import|شحن|استيراد|export)/i.test(idea)) value += 3;
        if (q.id === 'financial_budget' && /(budget|رأس مال|فلوس|egp|usd|مليون)/i.test(idea)) value += 2;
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
    'AI business discovery context (structured — not a market quote or price promise).',
    `Idea: ${input.idea.trim() || '(empty)'}`
  ];
  for (const answer of input.answers) {
    // Answers only — do not embed full question prompts. Prompts contain words like
    // "manufacture" that falsely score manufacturing for software/hire intents.
    lines.push(
      `[${answer.dimension}/${answer.questionId}] A: ${answer.skipped ? '(skipped)' : answer.answer} | source=${answer.source}`
    );
  }
  return lines.join('\n');
}
