export const proposalStatuses = [
  'draft',
  'submitted',
  'under_review',
  'shortlisted',
  'rejected',
  'withdrawn',
  'accepted'
] as const;

export type ProposalStatus = (typeof proposalStatuses)[number];

const proposalTransitions: Record<ProposalStatus, readonly ProposalStatus[]> = {
  draft: ['submitted', 'withdrawn'],
  submitted: ['under_review', 'withdrawn', 'rejected'],
  under_review: ['shortlisted', 'rejected', 'withdrawn'],
  shortlisted: ['accepted', 'rejected'],
  rejected: [],
  withdrawn: [],
  accepted: []
};

export function isProposalStatus(value: string): value is ProposalStatus {
  return proposalStatuses.some((status) => status === value);
}

export function canTransitionProposal(from: ProposalStatus, to: ProposalStatus): boolean {
  return proposalTransitions[from].includes(to);
}

export function canSubmitProposal(status: ProposalStatus): boolean {
  return status === 'draft';
}

export function canWithdrawProposal(status: ProposalStatus): boolean {
  return status === 'draft' || status === 'submitted' || status === 'under_review';
}

export function canReviseProposal(status: ProposalStatus): boolean {
  return status === 'draft' || status === 'submitted' || status === 'under_review';
}

/** Ops may score submitted or already under-review proposals. Does not award. */
export function canEvaluateProposal(status: ProposalStatus): boolean {
  return status === 'submitted' || status === 'under_review';
}

/** Shortlist requires prior under_review (typically after evaluation). Does not accept/award. */
export function canShortlistProposal(status: ProposalStatus): boolean {
  return status === 'under_review' && canTransitionProposal(status, 'shortlisted');
}

export function canRejectProposal(status: ProposalStatus): boolean {
  return (
    status === 'submitted' ||
    status === 'under_review' ||
    status === 'shortlisted'
  ) && canTransitionProposal(status, 'rejected');
}

export type ProposalDraftInput = {
  title: string;
  summary: string;
  priceAmount: string;
  currency: string;
  deliveryTimeline: string;
  commercialTerms: string;
};

export function normalizeMoneyAmount(value: string): string | null {
  const trimmed = value.trim().replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return null;
  }
  const [whole, fraction = ''] = trimmed.split('.');
  return `${whole}.${fraction.padEnd(2, '0').slice(0, 2)}`;
}

/**
 * Deterministic proposal assistant checklist (PE-7 stub).
 * Labeled quality signals only — not generative rewrite or predicted win rate.
 */
export function buildProposalAssistantSignals(input: {
  title: string;
  summary: string;
  priceAmount: string;
  currency: string;
  deliveryTimeline: string;
  commercialTerms: string;
  providerHasType?: boolean;
  categoryFit?: boolean | null;
}): {
  adapter: 'deterministic_dev';
  readinessScore: number;
  strengths: string[];
  gaps: string[];
  nextActions: string[];
} {
  const strengths: string[] = [];
  const gaps: string[] = [];
  const nextActions: string[] = [];

  if (input.title.trim().length >= 8) {
    strengths.push('Title is specific enough for ops review.');
  } else {
    gaps.push('Title is too short or generic.');
    nextActions.push('Rewrite the title to name the deliverable.');
  }

  if (input.summary.trim().length >= 80) {
    strengths.push('Summary has enough substance for comparison.');
  } else {
    gaps.push('Summary is thin for B2B comparison.');
    nextActions.push('Explain scope, assumptions, and what is excluded.');
  }

  if (normalizeMoneyAmount(input.priceAmount) && input.currency.trim().length === 3) {
    strengths.push('Price uses a decimal-safe amount and ISO-like currency.');
  } else {
    gaps.push('Price or currency is incomplete.');
    nextActions.push('Enter a valid amount with two decimal places and a 3-letter currency.');
  }

  if (input.deliveryTimeline.trim().length >= 4) {
    strengths.push('Delivery timeline is present.');
  } else {
    gaps.push('Delivery timeline is missing.');
    nextActions.push('State a realistic delivery window.');
  }

  if (input.commercialTerms.trim().length >= 20) {
    strengths.push('Commercial terms are present.');
  } else {
    gaps.push('Commercial terms are thin.');
    nextActions.push('Clarify payment milestones, warranty, or revision limits.');
  }

  if (input.providerHasType === false) {
    gaps.push('Provider business type is not set on the company profile.');
    nextActions.push('Set business type in provider onboarding.');
  }

  if (input.categoryFit === false) {
    gaps.push('Weak category overlap with the opportunity.');
    nextActions.push('Confirm the opportunity is in scope before submitting.');
  } else if (input.categoryFit === true) {
    strengths.push('Category overlap with the opportunity looks aligned.');
  }

  const checks = 5 + (input.providerHasType === undefined ? 0 : 1) + (input.categoryFit === undefined || input.categoryFit === null ? 0 : 1);
  const passed = strengths.length;
  const readinessScore = Math.round((100 * Math.min(passed, checks)) / Math.max(checks, 1));

  return {
    adapter: 'deterministic_dev',
    readinessScore,
    strengths,
    gaps,
    nextActions: nextActions.slice(0, 5)
  };
}
