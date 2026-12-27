/**
 * Managed provider-type taxonomy (extensible via DB seed, not a closed product enum).
 * Matching still uses category leaf slugs; type drives onboarding questions and UI only.
 */

import { additionalProviderTypes } from './provider-ecosystem';

export const providerVerificationStatuses = [
  'unverified',
  'profile_incomplete',
  'documents_submitted',
  'under_review',
  'verified',
  'rejected',
  'expired'
] as const;

export type ProviderVerificationStatus = (typeof providerVerificationStatuses)[number];

export function isProviderVerificationStatus(value: string): value is ProviderVerificationStatus {
  return providerVerificationStatuses.some((status) => status === value);
}

/** Listing in the directory is independent of verification (ADR 0003). */
export function verificationBadgeLabel(status: ProviderVerificationStatus): string {
  switch (status) {
    case 'verified':
      return 'Verified business';
    case 'under_review':
      return 'Documents under review';
    case 'documents_submitted':
      return 'Documents submitted';
    case 'rejected':
      return 'Verification rejected';
    case 'expired':
      return 'Verification expired';
    case 'profile_incomplete':
      return 'Profile incomplete';
    default:
      return 'Unverified';
  }
}

export const providerOnboardingSteps = [
  'identity',
  'type',
  'services',
  'capabilities',
  'portfolio',
  'documents',
  'ai_review',
  'preview'
] as const;

export type ProviderOnboardingStep = (typeof providerOnboardingSteps)[number];

export function isProviderOnboardingStep(value: string): value is ProviderOnboardingStep {
  return providerOnboardingSteps.some((step) => step === value);
}

export type ProviderTypeDefinition = {
  slug: string;
  label: string;
  description: string;
  /** Suggested leaf category slugs from the industry catalog (hints only). */
  suggestedCategorySlugs: string[];
  sortOrder: number;
};

/**
 * Seed catalog for provider_types. Ops may add rows in DB later without code changes
 * once admin taxonomy UI exists; this list boots empty databases consistently.
 */
export const providerTypeCatalog: readonly ProviderTypeDefinition[] = [
  {
    slug: 'manufacturer',
    label: 'Manufacturer / Factory',
    description: 'Produces finished or semi-finished goods, including contract / OEM manufacturing.',
    suggestedCategorySlugs: ['manufacturing', 'packaging-and-printing'],
    sortOrder: 10
  },
  {
    slug: 'workshop',
    label: 'Workshop / Fabrication',
    description: 'CNC, welding, carpentry, custom fabrication, prototypes, and specialized shop work.',
    suggestedCategorySlugs: ['manufacturing', 'engineering', 'maintenance'],
    sortOrder: 20
  },
  {
    slug: 'raw-material-supplier',
    label: 'Raw Material Supplier',
    description: 'Supplies materials, ingredients, grades, and bulk inputs.',
    suggestedCategorySlugs: ['raw-materials'],
    sortOrder: 30
  },
  {
    slug: 'product-supplier',
    label: 'Product Supplier / Wholesaler',
    description: 'Wholesales or distributes finished products and SKUs.',
    suggestedCategorySlugs: ['suppliers'],
    sortOrder: 40
  },
  {
    slug: 'distributor',
    label: 'Distributor / Importer / Exporter',
    description: 'Import, export, and distribution of goods across markets.',
    suggestedCategorySlugs: ['suppliers', 'logistics'],
    sortOrder: 50
  },
  {
    slug: 'logistics',
    label: 'Shipping & Logistics',
    description: 'Freight, warehousing, customs, and distribution services.',
    suggestedCategorySlugs: ['logistics'],
    sortOrder: 60
  },
  {
    slug: 'software-company',
    label: 'Software Company',
    description: 'Custom software, SaaS, apps, cloud, AI, and related technology delivery.',
    suggestedCategorySlugs: ['software-development', 'technology', 'ui-ux-design'],
    sortOrder: 70
  },
  {
    slug: 'digital-agency',
    label: 'Marketing / Creative Agency',
    description: 'Branding, performance marketing, content, design, and creative production.',
    suggestedCategorySlugs: ['digital-marketing', 'ui-ux-design'],
    sortOrder: 80
  },
  {
    slug: 'construction',
    label: 'Construction / Engineering',
    description: 'Contracting, fit-out, MEP, architecture-related delivery, and site works.',
    suggestedCategorySlugs: ['construction', 'engineering'],
    sortOrder: 90
  },
  {
    slug: 'maintenance',
    label: 'Maintenance & Equipment',
    description: 'Maintenance, repair, equipment supply or rental.',
    suggestedCategorySlugs: ['maintenance', 'equipment'],
    sortOrder: 100
  },
  {
    slug: 'professional-services',
    label: 'Professional Services',
    description: 'Accounting, legal, consulting, recruitment, and similar advisory firms.',
    suggestedCategorySlugs: ['accounting', 'legal-services', 'consulting', 'recruitment', 'professional-services'],
    sortOrder: 110
  },
  ...additionalProviderTypes.map((entry) => ({ ...entry, suggestedCategorySlugs: [...entry.suggestedCategorySlugs] })),
  {
    slug: 'other',
    label: 'Other Business Provider',
    description: 'Legitimate B2B providers that do not fit the seeded types yet.',
    suggestedCategorySlugs: ['other'],
    sortOrder: 999
  }
] as const;

