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
};

export type ProposalRankingDimension =
  | 'best_overall'
  | 'best_price'
  | 'best_technical'
  | 'fastest_delivery'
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
      'Deterministic_dev ranking only — not a live AI award, and categories are never mixed.'
  };
}
