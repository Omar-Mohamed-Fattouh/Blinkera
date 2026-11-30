import { categoryCatalog } from '@blinkera/domain/categories';
import { projectStatuses } from '@blinkera/domain/projects';
import { providerProfileStatuses } from '@blinkera/domain/providers';
import { z } from 'zod';

const supportedCategorySlugs = new Set(categoryCatalog.map((category) => category.slug));

export const projectInputSchema = z.object({
  name: z.string().trim().min(2).max(120),
  objective: z.string().trim().min(12).max(500),
  budget: z.string().trim().max(80).default(''),
  deadline: z.string().trim().max(80).default('')
}).strict();

export const projectTransitionSchema = z.object({
  projectId: z.uuid(),
  status: z.enum(projectStatuses)
}).strict();

export const projectDraftAttachmentSchema = z.object({
  projectId: z.uuid(),
  draftId: z.uuid()
}).strict();

export const providerProfileInputSchema = z.object({
  summary: z.string().trim().min(20).max(800),
  serviceArea: z.string().trim().min(2).max(160),
  categorySlugs: z.array(z.string().trim().min(1).max(80)).min(1).max(6),
  capabilities: z.array(z.string().trim().min(3).max(80)).max(8)
}).strict().superRefine((value, context) => {
  if (new Set(value.categorySlugs).size !== value.categorySlugs.length) {
    context.addIssue({ code: 'custom', path: ['categorySlugs'], message: 'Choose each category once.' });
  }
  if (value.categorySlugs.some((slug) => !supportedCategorySlugs.has(slug))) {
    context.addIssue({ code: 'custom', path: ['categorySlugs'], message: 'Choose a supported category.' });
  }
  if (new Set(value.capabilities.map((capability) => capability.toLocaleLowerCase())).size !== value.capabilities.length) {
    context.addIssue({ code: 'custom', path: ['capabilities'], message: 'Enter each capability once.' });
  }
});

export const providerProfileTransitionSchema = z.object({
  status: z.enum(providerProfileStatuses)
}).strict();
