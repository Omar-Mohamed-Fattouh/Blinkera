import { z } from 'zod';

/** Configurable weights must sum to 100. Defaults match the product directive. */
export const defaultProposalScoreWeights = {
  technicalCompliance: 25,
  priceCompetitiveness: 20,
  providerReliability: 20,
  deliveryTimeline: 15,
  experienceCertifications: 10,
  commercialTerms: 10
} as const;

export type ProposalScoreWeights = {
  technicalCompliance: number;
  priceCompetitiveness: number;
  providerReliability: number;
  deliveryTimeline: number;
  experienceCertifications: number;
  commercialTerms: number;
};

export const proposalScoreCriterionSchema = z.object({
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
});

export type ProposalScoreCriterion = z.infer<typeof proposalScoreCriterionSchema>;

export type DeterministicProposalScoreInput = {
  summary: string;
  priceAmount: string;
  currency: string;
  deliveryTimeline: string;
  commercialTerms: string;
  /** Optional peer prices in the same currency for relative competitiveness (decimal strings). */
  peerPriceAmounts?: string[];
  providerListed: boolean;
  providerCategoryMatch: boolean;
  opportunityCategorySlug: string | null;
  /** Optional trust signals from platform history — never invented. */
  providerVerificationStatus?: 'unverified' | 'pending' | 'verified' | 'rejected' | string | null;
  /** Average star rating 1–5 when reviews exist; null = no reviews yet. */
  providerReviewAverage?: number | null;
  providerReviewCount?: number | null;
  /** Count of recorded agreements / completed commercial history on Blinkera. */
  providerCompletedAgreementCount?: number | null;
  weights?: ProposalScoreWeights;
};

export type DeterministicProposalScore = {
  adapter: 'deterministic_dev' | 'openai' | 'gemini';
  totalScore: number;
  criteria: ProposalScoreCriterion[];
  risks: string[];
  summary: string;
};

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function parseAmount(value: string): number | null {
  const normalized = value.trim().replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    return null;
  }
  return Number(normalized);
}

function assertWeights(weights: ProposalScoreWeights): void {
  const sum =
    weights.technicalCompliance +
    weights.priceCompetitiveness +
    weights.providerReliability +
    weights.deliveryTimeline +
    weights.experienceCertifications +
    weights.commercialTerms;
  if (sum !== 100) {
    throw new Error(`Proposal score weights must sum to 100 (received ${sum}).`);
  }
}

/**
 * Deterministic, explainable proposal scoring for ops review.
 * Not a live AI model. Does not award work.
 */
