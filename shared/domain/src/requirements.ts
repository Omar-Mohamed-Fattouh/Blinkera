import { z } from 'zod';
import { industryCategories } from './categories';

export { industryCategories } from './categories';

/** Legacy request-draft statuses (intake drafts), kept for existing tables. */
export const requestStatuses = [
  'draft',
  'pending_approval',
  'published',
  'open',
  'receiving_offers',
  'under_review',
  'awarded',
  'in_progress',
  'completed',
  'cancelled',
  'expired'
] as const;

/**
 * Structured needs inside one Business Project.
 * One project may have many requirements; each approved requirement may become its own Opportunity.
 */
export const projectRequirementStatuses = [
  'suggested',
  'needs_clarification',
  'approved',
  'rejected',
  'published',
  'cancelled'
] as const;

export type ProjectRequirementStatus = (typeof projectRequirementStatuses)[number];

export const projectRequirementPriorities = [
  'critical',
  'high',
  'medium',
  'low',
  'optional'
] as const;

export type ProjectRequirementPriority = (typeof projectRequirementPriorities)[number];

export const projectRequirementOrigins = [
  'customer_provided',
  'ai_inferred',
  'ai_assumption',
  'ops_added'
] as const;

export type ProjectRequirementOrigin = (typeof projectRequirementOrigins)[number];

/** Buyer-facing classification — independent of ops publish readiness. */
export const projectRequirementRequiredness = [
  'required',
  'recommended',
  'optional',
  'conditional'
] as const;

export type ProjectRequirementRequiredness = (typeof projectRequirementRequiredness)[number];

/**
 * Customer confirmation of a need. Does not publish an opportunity and does not
 * mean ops has approved the requirement for marketplace posting.
 */
export const projectRequirementBuyerDecisions = [
  'pending',
  'confirmed',
  'rejected',
  'postponed'
] as const;

export type ProjectRequirementBuyerDecision = (typeof projectRequirementBuyerDecisions)[number];

export function isProjectRequirementStatus(value: string): value is ProjectRequirementStatus {
  return projectRequirementStatuses.some((status) => status === value);
}

export function isProjectRequirementRequiredness(
  value: string
): value is ProjectRequirementRequiredness {
  return projectRequirementRequiredness.some((entry) => entry === value);
}

export function isProjectRequirementBuyerDecision(
  value: string
): value is ProjectRequirementBuyerDecision {
  return projectRequirementBuyerDecisions.some((entry) => entry === value);
}

/** Buyer may confirm / reject / postpone while the need is still pre-publish. */
export function canBuyerDecideRequirement(status: ProjectRequirementStatus): boolean {
  return status === 'suggested' || status === 'needs_clarification' || status === 'approved';
}

export function canApproveProjectRequirement(status: ProjectRequirementStatus): boolean {
  return status === 'suggested' || status === 'needs_clarification';
}

export function canPublishProjectRequirement(status: ProjectRequirementStatus): boolean {
  return status === 'approved';
}

/** Editable fields before an opportunity is published for this need. */
export function canEditProjectRequirement(status: ProjectRequirementStatus): boolean {
  return status === 'suggested'
    || status === 'needs_clarification'
    || status === 'approved'
    || status === 'rejected';
}

export function canRejectProjectRequirement(status: ProjectRequirementStatus): boolean {
  return status === 'suggested' || status === 'needs_clarification' || status === 'approved';
}

export function canCancelProjectRequirement(status: ProjectRequirementStatus): boolean {
  return status !== 'published' && status !== 'cancelled';
}

export function canRequestRequirementClarification(status: ProjectRequirementStatus): boolean {
  return status === 'suggested' || status === 'approved' || status === 'needs_clarification';
}

export function canAnswerRequirementClarification(status: ProjectRequirementStatus): boolean {
  return status === 'needs_clarification';
}

/** Authors on multi-message requirement clarification threads (MDB-010). */
export const requirementClarificationAuthorKinds = ['ops', 'customer'] as const;

export type RequirementClarificationAuthorKind =
  (typeof requirementClarificationAuthorKinds)[number];

export function isRequirementClarificationAuthorKind(
  value: string
): value is RequirementClarificationAuthorKind {
  return requirementClarificationAuthorKinds.some((kind) => kind === value);
}

export function canPrepareFromRequirement(status: ProjectRequirementStatus): boolean {
  return status === 'suggested' || status === 'approved';
}

