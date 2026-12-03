import { z } from 'zod';
import { industryCategories } from '@blinkera/domain/categories';
import { requestStatuses } from '@blinkera/domain/requirements';

export const requestStatusSchema = z.enum(requestStatuses);

export const savedRequestDraftSchema = z.object({
  id: z.uuid(),
  category: z.enum(industryCategories),
  customerObjective: z.string(),
  businessContext: z.string(),
  budgetRange: z.string(),
  timeline: z.string(),
  requiredCapabilities: z.array(z.string()),
  status: requestStatusSchema,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  openQuestions: z.array(z.string()).optional()
}).strict();

export const requestDraftListResponseSchema = z.object({
  drafts: z.array(savedRequestDraftSchema),
  hasMore: z.boolean(),
  scope: z.enum(['browser', 'organization'])
}).strict();

export type SavedRequestDraft = z.infer<typeof savedRequestDraftSchema>;
