import { getCategorySourcingRole } from './categories';
import type { DeterministicProposalScore } from './proposal-scoring';

export type RankableProposal = {
  proposalId: string;
  providerName: string;
  priceAmount: string;
  currency: string;
  deliveryTimeline: string;
  summary: string;
  score: Pick<DeterministicProposalScore, 'totalScore' | 'criteria' | 'risks'>;
  categorySlug?: string | null;
  providerVerificationStatus?: string | null;
  providerReviewAverage?: number | null;
  providerReviewCount?: number | null;
  providerCompletedAgreementCount?: number | null;
};

export type ProposalRankingDimension =
  | 'best_overall'
  | 'best_price'
  | 'best_technical'
  | 'fastest_delivery'
  | 'most_trusted'
  | 'needs_review';

export type ProposalRankingPick = {
  dimension: ProposalRankingDimension;
  proposalId: string;
  providerName: string;
  reason: string;
  totalScore: number;
};

function parseAmount(value: string): number | null {
  const normalized = value.trim().replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    return null;
  }
  return Number(normalized);
}

/** Extract a rough duration in days from free-text timelines for ranking only. */
export function estimateDeliveryDays(timeline: string): number | null {
  const text = timeline.toLowerCase();
  const weeks = text.match(/(\d+)\s*(?:week|wk|أسابيع|اسبوع|أسبوع)/i);
  if (weeks?.[1]) {
    return Number(weeks[1]) * 7;
  }
  const days = text.match(/(\d+)\s*(?:day|أيام|يوم)/i);
  if (days?.[1]) {
    return Number(days[1]);
  }
  const months = text.match(/(\d+)\s*(?:month|شهر)/i);
  if (months?.[1]) {
    return Number(months[1]) * 30;
  }
  return null;
}

function criterionScore(
  proposal: RankableProposal,
  key: DeterministicProposalScore['criteria'][number]['key']
): number {
  return proposal.score.criteria.find((item) => item.key === key)?.score ?? 0;
}

/**
 * Rank submitted proposals inside ONE opportunity/category.
 * Labeled deterministic ranking — not a live model, does not award work.
 */
export function rankProposalsForOpportunity(proposals: RankableProposal[]): {
  adapter: 'deterministic_dev';
  picks: ProposalRankingPick[];
  orderedByOverall: Array<{ proposalId: string; providerName: string; totalScore: number }>;
  summary: string;
} {
  if (proposals.length === 0) {
    return {
      adapter: 'deterministic_dev',
      picks: [],
      orderedByOverall: [],
      summary: 'No proposals to rank for this opportunity yet.'
    };
  }

  const orderedByOverall = [...proposals]
    .sort((left, right) => right.score.totalScore - left.score.totalScore)
    .map((entry) => ({
      proposalId: entry.proposalId,
      providerName: entry.providerName,
      totalScore: entry.score.totalScore
    }));

  const overall = orderedByOverall[0];
  const picks: ProposalRankingPick[] = [{
    dimension: 'best_overall',
    proposalId: overall.proposalId,
    providerName: overall.providerName,
    totalScore: overall.totalScore,
    reason: 'Highest weighted composite score across technical, price, reliability, delivery, experience, and terms.'
  }];

  const withPrice = proposals
    .map((entry) => ({ entry, amount: parseAmount(entry.priceAmount) }))
    .filter((row): row is { entry: RankableProposal; amount: number } => row.amount !== null)
    .sort((left, right) => left.amount - right.amount);
  if (withPrice[0]) {
    picks.push({
      dimension: 'best_price',
      proposalId: withPrice[0].entry.proposalId,
      providerName: withPrice[0].entry.providerName,
      totalScore: withPrice[0].entry.score.totalScore,
      reason: `Lowest decimal-safe price among peers (${withPrice[0].entry.currency} ${withPrice[0].entry.priceAmount}).`
    });
  }

  const byTechnical = [...proposals].sort(
    (left, right) => criterionScore(right, 'technicalCompliance') - criterionScore(left, 'technicalCompliance')
  );
  if (byTechnical[0]) {
    picks.push({
      dimension: 'best_technical',
      proposalId: byTechnical[0].proposalId,
      providerName: byTechnical[0].providerName,
      totalScore: byTechnical[0].score.totalScore,
      reason: 'Strongest technical-compliance criterion from the stored evaluation.'
    });
  }

  const withDelivery = proposals
    .map((entry) => ({ entry, days: estimateDeliveryDays(entry.deliveryTimeline) }))
    .filter((row): row is { entry: RankableProposal; days: number } => row.days !== null)
    .sort((left, right) => left.days - right.days);
  if (withDelivery[0]) {
    picks.push({
      dimension: 'fastest_delivery',
      proposalId: withDelivery[0].entry.proposalId,
      providerName: withDelivery[0].entry.providerName,
      totalScore: withDelivery[0].entry.score.totalScore,
      reason: `Shortest parsed delivery estimate (~${withDelivery[0].days} days) from the timeline text.`
    });
  }

  const trustScore = (entry: RankableProposal) => {
    const verified = entry.providerVerificationStatus === 'verified' ? 40 : 0;
    const reviews = Math.max(0, entry.providerReviewCount ?? 0);
    const avg = entry.providerReviewAverage;
    const reviewPts =
      reviews > 0 && typeof avg === 'number' && Number.isFinite(avg)
        ? (avg / 5) * 35
        : 0;
    const history = Math.min(25, Math.max(0, entry.providerCompletedAgreementCount ?? 0) * 8);
    const reliability = criterionScore(entry, 'providerReliability') * 0.25;
    return verified + reviewPts + history + reliability;
  };
  const byTrust = [...proposals].sort((left, right) => trustScore(right) - trustScore(left));
  if (byTrust[0] && trustScore(byTrust[0]) > 0) {
    const top = byTrust[0];
    picks.push({
      dimension: 'most_trusted',
      proposalId: top.proposalId,
      providerName: top.providerName,
      totalScore: top.score.totalScore,
      reason:
        'Highest platform trust signals among peers (verification, reviews, recorded agreements) — not a guarantee.'
    });
  }

  const risky = proposals
    .filter((entry) => entry.score.risks.length >= 2 || entry.score.totalScore < 55)
    .sort((left, right) => left.score.totalScore - right.score.totalScore);
  if (risky[0]) {
    picks.push({
      dimension: 'needs_review',
      proposalId: risky[0].proposalId,
      providerName: risky[0].providerName,
      totalScore: risky[0].score.totalScore,
      reason: `Flagged for human review: ${risky[0].score.risks.slice(0, 2).join(' ') || 'low composite score.'}`
    });
  }

  const categorySlug = proposals.find((entry) => entry.categorySlug)?.categorySlug ?? null;
  const role = getCategorySourcingRole(categorySlug);

  return {
    adapter: 'deterministic_dev',
    picks,
    orderedByOverall,
    summary:
      `Ranked ${proposals.length} proposal(s) for this need (${role}). ` +
      'Deterministic_dev ranking uses score + price + delivery + trust history — not a live AI award, and categories are never mixed.'
  };
}
