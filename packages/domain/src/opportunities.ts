export const opportunityStatuses = ['draft', 'published', 'closed', 'cancelled'] as const;

export type OpportunityStatus = (typeof opportunityStatuses)[number];

export const opportunityMatchStatuses = ['eligible', 'invited', 'withdrawn'] as const;

export type OpportunityMatchStatus = (typeof opportunityMatchStatuses)[number];

const opportunityTransitions: Record<OpportunityStatus, readonly OpportunityStatus[]> = {
  draft: ['published', 'cancelled'],
  published: ['closed', 'cancelled'],
  closed: [],
  cancelled: []
};

export function isOpportunityStatus(value: string): value is OpportunityStatus {
  return opportunityStatuses.some((status) => status === value);
}

export function canTransitionOpportunity(from: OpportunityStatus, to: OpportunityStatus): boolean {
  return opportunityTransitions[from].includes(to);
}

export function canPublishOpportunity(status: OpportunityStatus): boolean {
  return status === 'draft';
}

export type ProviderEligibilityInput = {
  providerOrganizationId: string;
  customerOrganizationId: string;
  profileStatus: string;
  categorySlugs: string[];
  opportunityCategorySlug: string | null;
};

export type ProviderEligibilityResult = {
  eligible: boolean;
  reason: string;
};

export function evaluateProviderEligibility(input: ProviderEligibilityInput): ProviderEligibilityResult {
  if (input.providerOrganizationId === input.customerOrganizationId) {
    return { eligible: false, reason: 'Customer organization cannot match itself as a provider.' };
  }
  if (input.profileStatus !== 'listed') {
    return { eligible: false, reason: 'Provider profile is not listed.' };
  }
  if (!input.opportunityCategorySlug) {
    return { eligible: false, reason: 'Opportunity has no category for matching.' };
  }
  if (!input.categorySlugs.includes(input.opportunityCategorySlug)) {
    return {
      eligible: false,
      reason: 'Provider categories do not include the opportunity category.'
    };
  }
  return {
    eligible: true,
    reason: 'Listed provider with matching category.'
  };
}

export function buildOpportunityPublicBrief(input: {
  projectName: string;
  objective: string;
  budget: string;
  deadline: string;
  analysisSummary: string | null;
}): string {
  const parts = [
    `Project: ${input.projectName.trim()}`,
    `Need: ${input.objective.trim()}`
  ];
  if (input.budget.trim()) {
    parts.push(`Budget note: ${input.budget.trim()}`);
  }
  if (input.deadline.trim()) {
    parts.push(`Timeline note: ${input.deadline.trim()}`);
  }
  if (input.analysisSummary?.trim()) {
    parts.push(`Internal analysis note (sanitized): ${input.analysisSummary.trim()}`);
  }
  return parts.join('\n').slice(0, 2000);
}