export function getProviderType(slug: string | null | undefined): ProviderTypeDefinition | null {
  if (!slug) {
    return null;
  }
  return providerTypeCatalog.find((entry) => entry.slug === slug) ?? null;
}

export function isKnownProviderTypeSlug(slug: string): boolean {
  return providerTypeCatalog.some((entry) => entry.slug === slug);
}

export const employeeBands = [
  '1-5',
  '6-20',
  '21-50',
  '51-200',
  '201-1000',
  '1000+'
] as const;

export type EmployeeBand = (typeof employeeBands)[number];

export function isEmployeeBand(value: string): value is EmployeeBand {
  return employeeBands.some((band) => band === value);
}

/**
 * Rough completeness for onboarding progress (0–100). Not a ranking score.
 * Does not invent reputation; only checks whether core profile fields are present.
 */
export function computeProviderProfileCompleteness(input: {
  summary: string;
  serviceArea: string;
  providerTypeSlug: string | null;
  categoryCount: number;
  capabilityCount: number;
  websiteUrl?: string | null;
  hqCity?: string | null;
  yearEstablished?: number | null;
  portfolioCount?: number;
  documentCount?: number;
}): number {
  const checks = [
    Boolean(input.providerTypeSlug),
    input.summary.trim().length >= 40,
    input.serviceArea.trim().length >= 2,
    input.categoryCount >= 1,
    input.capabilityCount >= 1,
    Boolean(input.websiteUrl?.trim()),
    Boolean(input.hqCity?.trim()),
    Boolean(input.yearEstablished && input.yearEstablished >= 1800),
    (input.portfolioCount ?? 0) >= 1,
    (input.documentCount ?? 0) >= 1
  ];
  return Math.round((100 * checks.filter(Boolean).length) / checks.length);
}

export function nextOnboardingStep(step: ProviderOnboardingStep): ProviderOnboardingStep | null {
  const index = providerOnboardingSteps.indexOf(step);
  if (index < 0 || index >= providerOnboardingSteps.length - 1) {
    return null;
  }
  return providerOnboardingSteps[index + 1]!;
}

export function previousOnboardingStep(step: ProviderOnboardingStep): ProviderOnboardingStep | null {
  const index = providerOnboardingSteps.indexOf(step);
  if (index <= 0) {
    return null;
  }
  return providerOnboardingSteps[index - 1]!;
}

export type ProviderTypeAttributeField = {
  key: string;
  label: string;
  hint: string;
  /** Soft guidance only — UI may mark as recommended, never invent answers. */
  recommended?: boolean;
};

