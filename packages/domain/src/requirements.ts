import { z } from 'zod';
import { industryCategories } from './categories';

export { industryCategories } from './categories';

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