export type RequirementPublishReadinessInput = {
  id: string;
  title: string;
  status: string;
  categorySlug: string | null;
  description: string;
  clarificationAnswer?: string | null;
  dependsOn: Array<{
    id: string;
    title: string;
    status: string;
  }>;
};

/**
 * Soft readiness check before ops prepare/publish.
 * Returns reasons to surface as warnings — does not invent a second status machine.
 */
export function assessRequirementPublishReadiness(
  input: RequirementPublishReadinessInput
): { ready: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (!input.categorySlug?.trim()) {
    reasons.push('Missing category slug — hard matching will not find providers.');
  }
  if (!input.description.trim() && input.title.trim().length < 8) {
    reasons.push('Need a clearer title or description before publishing.');
  }
  if (input.status === 'needs_clarification' && !input.clarificationAnswer?.trim()) {
    reasons.push('Buyer clarification is still unanswered.');
  }
  for (const dep of input.dependsOn) {
    if (dep.status === 'cancelled' || dep.status === 'rejected') {
      reasons.push(`Depends on “${dep.title}” which is ${dep.status}.`);
      continue;
    }
    if (dep.status !== 'published' && dep.status !== 'approved') {
      reasons.push(`Depends on “${dep.title}” (${dep.status}) — consider sequencing.`);
    }
  }
  return { ready: reasons.length === 0, reasons };
}

/**
 * Once an opportunity exists for a requirement, field edits are frozen.
 * Ops must clarify, cancel, or open a new requirement instead (MDB-013).
 */
export function canMutateRequirementWithOpportunity(opportunityId: string | null | undefined): boolean {
  return !opportunityId;
}

export const projectRequirementDraftSchema = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(2000).default(''),
  categorySlug: z.string().trim().min(1).max(80).nullable().default(null),
  priority: z.enum(projectRequirementPriorities).default('medium'),
  origin: z.enum(projectRequirementOrigins).default('ai_inferred'),
  confidence: z.number().int().min(0).max(100).default(50),
  reason: z.string().trim().min(8).max(600),
  status: z.enum(projectRequirementStatuses).default('suggested')
}).strict();

export type ProjectRequirementDraft = z.infer<typeof projectRequirementDraftSchema>;

export const opsRequirementWriteSchema = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(2000).default(''),
  categorySlug: z.string().trim().min(1).max(80).nullable().default(null),
  priority: z.enum(projectRequirementPriorities).default('medium'),
  reason: z.string().trim().min(8).max(600)
}).strict();

export type OpsRequirementWriteInput = z.infer<typeof opsRequirementWriteSchema>;

export const requirementClarificationQuestionSchema = z.object({
  question: z.string().trim().min(12).max(1000)
}).strict();

export const requirementClarificationAnswerSchema = z.object({
  answer: z.string().trim().min(8).max(2000)
}).strict();

/** Legacy single-category intake draft helper (describe-need tool). */
export const requirementDraftSchema = z.object({
  category: z.enum(industryCategories),
  customerObjective: z
    .string()
    .trim()
    .min(12, 'Describe what you are trying to achieve (at least 12 characters).')
    .max(500, 'Keep the objective under 500 characters.'),
  businessContext: z.string().trim().max(800, 'Keep the context under 800 characters.').default(''),
  budgetRange: z.string().trim().max(80, 'Keep the budget under 80 characters.').default(''),
  timeline: z.string().trim().max(80, 'Keep the timeline under 80 characters.').default(''),
  requiredCapabilities: z
    .array(z.string().trim().min(3, 'Each capability must be at least 3 characters.').max(80))
    .max(6, 'List no more than 6 capabilities.')
    .default([])
}).strict();

export type RequirementDraftInput = z.infer<typeof requirementDraftSchema>;

export type RequirementDraft = RequirementDraftInput & {
  status: 'draft';
  openQuestions: string[];
};

export function buildRequirementDraft(input: unknown): RequirementDraft {
  const parsed = requirementDraftSchema.parse(input);
  const openQuestions: string[] = [];

  if (!parsed.businessContext) {
    openQuestions.push('What business context or constraints should providers know?');
  }
  if (!parsed.budgetRange) {
    openQuestions.push('What budget range should providers use for their proposals?');
  }
  if (!parsed.timeline) {
    openQuestions.push('When do you need the work to start or finish?');
  }
  if (parsed.requiredCapabilities.length === 0) {
    openQuestions.push('Which specific capabilities or deliverables are important to you?');
  }

  return {
    ...parsed,
    status: 'draft',
    openQuestions
  };
}