export function scoreProposalDeterministic(
  input: DeterministicProposalScoreInput
): DeterministicProposalScore {
  const weights = input.weights ?? { ...defaultProposalScoreWeights };
  assertWeights(weights);

  const summaryLength = input.summary.trim().length;
  const technicalScore = clampScore(
    (summaryLength >= 120 ? 70 : summaryLength >= 40 ? 45 : 20) +
      (input.providerCategoryMatch ? 20 : 0) +
      (input.opportunityCategorySlug ? 10 : 0)
  );

  const amount = parseAmount(input.priceAmount);
  const peers = (input.peerPriceAmounts ?? [])
    .map(parseAmount)
    .filter((value): value is number => value !== null && value > 0);
  let priceScore = 40;
  let priceExplanation = 'Price provided without peer context; mid score applied.';
  if (amount === null) {
    priceScore = 0;
    priceExplanation = 'Price amount is missing or not decimal-safe.';
  } else if (peers.length > 0) {
    const min = Math.min(...peers, amount);
    const max = Math.max(...peers, amount);
    if (max === min) {
      priceScore = 70;
      priceExplanation = 'All compared prices are identical.';
    } else {
      const relative = 1 - (amount - min) / (max - min);
      priceScore = clampScore(30 + relative * 70);
      priceExplanation = `Relative price vs ${peers.length} peer proposal(s) in ${input.currency}.`;
    }
  } else {
    priceScore = 55;
    priceExplanation = `Standalone price ${input.currency} ${input.priceAmount}; no peers to compare.`;
  }

  const verificationBoost =
    input.providerVerificationStatus === 'verified'
      ? 15
      : input.providerVerificationStatus === 'pending'
        ? 5
        : 0;
  const historyCount = Math.max(0, input.providerCompletedAgreementCount ?? 0);
  const historyBoost = Math.min(15, historyCount * 5);
  const reliabilityScore = clampScore(
    (input.providerListed ? 55 : 20)
    + (input.providerCategoryMatch ? 15 : 0)
    + verificationBoost
    + historyBoost
  );
  const reliabilityExplanation = [
    input.providerListed ? 'Listed in directory.' : 'Not listed.',
    input.providerCategoryMatch ? 'Category match.' : 'Weak/missing category match.',
    input.providerVerificationStatus === 'verified'
      ? 'Verification accepted on platform.'
      : 'Verification not completed.',
    historyCount > 0
      ? `${historyCount} recorded agreement(s) on Blinkera.`
      : 'No recorded Blinkera agreement history yet.'
  ].join(' ');

  const deliveryText = input.deliveryTimeline.trim();
  const weekMatch = deliveryText.match(/(\d+)\s*(?:week|wk|أسابيع|اسبوع|أسبوع)/i);
  const dayMatch = deliveryText.match(/(\d+)\s*(?:day|أيام|يوم)/i);
  let deliveryScore = 10;
  let deliveryExplanation = 'Delivery timeline is missing.';
  if (weekMatch?.[1] || dayMatch?.[1]) {
    const days = weekMatch?.[1] ? Number(weekMatch[1]) * 7 : Number(dayMatch?.[1] ?? 0);
    deliveryScore = clampScore(days <= 21 ? 92 : days <= 42 ? 78 : days <= 70 ? 62 : 48);
    deliveryExplanation = `Parsed delivery horizon ~${days} days from timeline text.`;
  } else if (deliveryText.length >= 8) {
    deliveryScore = 70;
    deliveryExplanation = 'Delivery timeline is present and reasonably specific.';
  } else if (deliveryText.length > 0) {
    deliveryScore = 45;
    deliveryExplanation = 'Delivery timeline is thin; request more detail.';
  }

  const reviewCount = Math.max(0, input.providerReviewCount ?? 0);
  const reviewAverage = input.providerReviewAverage;
  const reviewBoost =
    reviewCount > 0 && typeof reviewAverage === 'number' && Number.isFinite(reviewAverage)
      ? clampScore((reviewAverage / 5) * 40)
      : 0;
  const experienceScore = clampScore(
    (input.providerListed ? 35 : 10)
    + (input.providerCategoryMatch ? 20 : 0)
    + (input.providerVerificationStatus === 'verified' ? 15 : 0)
    + reviewBoost
  );
  const experienceExplanation =
    reviewCount > 0 && typeof reviewAverage === 'number'
      ? `Platform reviews: ${reviewAverage.toFixed(1)}/5 across ${reviewCount} review(s); listing/verification also weighed.`
      : 'No platform reviews yet — experience inferred from listing, category match, and verification only.';

  const termsLength = input.commercialTerms.trim().length;
  const commercialScore = clampScore(termsLength >= 40 ? 80 : termsLength > 0 ? 50 : 25);
  const commercialExplanation =
    termsLength >= 40
      ? 'Commercial terms include meaningful detail.'
      : termsLength > 0
        ? 'Commercial terms are present but brief.'
        : 'Commercial terms are empty.';

  const criteria: ProposalScoreCriterion[] = [
    {
      key: 'technicalCompliance',
      weight: weights.technicalCompliance,
      score: technicalScore,
      explanation: `Summary length ${summaryLength}; category signals applied.`
    },
    {
      key: 'priceCompetitiveness',
      weight: weights.priceCompetitiveness,
      score: priceScore,
      explanation: priceExplanation
    },
    {
      key: 'providerReliability',
      weight: weights.providerReliability,
      score: reliabilityScore,
      explanation: reliabilityExplanation
    },
    {
      key: 'deliveryTimeline',
      weight: weights.deliveryTimeline,
      score: deliveryScore,
      explanation: deliveryExplanation
    },
    {
      key: 'experienceCertifications',
      weight: weights.experienceCertifications,
      score: experienceScore,
      explanation: experienceExplanation
    },
    {
      key: 'commercialTerms',
      weight: weights.commercialTerms,
      score: commercialScore,
      explanation: commercialExplanation
    }
  ];

  const weighted = criteria.reduce((sum, item) => sum + (item.score * item.weight) / 100, 0);
  const totalScore = clampScore(weighted);

  const risks: string[] = [];
  if (amount === null) {
    risks.push('Invalid or missing price amount.');
  }
  if (!input.providerListed) {
    risks.push('Provider is not listed in the directory.');
  }
  if (!input.providerCategoryMatch) {
    risks.push('Provider category match is weak or missing.');
  }
  if (deliveryText.length < 8) {
    risks.push('Delivery timeline needs clarification.');
  }
  if (termsLength < 20) {
    risks.push('Commercial terms are incomplete.');
  }

  return {
    adapter: 'deterministic_dev',
    totalScore,
    criteria,
    risks,
    summary:
      'Deterministic development scoring only. This is not a live AI model result and does not award the project.'
  };
}
