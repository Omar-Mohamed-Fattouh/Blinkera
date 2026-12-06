export const projectStatuses = [
  'draft',
  'submitted',
  'under_analysis',
  'awaiting_review',
  'needs_clarification',
  'approved',
  'active',
  'completed',
  'cancelled'
] as const;

export type ProjectStatus = (typeof projectStatuses)[number];

/** Separate from project.status — entitlement for Submit-to-Ops after Blinkera service fee. */
export const buyerServiceFeeStatuses = [
  'not_required_legacy',
  'required',
  'pending',
  'paid',
  'failed',
  'refunded'
] as const;
export type BuyerServiceFeeStatus = (typeof buyerServiceFeeStatuses)[number];

export function isBuyerServiceFeeStatus(value: string): value is BuyerServiceFeeStatus {
  return (buyerServiceFeeStatuses as readonly string[]).includes(value);
}

export function buyerServiceFeeAllowsOpsSubmit(status: BuyerServiceFeeStatus | string | null | undefined): boolean {
  return status === 'paid' || status === 'not_required_legacy';
}

const projectTransitions: Record<ProjectStatus, readonly ProjectStatus[]> = {
  draft: ['submitted', 'cancelled'],
  submitted: ['under_analysis', 'cancelled'],
  under_analysis: ['awaiting_review', 'needs_clarification', 'cancelled'],
  awaiting_review: ['approved', 'needs_clarification', 'draft', 'cancelled'],
  needs_clarification: ['under_analysis', 'draft', 'cancelled'],
  approved: ['active', 'cancelled'],
  active: ['completed', 'cancelled'],
  completed: [],
  cancelled: []
};

export function isProjectStatus(value: string): value is ProjectStatus {
  return projectStatuses.some((status) => status === value);
}

export function nextProjectStatuses(status: ProjectStatus): readonly ProjectStatus[] {
  return projectTransitions[status];
}

export function canTransitionProject(from: ProjectStatus, to: ProjectStatus): boolean {
  return projectTransitions[from].includes(to);
}

export function canSubmitProject(status: ProjectStatus): boolean {
  return status === 'draft';
}

export function canEditProjectBrief(status: ProjectStatus): boolean {
  return status === 'draft' || status === 'awaiting_review' || status === 'needs_clarification';
}

/**
 * After opportunities are live (approved/active project), buyers cannot rewrite the brief.
 * They must work through ops clarifications or support (MDB-013).
 */
export function buyerMustUseChangeRequestFlow(status: ProjectStatus): boolean {
  return status === 'approved' || status === 'active';
}

export function canReviewProjectAnalysis(status: ProjectStatus): boolean {
  return status === 'awaiting_review' || status === 'needs_clarification';
}

/** Buyer may delete/cancel a project that has no live published opportunity work. */
export function canDeleteProject(status: ProjectStatus): boolean {
  return status === 'draft'
    || status === 'submitted'
    || status === 'under_analysis'
    || status === 'awaiting_review'
    || status === 'needs_clarification'
    || status === 'approved'
    || status === 'cancelled';
}
