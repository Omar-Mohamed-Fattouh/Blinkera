export const proposalStatuses = [
  'draft',
  'submitted',
  'under_review',
  'shortlisted',
  'rejected',
  'withdrawn',
  'accepted',
  'expired'
] as const;

export type ProposalStatus = (typeof proposalStatuses)[number];

/** Default open window after submit before a proposal auto-expires (MDB-012). */
export const DEFAULT_PROPOSAL_EXPIRY_DAYS = 30;

const proposalTransitions: Record<ProposalStatus, readonly ProposalStatus[]> = {
  draft: ['submitted', 'withdrawn'],
  submitted: ['under_review', 'withdrawn', 'rejected', 'expired'],
  under_review: ['shortlisted', 'rejected', 'withdrawn', 'expired'],
  // Shortlisted offers may still be withdrawn by the provider before acceptance.
  shortlisted: ['accepted', 'rejected', 'withdrawn'],
  rejected: [],
  withdrawn: [],
  accepted: [],
  expired: []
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
  return (
    status === 'draft'
    || status === 'submitted'
    || status === 'under_review'
    || status === 'shortlisted'
  );
}

export function canExpireProposal(status: ProposalStatus): boolean {
  return status === 'submitted' || status === 'under_review';
}

const terminalProposalStatusesWithoutWin: ReadonlySet<ProposalStatus> = new Set([
  'rejected',
  'withdrawn',
  'expired'
]);

/**
 * True when an opportunity has proposals but none remain viable for shortlist/accept (MDB-014).
 */
export function needsProposalRecovery(statuses: readonly string[]): boolean {
  if (statuses.length === 0) {
    return false;
  }
  const typed = statuses.filter((status): status is ProposalStatus => isProposalStatus(status));
  if (typed.length === 0) {
    return false;
  }
  const hasWinPath = typed.some((status) => status === 'shortlisted' || status === 'accepted');
  if (hasWinPath) {
    return false;
  }
  const hasOpen = typed.some((status) => (
    status === 'draft'
    || status === 'submitted'
    || status === 'under_review'
  ));
  if (hasOpen) {
    return false;
  }
  return typed.every((status) => terminalProposalStatusesWithoutWin.has(status));
}

export function computeProposalExpiresAt(
  from: Date,
  days: number = DEFAULT_PROPOSAL_EXPIRY_DAYS
): Date {
  const expires = new Date(from.getTime());
  expires.setUTCDate(expires.getUTCDate() + Math.max(1, Math.floor(days)));
  return expires;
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

export type ProposalAssistantDimension = {
  key: string;
  label: string;
  passed: boolean;
  evidence: string;
};

function tokenizeBrief(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06ff\s-]/g, ' ')
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length >= 4);
}

function briefOverlapRatio(summary: string, brief: string | null | undefined): number | null {
  if (!brief || brief.trim().length < 20) {
    return null;
  }
  const briefTokens = [...new Set(tokenizeBrief(brief))].slice(0, 40);
  if (briefTokens.length === 0) {
    return null;
  }
  const summaryLower = summary.toLowerCase();
  const hits = briefTokens.filter((token) => summaryLower.includes(token)).length;
  return hits / briefTokens.length;
}

