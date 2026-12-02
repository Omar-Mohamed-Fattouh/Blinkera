import { evaluateProviderEligibility, type ProviderEligibilityInput } from './opportunities';

export type ProviderMatchScoreInput = ProviderEligibilityInput & {
  providerTypeSlug?: string | null;
  serviceArea?: string | null;
  opportunityServiceAreaHint?: string | null;
  profileCompleteness?: number | null;
  verificationStatus?: string | null;
  portfolioCount?: number | null;
  capabilityOverlapCount?: number | null;
  /** Cosine similarity 0–1 from labeled embeddings; ignored when null/undefined. */
  embeddingSimilarity?: number | null;
};

export type ProviderMatchScoreBreakdown = {
  key: string;
  score: number;
  weight: number;
  evidence: string;
};

export type ProviderMatchScore = {
  eligible: boolean;
  hardReason: string;
  totalScore: number;
  breakdown: ProviderMatchScoreBreakdown[];
  missingMandatory: string[];
  honesty: string;
};

/**
 * Explainable ranking aid on top of hard eligibility.
 * A high soft score never overrides a failed mandatory constraint.
 */
export function scoreProviderMatch(input: ProviderMatchScoreInput): ProviderMatchScore {
  const hard = evaluateProviderEligibility(input);
  const missingMandatory: string[] = [];
  if (!hard.eligible) {
    missingMandatory.push(hard.reason);
  }

  const breakdown: ProviderMatchScoreBreakdown[] = [
    {
      key: 'categoryFit',
      score: hard.eligible ? 100 : 0,
      weight: 35,
      evidence: hard.reason
    },
    {
      key: 'verification',
      score: input.verificationStatus === 'verified' ? 90 : input.verificationStatus === 'documents_submitted' || input.verificationStatus === 'under_review' ? 55 : 25,
      weight: 15,
      evidence: `Verification status: ${input.verificationStatus ?? 'unknown'}`
    },
    {
      key: 'profileCompleteness',
      score: Math.max(0, Math.min(100, Math.round(input.profileCompleteness ?? 0))),
      weight: 15,
      evidence: `Profile completeness ${input.profileCompleteness ?? 0}%`
    },
    {
      key: 'portfolio',
      score: (input.portfolioCount ?? 0) >= 3 ? 85 : (input.portfolioCount ?? 0) >= 1 ? 60 : 20,
      weight: 10,
      evidence: `Published/portfolio items counted: ${input.portfolioCount ?? 0}`
    },
    {
      key: 'capabilities',
      score: (input.capabilityOverlapCount ?? 0) >= 2 ? 80 : (input.capabilityOverlapCount ?? 0) === 1 ? 55 : 30,
      weight: 10,
      evidence: `Capability overlap signals: ${input.capabilityOverlapCount ?? 0}`
    },
    {
      key: 'location',
      score: (() => {
        const area = (input.serviceArea ?? '').toLowerCase();
        const hint = (input.opportunityServiceAreaHint ?? '').toLowerCase();
        if (!area || !hint) return 40;
        if (area.includes(hint) || hint.includes(area)) return 85;
        return 45;
      })(),
      weight: 15,
      evidence: `Provider area "${input.serviceArea ?? 'n/a'}" vs hint "${input.opportunityServiceAreaHint ?? 'n/a'}"`
    }
  ];

  const soft = Math.round(
    breakdown.reduce((sum, row) => sum + (row.score * row.weight) / 100, 0)
  );

  let totalScore = hard.eligible ? soft : 0;
  let honesty =
    'Match score is a ranking aid from structured profile signals — not predicted win rate.';

  if (hard.eligible && input.embeddingSimilarity != null && Number.isFinite(input.embeddingSimilarity)) {
    const similarity = Math.max(0, Math.min(1, input.embeddingSimilarity));
    const embeddingScore = Math.round(similarity * 100);
    breakdown.push({
      key: 'embeddingSimilarity',
      score: embeddingScore,
      weight: 20,
      evidence: `Labeled embedding cosine similarity ${similarity.toFixed(3)}`
    });
    totalScore = Math.round(soft * 0.8 + embeddingScore * 0.2);
    honesty =
      'Match score blends hard eligibility, structured soft signals, and labeled embedding similarity — not predicted win rate.';
  } else if (input.embeddingSimilarity == null) {
    honesty =
      'Match score is a ranking aid from structured profile signals — not predicted win rate. Embedding similarity was not available for this rank.';
  }

  return {
    eligible: hard.eligible,
    hardReason: hard.reason,
    totalScore,
    breakdown,
    missingMandatory,
    honesty
  };
}
