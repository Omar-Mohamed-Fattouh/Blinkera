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

/** Categories that may be related; the intelligence matcher still checks the actual scope. */
export function mayHaveRelatedCategory(providerCategories: string[], opportunityCategory: string | null): boolean {
  if (!opportunityCategory) return false;
  const suppliers = ['raw-materials', 'suppliers', 'group-materials-supply'];
  const relations: Record<string, string[]> = {
    manufacturing: ['apparel-manufacturing', 'food-processing', ...suppliers],
    'group-manufacturing-industrial': ['apparel-manufacturing', 'food-processing', ...suppliers],
    'apparel-manufacturing': ['manufacturing', ...suppliers],
    'food-processing': ['manufacturing', ...suppliers],
    construction: suppliers,
    'fashion-product-development': suppliers,
    'raw-materials': suppliers,
    suppliers,
    'group-materials-supply': suppliers,
    technology: ['software-development', 'ui-ux-design'],
    'group-technology': ['software-development', 'ui-ux-design'],
    'software-development': ['technology'],
    logistics: ['cold-chain-logistics'],
    'group-logistics': ['logistics', 'cold-chain-logistics']
  };
  return providerCategories.some((category) => relations[opportunityCategory]?.includes(category));
}

export function buildOpportunityPublicBrief(input: {
  projectName: string;
  objective: string;
  budget?: string;
  deadline: string;
  analysisSummary?: string | null;
}): string {
  const parts = [
    `المشروع: ${input.projectName.trim()}`,
    `الاحتياج: ${input.objective.trim()}`
  ];
  if (input.deadline.trim()) {
    parts.push(`الجدول: ${input.deadline.trim()}`);
  }
  // Budgets are disclosed only through the buyer's explicit opportunity settings.
  // Internal analysis remains available to Operations on the project itself.
  return parts.join('\n').slice(0, 2000);
}