/** Type-specific attribute keys shown in onboarding "capabilities" step. */
export const providerTypeAttributeFields: Record<string, ProviderTypeAttributeField[]> = {
  manufacturer: [
    { key: 'products', label: 'Primary products', hint: 'What you make', recommended: true },
    { key: 'processes', label: 'Production processes', hint: 'Cut/sew, injection, assembly…' },
    { key: 'moq', label: 'Minimum order quantity', hint: 'e.g. 500 units', recommended: true },
    { key: 'leadTime', label: 'Typical production lead time', hint: 'e.g. 4–6 weeks', recommended: true },
    { key: 'oemOdm', label: 'OEM / ODM / private label', hint: 'What you support' },
    { key: 'capacity', label: 'Monthly capacity', hint: 'Honest range', recommended: true },
    { key: 'qualityStandards', label: 'Quality standards', hint: 'ISO, AQL, in-house QC — do not invent certifications' },
    { key: 'sampling', label: 'Sampling', hint: 'Sample lead time / policy' }
  ],
  workshop: [
    { key: 'specialization', label: 'Specialization', hint: 'Primary shop specialty', recommended: true },
    { key: 'processes', label: 'Fabrication processes', hint: 'CNC, welding, etc.', recommended: true },
    { key: 'equipment', label: 'Key equipment', hint: 'Machines buyers care about' },
    { key: 'materials', label: 'Materials handled', hint: 'Steel, wood, aluminum…' },
    { key: 'capacity', label: 'Daily / monthly capacity', hint: 'Honest range' },
    { key: 'maxSize', label: 'Max job size / dimensions', hint: 'Optional' },
    { key: 'delivery', label: 'Delivery', hint: 'Pickup / local delivery notes' }
  ],
  'raw-material-supplier': [
    { key: 'materialTypes', label: 'Material types', hint: 'Grades / families', recommended: true },
    { key: 'moq', label: 'MOQ', hint: 'Units or tons', recommended: true },
    { key: 'stock', label: 'Stock availability', hint: 'In stock / lead time' },
    { key: 'grades', label: 'Grades / specs', hint: 'Do not invent certifications' }
  ],
  'product-supplier': [
    { key: 'productLines', label: 'Product lines', hint: 'Categories / SKUs', recommended: true },
    { key: 'moq', label: 'MOQ', hint: 'Per SKU or order', recommended: true },
    { key: 'brands', label: 'Brands carried', hint: 'Optional' },
    { key: 'fulfillment', label: 'Fulfillment', hint: 'Warehouse / dropship notes' }
  ],
  distributor: [
    { key: 'tradeLanes', label: 'Trade lanes', hint: 'Import / export corridors', recommended: true },
    { key: 'productFocus', label: 'Product focus', hint: 'What you distribute' },
    { key: 'customs', label: 'Customs support', hint: 'Yes / limited / partner' },
    { key: 'warehousing', label: 'Warehousing', hint: 'Own / partner / none' }
  ],
  logistics: [
    { key: 'modes', label: 'Transport modes', hint: 'Road, sea, air…', recommended: true },
    { key: 'coverage', label: 'Geographic routes', hint: 'Cities / corridors', recommended: true },
    { key: 'vehicleTypes', label: 'Vehicle / asset types', hint: 'Trucks, reefers, containers…' },
    { key: 'cargoTypes', label: 'Cargo types', hint: 'General, cold chain, hazardous limits' },
    { key: 'capacity', label: 'Weight / volume capacity', hint: 'Honest range' },
    { key: 'warehousing', label: 'Warehousing', hint: 'Yes / partner / none' },
    { key: 'customs', label: 'Customs services', hint: 'If offered' },
    { key: 'insurance', label: 'Insurance notes', hint: 'Do not invent coverage claims' }
  ],
  'software-company': [
    { key: 'stack', label: 'Primary technologies', hint: 'Languages / frameworks', recommended: true },
    { key: 'projectTypes', label: 'Project types', hint: 'MVP, enterprise, mobile…', recommended: true },
    { key: 'deliveryModel', label: 'Delivery model', hint: 'Fixed scope, squad, support…', recommended: true },
    { key: 'teamSize', label: 'Delivery team size', hint: 'Range is fine' },
    { key: 'methodology', label: 'Delivery methodology', hint: 'Agile / waterfall / hybrid' },
    { key: 'support', label: 'Support & maintenance', hint: 'SLA ranges — honest only' },
    { key: 'security', label: 'Security capabilities', hint: 'Do not invent certifications' }
  ],
  'digital-agency': [
    { key: 'channels', label: 'Channels / specialties', hint: 'SEO, paid, brand…', recommended: true },
    { key: 'industries', label: 'Industries served', hint: 'Optional' },
    { key: 'campaignTypes', label: 'Campaign types', hint: 'Launch, always-on…' },
    { key: 'packages', label: 'Engagement model', hint: 'Retainer / project', recommended: true },
    { key: 'platforms', label: 'Platforms', hint: 'Meta, Google, TikTok…' },
    { key: 'reporting', label: 'Reporting', hint: 'Cadence / dashboards' }
  ],
  construction: [
    { key: 'disciplines', label: 'Disciplines', hint: 'MEP, fit-out, civil…', recommended: true },
    { key: 'coverage', label: 'Geographic coverage', hint: 'Cities / regions', recommended: true },
    { key: 'licenses', label: 'Licenses / insurance notes', hint: 'Do not claim unverified licenses' },
    { key: 'projectScale', label: 'Typical project scale', hint: 'Honest range' }
  ],
  maintenance: [
    { key: 'serviceTypes', label: 'Service types', hint: 'Preventive, emergency…', recommended: true },
    { key: 'equipmentFocus', label: 'Equipment focus', hint: 'What you service or supply' },
    { key: 'coverage', label: 'Coverage', hint: 'Cities / sites' },
    { key: 'sla', label: 'Response notes', hint: 'Honest response windows only' }
  ],
  'professional-services': [
    { key: 'specializations', label: 'Specializations', hint: 'Tax, formation, HR…', recommended: true },
    { key: 'jurisdictions', label: 'Jurisdictions served', hint: 'Where you can practice', recommended: true },
    { key: 'engagement', label: 'Engagement model', hint: 'Hourly / fixed / retainer' }
  ],
  other: [
    { key: 'specialty', label: 'Primary specialty', hint: 'What buyers should know first', recommended: true }
  ]
};

export function attributeFieldsForType(providerTypeSlug: string | null | undefined) {
  if (!providerTypeSlug) {
    return providerTypeAttributeFields.other;
  }
  return providerTypeAttributeFields[providerTypeSlug] ?? providerTypeAttributeFields.other;
}

/**
 * Sanitize type-specific attributes: keep known keys only, clip values, never invent data.
 */
export function sanitizeProviderTypeAttributes(
  providerTypeSlug: string | null | undefined,
  raw: Record<string, unknown>
): Record<string, string> {
  const fields = attributeFieldsForType(providerTypeSlug);
  const allowed = new Set(fields.map((field) => field.key));
  const cleaned: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (!allowed.has(key) || typeof value !== 'string') {
      continue;
    }
    const clipped = value.trim().slice(0, 500);
    if (clipped) {
      cleaned[key] = clipped;
    }
  }
  return cleaned;
}
