/**
 * Managed provider-type taxonomy (extensible via DB seed, not a closed product enum).
 * Matching still uses category leaf slugs; type drives onboarding questions and UI only.
 */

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

/** Type-specific attribute keys shown in onboarding "capabilities" step. */
export const providerTypeAttributeFields: Record<string, Array<{ key: string; label: string; hint: string }>> = {
  manufacturer: [
    { key: 'moq', label: 'Minimum order quantity', hint: 'e.g. 500 units' },
    { key: 'leadTime', label: 'Typical production lead time', hint: 'e.g. 4–6 weeks' },
    { key: 'oemOdm', label: 'OEM / ODM / private label', hint: 'What you support' },
    { key: 'capacity', label: 'Monthly capacity', hint: 'Honest range' }
  ],
  workshop: [
    { key: 'processes', label: 'Fabrication processes', hint: 'CNC, welding, etc.' },
    { key: 'materials', label: 'Materials handled', hint: 'Steel, wood, aluminum…' },
    { key: 'maxSize', label: 'Max job size / dimensions', hint: 'Optional' }
  ],
  'raw-material-supplier': [
    { key: 'materialTypes', label: 'Material types', hint: 'Grades / families' },
    { key: 'moq', label: 'MOQ', hint: 'Units or tons' },
    { key: 'stock', label: 'Stock availability', hint: 'In stock / lead time' }
  ],
  logistics: [
    { key: 'modes', label: 'Transport modes', hint: 'Road, sea, air…' },
    { key: 'coverage', label: 'Coverage', hint: 'Cities / corridors' },
    { key: 'fleet', label: 'Fleet / capacity notes', hint: 'Honest capacity' }
  ],
  'software-company': [
    { key: 'stack', label: 'Primary technologies', hint: 'Languages / frameworks' },
    { key: 'deliveryModel', label: 'Delivery model', hint: 'Fixed scope, squad, support…' },
    { key: 'teamSize', label: 'Delivery team size', hint: 'Range is fine' }
  ],
  'digital-agency': [
    { key: 'channels', label: 'Channels / specialties', hint: 'SEO, paid, brand…' },
    { key: 'packages', label: 'Engagement model', hint: 'Retainer / project' }
  ],
  construction: [
    { key: 'disciplines', label: 'Disciplines', hint: 'MEP, fit-out, civil…' },
    { key: 'coverage', label: 'Geographic coverage', hint: 'Cities / regions' },
    { key: 'licenses', label: 'Licenses / insurance notes', hint: 'Do not claim unverified licenses' }
  ],
  'professional-services': [
    { key: 'specializations', label: 'Specializations', hint: 'Tax, formation, HR…' },
    { key: 'jurisdictions', label: 'Jurisdictions served', hint: 'Where you can practice' }
  ],
  other: [
    { key: 'specialty', label: 'Primary specialty', hint: 'What buyers should know first' }
  ]
};

export function attributeFieldsForType(providerTypeSlug: string | null | undefined) {
  if (!providerTypeSlug) {
    return providerTypeAttributeFields.other;
  }
  return providerTypeAttributeFields[providerTypeSlug] ?? providerTypeAttributeFields.other;
}
