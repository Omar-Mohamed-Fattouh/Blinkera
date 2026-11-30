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
