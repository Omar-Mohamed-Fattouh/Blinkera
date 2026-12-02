import { categoryCatalog } from '@blinkera/domain/categories';
import { projectStatuses } from '@blinkera/domain/projects';
import { employeeBands, providerTypeCatalog } from '@blinkera/domain/provider-types';
import { providerProfileStatuses } from '@blinkera/domain/providers';
import { z } from 'zod';

const supportedCategorySlugs = new Set(categoryCatalog.map((category) => category.slug));
const supportedProviderTypeSlugs = new Set(providerTypeCatalog.map((entry) => entry.slug));

export const projectInputSchema = z.object({
  name: z.string().trim().min(2).max(120),
  objective: z.string().trim().min(12).max(4000),
  budget: z.string().trim().max(1000).default(''),
  deadline: z.string().trim().max(1000).default('')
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
  capabilities: z
    .array(z.string().trim().min(3).max(80))
    .max(20, 'List no more than 20 capabilities.'),
  providerTypeSlug: z.string().trim().min(1).max(80).optional().or(z.literal('')),
  legalName: z.string().trim().max(160).optional().default(''),
  websiteUrl: z.string().trim().max(300).optional().default(''),
  hqCountry: z.string().trim().max(80).optional().default(''),
  hqCity: z.string().trim().max(120).optional().default(''),
  yearEstablished: z.coerce.number().int().min(1800).max(new Date().getFullYear() + 1).optional().nullable(),
  employeeBand: z.enum(employeeBands).optional().or(z.literal(''))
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
  if (value.providerTypeSlug && !supportedProviderTypeSlugs.has(value.providerTypeSlug)) {
    context.addIssue({ code: 'custom', path: ['providerTypeSlug'], message: 'Choose a supported provider type.' });
  }
  if (value.websiteUrl) {
    try {
      const parsed = new URL(value.websiteUrl);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        context.addIssue({ code: 'custom', path: ['websiteUrl'], message: 'Website must use http or https.' });
      }
    } catch {
      context.addIssue({ code: 'custom', path: ['websiteUrl'], message: 'Enter a valid website URL.' });
    }
  }
});

export const providerProfileTransitionSchema = z.object({
  status: z.enum(providerProfileStatuses)
}).strict();