/**
 * Deterministic proposal assistant checklist.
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
  opportunityPublicBrief?: string | null;
}): {
  adapter: 'deterministic_dev';
  readinessScore: number;
  strengths: string[];
  gaps: string[];
  nextActions: string[];
  dimensions: ProposalAssistantDimension[];
  honesty: string;
} {
  const strengths: string[] = [];
  const gaps: string[] = [];
  const nextActions: string[] = [];
  const dimensions: ProposalAssistantDimension[] = [];

  const titleOk = input.title.trim().length >= 8;
  dimensions.push({
    key: 'title',
    label: 'Title specificity',
    passed: titleOk,
    evidence: titleOk ? 'Title is specific enough for ops review.' : 'Title is too short or generic.'
  });
  if (titleOk) {
    strengths.push('Title is specific enough for ops review.');
  } else {
    gaps.push('Title is too short or generic.');
    nextActions.push('Rewrite the title to name the deliverable.');
  }

  const summaryOk = input.summary.trim().length >= 80;
  dimensions.push({
    key: 'summary',
    label: 'Summary depth',
    passed: summaryOk,
    evidence: summaryOk
      ? 'Summary has enough substance for comparison.'
      : 'Summary is thin for B2B comparison.'
  });
  if (summaryOk) {
    strengths.push('Summary has enough substance for comparison.');
  } else {
    gaps.push('Summary is thin for B2B comparison.');
    nextActions.push('Explain scope, assumptions, and what is excluded.');
  }

  const priceOk = Boolean(normalizeMoneyAmount(input.priceAmount) && input.currency.trim().length === 3);
  dimensions.push({
    key: 'price',
    label: 'Commercial price',
    passed: priceOk,
    evidence: priceOk
      ? 'Price uses a decimal-safe amount and ISO-like currency.'
      : 'Price or currency is incomplete.'
  });
  if (priceOk) {
    strengths.push('Price uses a decimal-safe amount and ISO-like currency.');
  } else {
    gaps.push('Price or currency is incomplete.');
    nextActions.push('Enter a valid amount with two decimal places and a 3-letter currency.');
  }

  const timelineOk = input.deliveryTimeline.trim().length >= 4;
  dimensions.push({
    key: 'timeline',
    label: 'Delivery timeline',
    passed: timelineOk,
    evidence: timelineOk ? 'Delivery timeline is present.' : 'Delivery timeline is missing.'
  });
  if (timelineOk) {
    strengths.push('Delivery timeline is present.');
  } else {
    gaps.push('Delivery timeline is missing.');
    nextActions.push('State a realistic delivery window.');
  }

  const commercial = input.commercialTerms.trim();
  const commercialOk = commercial.length >= 20;
  const hasPaymentSchedule = /\b(deposit|milestone|%\s*(upfront|on|before)|payment schedule|أقساط|دفعة)\b/i.test(commercial);
  const hasWarrantyOrRevisions = /\b(warranty|revision|guarantee|ضمان|مراجعة)\b/i.test(commercial);
  dimensions.push({
    key: 'commercialTerms',
    label: 'Commercial terms',
    passed: commercialOk,
    evidence: commercialOk
      ? 'Commercial terms are present.'
      : 'Commercial terms are thin.'
  });
  if (commercialOk) {
    strengths.push('Commercial terms are present.');
  } else {
    gaps.push('Commercial terms are thin.');
    nextActions.push('Clarify payment milestones, warranty, or revision limits.');
  }
  if (commercialOk && hasPaymentSchedule) {
    strengths.push('Commercial terms mention a payment schedule or milestones.');
    dimensions.push({
      key: 'paymentSchedule',
      label: 'Payment schedule language',
      passed: true,
      evidence: 'Detected deposit/milestone/payment schedule wording.'
    });
  } else if (commercialOk) {
    gaps.push('Commercial terms omit an explicit payment schedule.');
    nextActions.push('Add deposit or milestone language to commercial terms.');
    dimensions.push({
      key: 'paymentSchedule',
      label: 'Payment schedule language',
      passed: false,
      evidence: 'No deposit/milestone wording detected.'
    });
  }
  if (commercialOk && hasWarrantyOrRevisions) {
    strengths.push('Commercial terms mention warranty or revision limits.');
  }

  if (input.providerHasType === false) {
    gaps.push('Provider business type is not set on the company profile.');
    nextActions.push('Set business type in provider onboarding.');
    dimensions.push({
      key: 'providerType',
      label: 'Provider type on file',
      passed: false,
      evidence: 'Business type missing on company profile.'
    });
  } else if (input.providerHasType === true) {
    strengths.push('Provider business type is set on the company profile.');
    dimensions.push({
      key: 'providerType',
      label: 'Provider type on file',
      passed: true,
      evidence: 'Business type is present on company profile.'
    });
  }

  if (input.categoryFit === false) {
    gaps.push('Weak category overlap with the opportunity.');
    nextActions.push('Confirm the opportunity is in scope before submitting.');
    dimensions.push({
      key: 'categoryFit',
      label: 'Category fit',
      passed: false,
      evidence: 'Provider categories do not include the opportunity category.'
    });
  } else if (input.categoryFit === true) {
    strengths.push('Category overlap with the opportunity looks aligned.');
    dimensions.push({
      key: 'categoryFit',
      label: 'Category fit',
      passed: true,
      evidence: 'Provider categories include the opportunity category.'
    });
  }

  const overlap = briefOverlapRatio(input.summary, input.opportunityPublicBrief);
  if (overlap != null) {
    const briefAligned = overlap >= 0.12;
    dimensions.push({
      key: 'briefAlignment',
      label: 'Brief alignment',
      passed: briefAligned,
      evidence: `Summary shares roughly ${Math.round(overlap * 100)}% of distinctive brief tokens.`
    });
    if (briefAligned) {
      strengths.push('Summary reuses distinctive wording from the public brief.');
    } else {
      gaps.push('Summary barely references the public brief.');
      nextActions.push('Mirror key needs from the public brief in the summary.');
    }
  }

  const checks = dimensions.length;
  const passed = dimensions.filter((row) => row.passed).length;
  const readinessScore = Math.round((100 * passed) / Math.max(checks, 1));

  return {
    adapter: 'deterministic_dev',
    readinessScore,
    strengths,
    gaps,
    nextActions: nextActions.slice(0, 6),
    dimensions,
    honesty:
      'Readiness is a labeled structural checklist for human edit — not predicted win rate, ranking, or award advice.'
  };
}
