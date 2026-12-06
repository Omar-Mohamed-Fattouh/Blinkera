import { z } from 'zod';

export const industryCategories = [
  'Manufacturing',
  'Apparel Manufacturing',
  'Food Processing',
  'Raw Materials',
  'Suppliers',
  'Logistics',
  'Cold-Chain Logistics',
  'Technology',
  'Software Development',
  'UI/UX Design',
  'Digital Marketing',
  'Packaging and Printing',
  'Construction',
  'Hospitality Fit-out',
  'Engineering',
  'Accounting',
  'Legal Services',
  'Consulting',
  'Recruitment',
  'Equipment',
  'Commercial Kitchen Equipment',
  'Medical Equipment',
  'Maintenance',
  'Professional Services',
  'Agriculture Supply',
  'Renewable Energy',
  'Waste and Recycling',
  'Event Production',
  'Fashion Product Development',
  'Other'
] as const;

export const industryCategorySchema = z.enum(industryCategories);
export type IndustryCategory = (typeof industryCategories)[number];

export const categoryCatalog = industryCategories.map((label) => ({
  label,
  slug: label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
  parentSlug: null as string | null
}));

/**
 * Top-level taxonomy groups (Provider Ecosystem 2.0). Leaf industry categories keep
 * existing slugs so opportunity matching does not break. Parents are for navigation/UI.
 */
export const categoryParentGroups = [
  { slug: 'group-manufacturing-industrial', label: 'Manufacturing & Industrial Production' },
  { slug: 'group-materials-supply', label: 'Materials, Supply & Distribution' },
  { slug: 'group-logistics', label: 'Shipping, Logistics & Warehousing' },
  { slug: 'group-technology', label: 'Software & Technology' },
  { slug: 'group-marketing-creative', label: 'Marketing & Creative' },
  { slug: 'group-construction-engineering', label: 'Construction & Engineering' },
  { slug: 'group-food-hospitality', label: 'Food, Beverage & Hospitality' },
  { slug: 'group-healthcare', label: 'Healthcare & Medical' },
  { slug: 'group-agriculture', label: 'Agriculture & Natural Resources' },
  { slug: 'group-energy-environment', label: 'Energy & Environment' },
  { slug: 'group-events-media', label: 'Events, Media & Creative Production' },
  { slug: 'group-professional', label: 'Business & Professional Services' },
  { slug: 'group-other', label: 'Other Business Services' }
] as const;

const leafParentBySlug: Record<string, string> = {
  manufacturing: 'group-manufacturing-industrial',
  'apparel-manufacturing': 'group-manufacturing-industrial',
  'food-processing': 'group-food-hospitality',
  equipment: 'group-manufacturing-industrial',
  'commercial-kitchen-equipment': 'group-food-hospitality',
  maintenance: 'group-manufacturing-industrial',
  'raw-materials': 'group-materials-supply',
  suppliers: 'group-materials-supply',
  'packaging-and-printing': 'group-materials-supply',
  logistics: 'group-logistics',
  'cold-chain-logistics': 'group-logistics',
  technology: 'group-technology',
  'software-development': 'group-technology',
  'ui-ux-design': 'group-technology',
  'digital-marketing': 'group-marketing-creative',
  'fashion-product-development': 'group-marketing-creative',
  construction: 'group-construction-engineering',
  'hospitality-fit-out': 'group-food-hospitality',
  engineering: 'group-construction-engineering',
  accounting: 'group-professional',
  'legal-services': 'group-professional',
  consulting: 'group-professional',
  recruitment: 'group-professional',
  'professional-services': 'group-professional',
  'medical-equipment': 'group-healthcare',
  'agriculture-supply': 'group-agriculture',
  'renewable-energy': 'group-energy-environment',
  'waste-and-recycling': 'group-energy-environment',
  'event-production': 'group-events-media',
  other: 'group-other'
};

/** Full taxonomy rows for DB sync: parents first, then leaves with parent_slug. */
export const categoryTaxonomyCatalog: Array<{ slug: string; label: string; parentSlug: string | null }> = [
  ...categoryParentGroups.map((group) => ({
    slug: group.slug,
    label: group.label,
    parentSlug: null
  })),
  ...categoryCatalog.map((leaf) => ({
    slug: leaf.slug,
    label: leaf.label,
    parentSlug: leafParentBySlug[leaf.slug] ?? 'group-other'
  }))
];

export function getCategorySlug(label: IndustryCategory): string {
  const category = categoryCatalog.find((item) => item.label === label);
  if (!category) {
    throw new Error(`Unknown industry category: ${label}`);
  }
  return category.slug;
}

/**
 * Human-readable sourcing role per category — used so buyers/ops can see
 * who supplies materials vs who manufactures vs who builds software, etc.
 */
export const categorySourcingRoles: Record<string, string> = {
  manufacturing: 'Manufactures or assembles the product',
  'apparel-manufacturing': 'Cuts, sews, or produces garments and apparel',
  'food-processing': 'Processes or manufactures food and beverage products',
  'raw-materials': 'Supplies materials or ingredients',
  suppliers: 'Wholesales or distributes finished goods',
  logistics: 'Moves, stores, or fulfills shipments',
  'cold-chain-logistics': 'Moves or stores temperature-controlled goods',
  technology: 'Provides hardware / IoT / technical systems',
  'software-development': 'Builds software or digital platforms',
  'ui-ux-design': 'Designs product UX/UI',
  'digital-marketing': 'Runs acquisition and launch marketing',
  'packaging-and-printing': 'Produces packaging and print',
  construction: 'Builds or fits out physical spaces',
  'hospitality-fit-out': 'Fits out cafes, restaurants, hotels, and kitchens',
  engineering: 'Engineers processes, tooling, or systems',
  accounting: 'Handles books, tax, or audit',
  'legal-services': 'Provides legal / compliance counsel',
  consulting: 'Advises on strategy or operations',
  recruitment: 'Sources talent and staffing',
  equipment: 'Supplies machinery or equipment',
  'commercial-kitchen-equipment': 'Supplies commercial kitchen and F&B equipment',
  'medical-equipment': 'Supplies medical devices, clinic, or lab equipment',
  maintenance: 'Maintains facilities or equipment',
  'professional-services': 'Delivers managed professional services',
  'agriculture-supply': 'Supplies agricultural equipment, inputs, or farm systems',
  'renewable-energy': 'Delivers solar / renewable energy systems',
  'waste-and-recycling': 'Handles waste, recycling, or environmental treatment',
  'event-production': 'Produces events, exhibitions, AV, or media',
  'fashion-product-development': 'Develops fashion samples, patterns, and collections',
  other: 'Covers a specialized need outside the core catalog'
};

export function getCategorySourcingRole(categorySlug: string | null | undefined): string {
  if (!categorySlug) {
    return 'Fulfills a specialized project need';
  }
  return categorySourcingRoles[categorySlug] ?? 'Fulfills a specialized project need';
}
