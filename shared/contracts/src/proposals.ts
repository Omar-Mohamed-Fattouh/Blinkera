import { z } from 'zod';

export const proposalInputSchema = z.object({
  opportunityId: z.uuid(),
  title: z.string().trim().min(3).max(160),
  summary: z.string().trim().min(20).max(1200),
  priceAmount: z.string().trim().regex(/^\d+(\.\d{1,2})?$/, 'Enter a decimal-safe amount like 10000.00'),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).default('EGP'),
  deliveryTimeline: z.string().trim().min(2).max(160),
  commercialTerms: z.string().trim().max(1200).default('')
}).strict();

export const proposalSubmitSchema = z.object({
  proposalId: z.uuid()
}).strict();
