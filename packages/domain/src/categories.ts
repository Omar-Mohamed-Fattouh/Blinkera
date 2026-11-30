import { z } from 'zod';

export const industryCategories = [
  'Manufacturing',
  'Raw Materials',
  'Suppliers',
  'Logistics',
  'Technology',
  'Software Development',
  'Digital Marketing',
  'Packaging and Printing',
  'Construction',
  'Engineering',
  'Accounting',
  'Legal Services',
  'Consulting',
  'Recruitment',
  'Equipment',
  'Maintenance',
  'Professional Services',
  'Other'
] as const;

export const industryCategorySchema = z.enum(industryCategories);
export type IndustryCategory = (typeof industryCategories)[number];

export const categoryCatalog = industryCategories.map((label) => ({
  label,
  slug: label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}));

export function getCategorySlug(label: IndustryCategory): string {
  const category = categoryCatalog.find((item) => item.label === label);
  if (!category) {
    throw new Error(`Unknown industry category: ${label}`);
  }
  return category.slug;
}
