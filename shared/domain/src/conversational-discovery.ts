import { z } from 'zod';
import {
  discoveryAnswerSchema,
  type DiscoveryAnswer,
  type DiscoveryStage
} from './business-discovery';
import {
  buildDeterministicBusinessBlueprint,
  type BlueprintField,
  type BlueprintFieldSource,
  type BusinessBlueprint
} from './business-blueprint';
import { buildDeterministicProjectAnalysis } from './project-analysis';

export const briefFieldStatuses = [
  'confirmed',
  'suggested',
  'inferred',
  'missing',
  'needs_clarification',
  'optional'
] as const;

export type BriefFieldStatus = (typeof briefFieldStatuses)[number];

export const briefFieldProvenances = [
  'customer_confirmed',
  'ai_suggested',
  'inferred',
  'unknown',
  'requires_confirmation',
  'document_derived'
] as const;

export type BriefFieldProvenance = (typeof briefFieldProvenances)[number];

export const briefFieldSchema = z.object({
  value: z.string().max(20_000).default(''),
  status: z.enum(briefFieldStatuses).default('missing'),
  provenance: z.enum(briefFieldProvenances).default('unknown'),
  confidence: z.number().int().min(0).max(100).nullable().default(null),
  sourceMessageId: z.string().max(80).nullable().default(null),
  sourceAttachmentId: z.string().max(80).nullable().default(null),
  updatedAt: z.string().max(64).default(() => new Date().toISOString()),
  previousValue: z.string().max(20_000).nullable().default(null)
});

export type BriefField = z.infer<typeof briefFieldSchema>;

export const briefContradictionSchema = z.object({
  id: z.string().min(2).max(80),
  section: z.string().min(2).max(40),
  field: z.string().min(2).max(40),
  previousValue: z.string().max(500),
  incomingValue: z.string().max(500),
  summary: z.string().max(400),
  resolved: z.boolean().default(false)
});

export type BriefContradiction = z.infer<typeof briefContradictionSchema>;

export const briefExtractedRequirementSchema = z.object({
  id: z.string().min(2).max(80),
  title: z.string().min(2).max(160),
  description: z.string().max(800).default(''),
  scope: z.string().max(800).default(''),
  specifications: z.string().max(800).default(''),
  budgetAllocation: z.string().max(240).default(''),
  providerCapabilities: z.array(z.string().max(120)).max(8).default([]),
  dependsOn: z.array(z.string().max(80)).max(8).default([]),
  executionMode: z.enum(['sequential', 'parallel', 'conditional', 'optional']).default('sequential'),
  providerFulfillment: z.enum(['single_or_multiple', 'single_provider', 'multiple_providers']).default('single_or_multiple'),
  timeline: z.string().max(240).default(''),
  constraints: z.string().max(400).default(''),
  categorySlug: z.string().max(80).nullable().default(null),
  priority: z.enum(['critical', 'high', 'medium', 'low', 'optional']).default('high'),
  requiredness: z.enum(['required', 'conditional', 'optional']).default('required'),
  status: z.enum(['confirmed', 'suggested', 'needs_clarification']).default('suggested'),
  provenance: z.enum(briefFieldProvenances).default('ai_suggested'),
  missingInformation: z.string().max(600).default('')
});

export type BriefExtractedRequirement = z.infer<typeof briefExtractedRequirementSchema>;

export const industryProfiles = [
  'general',
  'manufacturing',
  'software',
  'construction',
  'food',
  'retail',
  'services'
] as const;

export type IndustryProfile = (typeof industryProfiles)[number];

export const briefDynamicAttributeSchema = z.object({
  key: z.string().min(2).max(64),
  label: z.string().min(2).max(120),
  labelAr: z.string().min(2).max(120).default(''),
  description: z.string().max(400).default(''),
  industry: z.enum(industryProfiles).default('general'),
  value: z.string().max(4000).default(''),
  status: z.enum(briefFieldStatuses).default('optional'),
  provenance: z.enum(briefFieldProvenances).default('unknown'),
  importance: z.enum(['critical', 'high', 'medium', 'low']).default('medium'),
  mandatory: z.boolean().default(false),
  notApplicable: z.boolean().default(false),
  confidence: z.number().int().min(0).max(100).nullable().default(null),
  sourceMessageId: z.string().max(80).nullable().default(null),
  dependencies: z.array(z.string().max(64)).max(6).default([]),
  updatedAt: z.string().max(64).default(() => new Date().toISOString()),
  previousValue: z.string().max(4000).nullable().default(null),
  sourceAttachmentId: z.string().max(80).nullable().default(null)
});

export type BriefDynamicAttribute = z.infer<typeof briefDynamicAttributeSchema>;

export const briefConsultantStateSchema = z.object({
  detectedIntents: z.array(z.string().max(64)).max(8).default([]),
  consultantAdvice: z.string().max(1500).nullable().default(null),
  assumptions: z.array(z.string().max(300)).max(8).default([]),
  aiReadyToFinalize: z.boolean().default(false),
  aiMissingReason: z.string().max(500).nullable().default(null),
  conversationSummary: z.string().max(2500).default('')
});

export type BriefConsultantState = z.infer<typeof briefConsultantStateSchema>;

export const briefHistoryKinds = [
  'field_confirmed',
  'field_edited',
  'suggestion_rejected',
  'contradiction_detected',
  'contradiction_resolved',
  'direction_changed',
  'document_extracted',
  'dynamic_attribute_updated'
] as const;

export type BriefHistoryKind = (typeof briefHistoryKinds)[number];

export const briefHistoryEntrySchema = z.object({
  id: z.string().min(2).max(80),
  timestamp: z.string().max(64),
  actor: z.enum(['buyer', 'ai', 'system']).default('buyer'),
  kind: z.enum(briefHistoryKinds),
  target: z.string().min(2).max(120),
  previousValue: z.string().max(500).default(''),
  newValue: z.string().max(500).default(''),
  source: z.string().max(120).default('inline_edit'),
  reason: z.string().max(400).default('')
});

export type BriefHistoryEntry = z.infer<typeof briefHistoryEntrySchema>;

export const liveBusinessBriefSchema = z.object({
  title: z.string().max(160).default(''),
  industryProfile: z.enum(industryProfiles).default('general'),
  overview: z.object({
    objective: briefFieldSchema,
    businessType: briefFieldSchema,
    industry: briefFieldSchema,
    targetMarket: briefFieldSchema,
    location: briefFieldSchema
  }),
  productOrService: z.object({
    description: briefFieldSchema,
    categories: briefFieldSchema,
    technicalSpecs: briefFieldSchema,
    qualityExpectations: briefFieldSchema,
    customization: briefFieldSchema
  }),
  budgetAndResources: z.object({
    estimatedBudget: briefFieldSchema,
    availableResources: briefFieldSchema,
    budgetAllocation: briefFieldSchema,
    financialConstraints: briefFieldSchema
  }),
  executionRequirements: z.object({
    requiredServices: briefFieldSchema,
    requiredSuppliers: briefFieldSchema,
    productionRequirements: briefFieldSchema,
    operationalRequirements: briefFieldSchema,
    dependencies: briefFieldSchema
  }),
  timeline: z.object({
    expectedLaunchDate: briefFieldSchema,
    deliveryDates: briefFieldSchema,
    milestones: briefFieldSchema
  }),
  additionalInfo: z.object({
    preferences: briefFieldSchema,
    constraints: briefFieldSchema,
    risks: briefFieldSchema,
    unresolvedDecisions: briefFieldSchema
  }),
  dynamicAttributes: z.array(briefDynamicAttributeSchema).max(24).default([]),
  requirements: z.array(briefExtractedRequirementSchema).max(20).default([]),
  contradictions: z.array(briefContradictionSchema).max(20).default([]),
  history: z.array(briefHistoryEntrySchema).max(60).default([]),
  consultantState: briefConsultantStateSchema.optional()
});

export type LiveBusinessBrief = z.infer<typeof liveBusinessBriefSchema>;

export type BriefSectionKey =
  | 'overview'
  | 'productOrService'
  | 'budgetAndResources'
  | 'executionRequirements'
  | 'timeline'
  | 'additionalInfo';

export type BriefFieldRef = {
  section: BriefSectionKey;
  field: string;
  label: string;
  mandatory: boolean;
};

export const BRIEF_FIELD_CATALOG: readonly BriefFieldRef[] = [
  { section: 'overview', field: 'objective', label: 'Business objective', mandatory: true },
  { section: 'overview', field: 'businessType', label: 'Business type', mandatory: false },
  { section: 'overview', field: 'industry', label: 'Industry', mandatory: false },
  { section: 'overview', field: 'targetMarket', label: 'Target market', mandatory: false },
  { section: 'overview', field: 'location', label: 'Business location', mandatory: true },

  { section: 'productOrService', field: 'description', label: 'Product or service description', mandatory: true },
  { section: 'productOrService', field: 'categories', label: 'Categories', mandatory: false },
  { section: 'productOrService', field: 'technicalSpecs', label: 'Technical specifications', mandatory: false },
  { section: 'productOrService', field: 'qualityExpectations', label: 'Quality expectations', mandatory: false },
  { section: 'productOrService', field: 'customization', label: 'Customization requirements', mandatory: false },

  { section: 'budgetAndResources', field: 'estimatedBudget', label: 'Estimated project budget', mandatory: true },
  { section: 'budgetAndResources', field: 'availableResources', label: 'Available resources', mandatory: false },
  { section: 'budgetAndResources', field: 'budgetAllocation', label: 'Budget allocation', mandatory: false },
  { section: 'budgetAndResources', field: 'financialConstraints', label: 'Financial constraints', mandatory: false },

  { section: 'executionRequirements', field: 'requiredServices', label: 'Required services', mandatory: true },
  { section: 'executionRequirements', field: 'requiredSuppliers', label: 'Required suppliers or manufacturers', mandatory: false },
  { section: 'executionRequirements', field: 'productionRequirements', label: 'Production requirements', mandatory: false },
  { section: 'executionRequirements', field: 'operationalRequirements', label: 'Operational requirements', mandatory: false },
  { section: 'executionRequirements', field: 'dependencies', label: 'Dependencies', mandatory: false },

  { section: 'timeline', field: 'expectedLaunchDate', label: 'Expected launch date', mandatory: false },
  { section: 'timeline', field: 'deliveryDates', label: 'Required delivery dates', mandatory: false },
  { section: 'timeline', field: 'milestones', label: 'Important milestones', mandatory: false },

  { section: 'additionalInfo', field: 'preferences', label: 'Preferences', mandatory: false },
  { section: 'additionalInfo', field: 'constraints', label: 'Constraints', mandatory: false },
  { section: 'additionalInfo', field: 'risks', label: 'Risks', mandatory: false },
  { section: 'additionalInfo', field: 'unresolvedDecisions', label: 'Unresolved decisions', mandatory: false }
] as const;

export type DiscoveryReadinessStatus = 'not_ready' | 'needs_confirmation' | 'ready_for_review';

export type RequirementReadinessItem = {
  id: string;
  title: string;
  status: 'ready' | 'needs_confirmation' | 'incomplete';
  score: number;
  priority: BriefExtractedRequirement['priority'];
  requiredness: BriefExtractedRequirement['requiredness'];
  executionMode: BriefExtractedRequirement['executionMode'];
  providerFulfillment: BriefExtractedRequirement['providerFulfillment'];
  dependsOn: string[];
  missingInformation: string;
};

export type DocumentationReadiness = {
  uploadedCount: number;
  hasSpecsOrBrief: boolean;
  status: 'none' | 'partial' | 'ready';
};

export type StageReadinessLevel =
  | 'stage_a_initial'
  | 'stage_b_structuring'
  | 'stage_c_ops_ready'
  | 'stage_d_provider_ready';

export type StageReadinessSummary = {
  coveragePercent: number;
  confirmationPercent: number;
  currentStage: StageReadinessLevel;
  criticalDynamicMissing: string[];
  blockingReasons: string[];
};

export type DiscoveryProgressMetrics = {
  /** Measures overall information coverage across mandatory, optional & industry fields (0–100). */
  informationCompleteness: number;
  /** Separate readiness evaluation: whether mandatory info is confirmed & conflict-free. */
  projectReadiness: {
    status: DiscoveryReadinessStatus;
    score: number;
    readyToProceed: boolean;
    completedSections: BriefSectionKey[];
    mandatoryMissing: BriefFieldRef[];
    optionalMissing: BriefFieldRef[];
    needsConfirmation: BriefFieldRef[];
    unresolvedContradictions: BriefContradiction[];
  };
  /** Progressive stage-aware readiness separating coverage, confirmation, and blockers. */
  stageReadiness: StageReadinessSummary;
  /** Multi-level readiness: per-requirement, critical requirements, and documentation. */
  requirementReadiness: RequirementReadinessItem[];
  criticalRequirementsReady: boolean;
  documentationReadiness: DocumentationReadiness;
  stage: DiscoveryStage;
};

export type BriefPatchItem = {
  section: BriefSectionKey;
  field: string;
  value: string;
  status: BriefFieldStatus;
  provenance: BriefFieldProvenance;
  confidence?: number | null;
  /** When true on a customer_confirmed update, treats change as explicit direction update instead of conflict. */
  intentionalCorrection?: boolean;
};

export type DynamicCriterionInput = {
  key: string;
  label: string;
  labelAr?: string;
  description?: string;
  value?: string;
  status?: BriefFieldStatus;
  provenance?: BriefFieldProvenance;
  importance?: 'critical' | 'high' | 'medium' | 'low';
  mandatory?: boolean;
  notApplicable?: boolean;
  confidence?: number | null;
  dependencies?: string[];
};

function emptyField(optional: boolean, nowIso: string): BriefField {
  return {
    value: '',
    status: optional ? 'optional' : 'missing',
    provenance: 'unknown',
    confidence: null,
    sourceMessageId: null,
    sourceAttachmentId: null,
    updatedAt: nowIso,
    previousValue: null
  };
}

export function createEmptyLiveBusinessBrief(title = ''): LiveBusinessBrief {
  const now = new Date().toISOString();
  return {
    title: title.trim().slice(0, 160),
    industryProfile: 'general',
    overview: {
      objective: emptyField(false, now),
      businessType: emptyField(true, now),
      industry: emptyField(true, now),
      targetMarket: emptyField(true, now),
      location: emptyField(false, now)
    },
    productOrService: {
      description: emptyField(false, now),
      categories: emptyField(true, now),
      technicalSpecs: emptyField(true, now),
      qualityExpectations: emptyField(true, now),
      customization: emptyField(true, now)
    },
    budgetAndResources: {
      estimatedBudget: emptyField(false, now),
      availableResources: emptyField(true, now),
      budgetAllocation: emptyField(true, now),
      financialConstraints: emptyField(true, now)
    },
    executionRequirements: {
      requiredServices: emptyField(false, now),
      requiredSuppliers: emptyField(true, now),
      productionRequirements: emptyField(true, now),
      operationalRequirements: emptyField(true, now),
      dependencies: emptyField(true, now)
    },
    timeline: {
      expectedLaunchDate: emptyField(true, now),
      deliveryDates: emptyField(true, now),
      milestones: emptyField(true, now)
    },
    additionalInfo: {
      preferences: emptyField(true, now),
      constraints: emptyField(true, now),
      risks: emptyField(true, now),
      unresolvedDecisions: emptyField(true, now)
    },
    dynamicAttributes: [],
    requirements: [],
    contradictions: [],
    history: []
  };
}

export function detectIndustryProfile(brief: LiveBusinessBrief): IndustryProfile {
  const blob = [
    brief.overview.industry.value,
    brief.overview.objective.value,
    brief.productOrService.description.value,
    brief.productOrService.categories.value,
    brief.executionRequirements.requiredServices.value,
    brief.executionRequirements.productionRequirements.value
  ].join(' ').toLowerCase();

  if (/\b(software|saas|app|mobile app|web app|platform|website|api|dashboard|erp|crm|ai)\b|(برمجة|تطبيق|موقع|منصة|سوفتوير|نظام)/i.test(blob)) {
    return 'software';
  }
  if (/\b(food|beverage|restaurant|cafe|coffee|bakery|kitchen|catering|snack|halal|haccp)\b|(مطعم|كافيه|أغذية|مأكولات|مخبز|عصائر|أكل)/i.test(blob)) {
    return 'food';
  }
  if (/\b(construction|building|renovation|fit-?out|contractor|civil|architecture|interior|MEP|warehouse build)\b|(مقاولات|بناء|تشطيب|إنشاءات|ديكور|معماري)/i.test(blob)) {
    return 'construction';
  }
  if (/\b(manufactur|factory|apparel|clothing|hoodie|t-?shirt|garment|textile|fabric|gsm|moq|cosmetics|packaging|furniture|plastic|metal|cnc)\b|(تصنيع|مصنع|ملابس|هودي|تيشيرت|قماش|تغليف|أثاث|إنتاج)/i.test(blob)) {
    return 'manufacturing';
  }
  if (/\b(retail|store|e-?commerce|shop|wholesale|distribution|import|export)\b|(متجر|تجزئة|جملة|توزيع|استيراد|تصدير)/i.test(blob)) {
    return 'retail';
  }
  if (/\b(consulting|agency|marketing|clinic|logistics|training|academy|service)\b|(استشارات|تسويق|شحن|عيادة|تدريب|خدمات)/i.test(blob)) {
    return 'services';
  }
  return 'general';
}

const INDUSTRY_ATTRIBUTE_TEMPLATES: Record<
  Exclude<IndustryProfile, 'general'>,
  Array<{ key: string; label: string; labelAr: string; mandatory: boolean }>
> = {
  manufacturing: [
    { key: 'materials_specs', label: 'Materials & fabric specs', labelAr: 'خامات ومواصفات المواد', mandatory: false },
    { key: 'production_moq', label: 'Production quantity / MOQ', labelAr: 'كمية الإنتاج / أقل كمية طلب', mandatory: false },
    { key: 'sampling_plan', label: 'Sampling & prototype stage', labelAr: 'مرحلة العينات والـ Prototype', mandatory: false },
    { key: 'quality_standard', label: 'Quality inspection standards', labelAr: 'معايير فحص الجودة', mandatory: false },
    { key: 'packaging_specs', label: 'Packaging & labeling specs', labelAr: 'مواصفات التغليف والطباعة', mandatory: false }
  ],
  software: [
    { key: 'target_platforms', label: 'Target platforms (Web / iOS / Android)', labelAr: 'المنصات المستهدفة (ويب / موبايل)', mandatory: false },
    { key: 'user_roles', label: 'Core user roles & permissions', labelAr: 'أدوار المستخدمين والصلاحيات', mandatory: false },
    { key: 'key_integrations', label: 'Third-party integrations', labelAr: 'التكاملات الخارجية (دفع / شحن / APIs)', mandatory: false },
    { key: 'security_hosting', label: 'Security, compliance & hosting', labelAr: 'الأمان والاستضافة والامتثال', mandatory: false }
  ],
  construction: [
    { key: 'site_measurements', label: 'Site location & area measurements', labelAr: 'الموقع والمساحات والقياسات', mandatory: false },
    { key: 'drawings_boq', label: 'Drawings & Bill of Quantities (BOQ)', labelAr: 'الرسومات الهندسية وحصر الكميات', mandatory: false },
    { key: 'materials_grade', label: 'Construction & finishing materials', labelAr: 'خامات البناء والتشطيب', mandatory: false },
    { key: 'permits_phases', label: 'Permits & execution stages', labelAr: 'التراخيص ومراحل التنفيذ', mandatory: false }
  ],
  food: [
    { key: 'formulation_ingredients', label: 'Product formulation & ingredients', labelAr: 'تركيبة المنتج والمكونات', mandatory: false },
    { key: 'production_capacity', label: 'Production capacity & batch size', labelAr: 'الطاقة الإنتاجية وحجم التشغيلة', mandatory: false },
    { key: 'food_safety_compliance', label: 'Food safety & regulatory permits', labelAr: 'سلامة الغذاء والتراخيص الصحية', mandatory: false },
    { key: 'storage_cold_chain', label: 'Packaging, shelf-life & storage', labelAr: 'التغليف وصلاحية التخزين والتبريد', mandatory: false }
  ],
  retail: [
    { key: 'sku_assortment', label: 'SKU count & product mix', labelAr: 'عدد المنتجات وتشكيلة الـ SKUs', mandatory: false },
    { key: 'sales_channels', label: 'Sales channels (online / retail)', labelAr: 'قنوات البيع (أونلاين / فروع)', mandatory: false },
    { key: 'fulfillment_logistics', label: 'Inventory & fulfillment model', labelAr: 'التخزين والشحن والتوصيل', mandatory: false }
  ],
  services: [
    { key: 'service_deliverables', label: 'Core deliverables & SLA', labelAr: 'المخرجات المطلوبة ومستوى الخدمة', mandatory: false },
    { key: 'target_segment', label: 'Target client segment', labelAr: 'الشريحة المستهدفة من العملاء', mandatory: false },
    { key: 'engagement_model', label: 'Engagement model (retainer / project)', labelAr: 'نظام التعاقد (مشروع / شهري)', mandatory: false }
  ]
};

/**
 * Keeps industryProfile and dynamicAttributes synchronized with brief content
 * without ever overwriting customer-confirmed dynamic attributes.
 */
export function syncDynamicIndustryAttributes(brief: LiveBusinessBrief): LiveBusinessBrief {
  const profile = detectIndustryProfile(brief);
  const now = new Date().toISOString();
  const existingByKey = new Map((brief.dynamicAttributes ?? []).map((attr) => [attr.key, attr]));

  if (profile === 'general') {
    return { ...brief, industryProfile: profile, dynamicAttributes: brief.dynamicAttributes ?? [] };
  }

  const templates = INDUSTRY_ATTRIBUTE_TEMPLATES[profile];
  const nextAttrs: BriefDynamicAttribute[] = [];

  for (const tpl of templates) {
    const existing = existingByKey.get(tpl.key);
    if (existing) {
      nextAttrs.push(existing);
      continue;
    }

    // Seed non-confirmed value from existing brief fields when clearly present.
    let seededValue = '';
    if (profile === 'manufacturing') {
      if (tpl.key === 'materials_specs' && /gsm|cotton|fabric|قطن|قماش|خامة/i.test(brief.productOrService.technicalSpecs.value)) {
        seededValue = brief.productOrService.technicalSpecs.value;
      } else if (tpl.key === 'production_moq' && /\d+\s*(units?|pcs?|pieces?|قطعة|وحدة)|moq/i.test(`${brief.productOrService.technicalSpecs.value} ${brief.executionRequirements.productionRequirements.value}`)) {
        seededValue = brief.executionRequirements.productionRequirements.value || brief.productOrService.technicalSpecs.value;
      } else if (tpl.key === 'packaging_specs' && /packag|print|label|تغليف|طباعة/i.test(brief.executionRequirements.requiredServices.value)) {
        seededValue = 'Packaging & labeling requested — confirm box/bag specs and quantities';
      }
    } else if (profile === 'software') {
      if (tpl.key === 'target_platforms' && /web|ios|android|mobile|ويب|موبايل|تطبيق/i.test(brief.productOrService.description.value)) {
        seededValue = brief.productOrService.description.value.slice(0, 240);
      }
    }

    nextAttrs.push({
      key: tpl.key,
      label: tpl.label,
      labelAr: tpl.labelAr,
      description: '',
      industry: profile,
      value: seededValue,
      status: seededValue ? 'inferred' : 'optional',
      provenance: seededValue ? 'inferred' : 'unknown',
      importance: tpl.mandatory ? 'critical' : 'medium',
      mandatory: tpl.mandatory,
      notApplicable: false,
      confidence: null,
      sourceMessageId: null,
      dependencies: [],
      updatedAt: now,
      previousValue: null,
      sourceAttachmentId: null
    });
  }

  // Keep any custom user-entered or consultant-discovered dynamic criteria from any industry.
  for (const attr of brief.dynamicAttributes ?? []) {
    if (
      !nextAttrs.some((a) => a.key === attr.key)
      && (attr.value.trim().length > 0 || attr.mandatory || attr.importance === 'critical' || Boolean(attr.description))
    ) {
      nextAttrs.push(attr);
    }
  }

  return {
    ...brief,
    industryProfile: profile,
    dynamicAttributes: nextAttrs.slice(0, 24)
  };
}

export function appendBriefHistory(
  brief: LiveBusinessBrief,
  entry: Omit<BriefHistoryEntry, 'id' | 'timestamp'> & { timestamp?: string }
): LiveBusinessBrief {
  const timestamp = entry.timestamp ?? new Date().toISOString();
  const item: BriefHistoryEntry = {
    id: `hist_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp,
    actor: entry.actor,
    kind: entry.kind,
    target: entry.target.slice(0, 120),
    previousValue: entry.previousValue.slice(0, 500),
    newValue: entry.newValue.slice(0, 500),
    source: entry.source.slice(0, 120),
    reason: entry.reason.slice(0, 400)
  };
  return {
    ...brief,
    history: [item, ...(brief.history ?? [])].slice(0, 60)
  };
}

export function readBriefField(brief: LiveBusinessBrief, section: BriefSectionKey, field: string): BriefField | null {
  const group = brief[section] as Record<string, BriefField>;
  return group && field in group ? group[field] : null;
}

export function isValidBriefFieldPath(section: string, field: string): section is BriefSectionKey {
  return BRIEF_FIELD_CATALOG.some((entry) => entry.section === section && entry.field === field);
}

function fieldHasValue(field: BriefField): boolean {
  return field.value.trim().length > 0 && field.status !== 'missing';
}

/**
 * Calculates Information Completeness and Multi-Level Project Readiness as distinct,
 * deterministic, transparent metrics directly from structured brief state.
 */
export function calculateDiscoveryMetrics(
  brief: LiveBusinessBrief,
  options: { documentCount?: number } = {}
): DiscoveryProgressMetrics {
  const mandatoryEntries = BRIEF_FIELD_CATALOG.filter((e) => e.mandatory);
  const optionalEntries = BRIEF_FIELD_CATALOG.filter((e) => !e.mandatory);

  const mandatoryMissing: BriefFieldRef[] = [];
  const optionalMissing: BriefFieldRef[] = [];
  const needsConfirmation: BriefFieldRef[] = [];

  let mandatoryCaptured = 0;
  let mandatoryConfirmed = 0;
  let optionalCaptured = 0;

  for (const entry of mandatoryEntries) {
    const f = readBriefField(brief, entry.section, entry.field);
    if (!f || !fieldHasValue(f)) {
      mandatoryMissing.push(entry);
    } else {
      mandatoryCaptured += 1;
      if (f.status === 'confirmed') {
        mandatoryConfirmed += 1;
      } else {
        needsConfirmation.push(entry);
      }
    }
  }

  for (const entry of optionalEntries) {
    const f = readBriefField(brief, entry.section, entry.field);
    if (!f || !fieldHasValue(f)) {
      optionalMissing.push(entry);
    } else {
      optionalCaptured += 1;
      if (f.status === 'suggested' || f.status === 'inferred' || f.status === 'needs_clarification') {
        needsConfirmation.push(entry);
      }
    }
  }

  // Factor dynamic industry attributes into completeness when present (up to 10% depth bonus inside optional weight).
  const dynamicAttrs = brief.dynamicAttributes ?? [];
  const dynamicCaptured = dynamicAttrs.filter((a) => a.value.trim().length > 0 && a.status !== 'missing').length;
  const dynamicCoverage = dynamicAttrs.length > 0 ? dynamicCaptured / dynamicAttrs.length : 0;

  // Information Completeness: 60% weight on mandatory fields, 32% on core optional depth, 8% on industry-specific depth (or 40% core optional if general).
  const mandatoryCoverage = mandatoryEntries.length > 0 ? mandatoryCaptured / mandatoryEntries.length : 1;
  const optionalCoverage = optionalEntries.length > 0 ? optionalCaptured / optionalEntries.length : 1;
  const informationCompleteness = dynamicAttrs.length > 0
    ? Math.round(mandatoryCoverage * 60 + optionalCoverage * 32 + dynamicCoverage * 8)
    : Math.round(mandatoryCoverage * 60 + optionalCoverage * 40);

  const unresolvedContradictions = brief.contradictions.filter((c) => !c.resolved);

  const sectionKeys: BriefSectionKey[] = [
    'overview',
    'productOrService',
    'budgetAndResources',
    'executionRequirements',
    'timeline',
    'additionalInfo'
  ];
  const completedSections = sectionKeys.filter((sectionKey) => {
    const fieldsInSection = BRIEF_FIELD_CATALOG.filter((e) => e.section === sectionKey);
    const mandatoryInSection = fieldsInSection.filter((e) => e.mandatory);
    if (mandatoryInSection.length > 0) {
      return mandatoryInSection.every((e) => {
        const f = readBriefField(brief, e.section, e.field);
        return Boolean(f && fieldHasValue(f));
      });
    }
    return fieldsInSection.some((e) => {
      const f = readBriefField(brief, e.section, e.field);
      return Boolean(f && fieldHasValue(f));
    });
  });

  // Requirement-level readiness (Multi-level Readiness 2.0)
  const requirementReadiness: RequirementReadinessItem[] = (brief.requirements ?? []).map((req) => {
    const hasDesc = req.description.trim().length >= 8;
    const hasSpecsOrScope = (req.specifications?.trim().length ?? 0) > 0 || (req.scope?.trim().length ?? 0) > 0;
    const hasMissing = req.missingInformation.trim().length > 0;
    const isConfirmed = req.status === 'confirmed';
    let score = 30;
    if (hasDesc) score += 25;
    if (hasSpecsOrScope) score += 20;
    if (!hasMissing) score += 10;
    if (isConfirmed) score += 15;
    score = Math.min(100, score);

    let status: RequirementReadinessItem['status'] = 'incomplete';
    if (isConfirmed && !hasMissing) {
      status = 'ready';
    } else if (hasDesc && req.status !== 'needs_clarification') {
      status = isConfirmed ? 'ready' : 'needs_confirmation';
    }

    return {
      id: req.id,
      title: req.title,
      status,
      score,
      priority: req.priority,
      requiredness: req.requiredness,
      executionMode: req.executionMode ?? 'sequential',
      providerFulfillment: req.providerFulfillment ?? 'single_or_multiple',
      dependsOn: req.dependsOn ?? [],
      missingInformation: req.missingInformation
    };
  });

  const criticalReqs = requirementReadiness.filter((r) => r.priority === 'critical' || r.requiredness === 'required');
  const criticalRequirementsReady = criticalReqs.length === 0
    ? mandatoryMissing.length === 0
    : criticalReqs.every((r) => r.status !== 'incomplete');

  const uploadedCount = options.documentCount ?? 0;
  const hasSpecsOrBrief =
    brief.productOrService.technicalSpecs.value.trim().length > 0
    || brief.productOrService.description.value.trim().length >= 25;
  const documentationReadiness: DocumentationReadiness = {
    uploadedCount,
    hasSpecsOrBrief,
    status: uploadedCount > 0 && hasSpecsOrBrief ? 'ready' : (uploadedCount > 0 || hasSpecsOrBrief ? 'partial' : 'none')
  };

  // Project Readiness: strictly based on mandatory fields + confirmation + zero unresolved contradictions
  // + critical project-specific dynamic criteria + explainable consultant blockers.
  const mandatoryNeedsConfirmation = needsConfirmation.filter((e) => e.mandatory);
  const criticalDynamicMissing = dynamicAttrs
    .filter(
      (a) =>
        (a.mandatory || a.importance === 'critical')
        && !a.notApplicable
        && (a.value.trim().length === 0 || a.status === 'missing' || a.status === 'needs_clarification')
    )
    .map((a) => a.label);

  const consultantMissingReason =
    brief.consultantState && !brief.consultantState.aiReadyToFinalize && brief.consultantState.aiMissingReason?.trim()
      ? brief.consultantState.aiMissingReason.trim()
      : null;

  const totalCapturedCount = mandatoryCaptured + optionalCaptured + dynamicCaptured;
  const optionalConfirmed = optionalEntries.filter((e) => {
    const f = readBriefField(brief, e.section, e.field);
    return Boolean(f && fieldHasValue(f) && f.status === 'confirmed');
  }).length;
  const dynamicConfirmed = dynamicAttrs.filter(
    (a) => (a.value.trim().length > 0 && a.status === 'confirmed') || a.notApplicable
  ).length;
  const confirmationPercent =
    totalCapturedCount > 0
      ? Math.round(((mandatoryConfirmed + optionalConfirmed + dynamicConfirmed) / totalCapturedCount) * 100)
      : 0;

  const readinessBase = mandatoryEntries.length > 0
    ? ((mandatoryConfirmed + (mandatoryCaptured - mandatoryConfirmed) * 0.5) / mandatoryEntries.length) * 100
    : 100;
  const contradictionPenalty = Math.min(unresolvedContradictions.length * 15, 45);
  const dynamicGapPenalty = Math.min(criticalDynamicMissing.length * 10, 30);
  const readinessScore = Math.max(0, Math.min(100, Math.round(readinessBase - contradictionPenalty - dynamicGapPenalty)));

  let readinessStatus: DiscoveryReadinessStatus = 'not_ready';
  if (
    mandatoryMissing.length === 0
    && unresolvedContradictions.length === 0
    && criticalDynamicMissing.length === 0
    && !consultantMissingReason
  ) {
    readinessStatus = mandatoryNeedsConfirmation.length === 0 ? 'ready_for_review' : 'needs_confirmation';
  } else if (mandatoryMissing.length === 0 && unresolvedContradictions.length > 0) {
    readinessStatus = 'needs_confirmation';
  }

  const readyToProceed = readinessStatus === 'ready_for_review';

  const blockingReasons: string[] = [];
  for (const m of mandatoryMissing) {
    blockingReasons.push(`Missing mandatory field: ${m.section}.${m.field}`);
  }
  for (const label of criticalDynamicMissing) {
    blockingReasons.push(`Missing critical project criterion: ${label}`);
  }
  for (const c of unresolvedContradictions) {
    blockingReasons.push(`Unresolved contradiction on ${c.section}.${c.field}`);
  }
  if (mandatoryNeedsConfirmation.length > 0) {
    blockingReasons.push(`${mandatoryNeedsConfirmation.length} mandatory field(s) need customer confirmation`);
  }
  if (consultantMissingReason) {
    blockingReasons.push(consultantMissingReason);
  }

  const currentStage: StageReadinessLevel = readyToProceed
    ? (confirmationPercent >= 75 && criticalRequirementsReady ? 'stage_d_provider_ready' : 'stage_c_ops_ready')
    : (mandatoryCaptured >= 2 || informationCompleteness >= 35 ? 'stage_b_structuring' : 'stage_a_initial');

  let stage: DiscoveryStage = 'EARLY_IDEA';
  if (mandatoryCaptured === 0 && optionalCaptured === 0) {
    stage = 'EARLY_IDEA';
  } else if (readyToProceed) {
    stage = 'BLUEPRINT_READY_FOR_REVIEW';
  } else if (unresolvedContradictions.length > 0 || mandatoryNeedsConfirmation.length > 0) {
    stage = 'NEEDS_CLARIFICATION';
  } else {
    stage = 'DISCOVERY_IN_PROGRESS';
  }

  return {
    informationCompleteness,
    projectReadiness: {
      status: readinessStatus,
      score: readinessScore,
      readyToProceed,
      completedSections,
      mandatoryMissing,
      optionalMissing,
      needsConfirmation,
      unresolvedContradictions
    },
    stageReadiness: {
      coveragePercent: informationCompleteness,
      confirmationPercent,
      currentStage,
      criticalDynamicMissing,
      blockingReasons
    },
    requirementReadiness,
    criticalRequirementsReady,
    documentationReadiness,
    stage
  };
}

function normalizeForComparison(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, ' ');
}

function looksLikeBudgetChange(prev: string, next: string): boolean {
  const prevNums = prev.replace(/,/g, '').match(/\d+(?:\.\d+)?/g) ?? [];
  const nextNums = next.replace(/,/g, '').match(/\d+(?:\.\d+)?/g) ?? [];
  if (prevNums.length === 0 || nextNums.length === 0) {
    return normalizeForComparison(prev) !== normalizeForComparison(next);
  }
  return prevNums[0] !== nextNums[0];
}

/**
 * Applies structured patches onto a LiveBusinessBrief while preserving provenance,
 * tracking previousValue, and surfacing contradictions when confirmed facts change.
 */
export function applyBriefPatches(
  brief: LiveBusinessBrief,
  patches: BriefPatchItem[],
  meta: {
    sourceMessageId?: string | null;
    sourceAttachmentId?: string | null;
    explicitUserEdit?: boolean;
  } = {}
): { brief: LiveBusinessBrief; changedFields: string[]; newContradictions: BriefContradiction[] } {
  const now = new Date().toISOString();
  const next: LiveBusinessBrief = structuredClone(brief);
  const changedFields: string[] = [];
  const newContradictions: BriefContradiction[] = [];

  for (const patch of patches) {
    if (!isValidBriefFieldPath(patch.section, patch.field)) {
      continue;
    }
    const cleanValue = patch.value.trim().slice(0, 20_000);
    if (!cleanValue) {
      continue;
    }

    const sectionObj = next[patch.section] as Record<string, BriefField>;
    const existing = sectionObj[patch.field];
    const existingVal = existing?.value.trim() ?? '';

    // Never allow an AI suggestion/inference to overwrite an already customer-confirmed field silently.
    const isAiSoftPatch =
      !meta.explicitUserEdit
      && (patch.provenance === 'ai_suggested' || patch.provenance === 'inferred');
    if (existing?.status === 'confirmed' && isAiSoftPatch) {
      continue;
    }

    const isSame = normalizeForComparison(existingVal) === normalizeForComparison(cleanValue);
    if (isSame && existing?.status === patch.status) {
      continue;
    }

    // Detect contradiction when a previously confirmed field receives a materially different value in chat.
    const isContradictoryField =
      patch.field === 'estimatedBudget'
      || patch.field === 'location'
      || patch.field === 'businessType'
      || patch.field === 'expectedLaunchDate'
      || patch.field === 'productionRequirements';

    const isExplicitIntentionalCorrection =
      Boolean(patch.intentionalCorrection)
      && patch.provenance === 'customer_confirmed'
      && patch.status === 'confirmed';

    const materialConflict =
      !meta.explicitUserEdit
      && !isExplicitIntentionalCorrection
      && existing?.status === 'confirmed'
      && existingVal.length > 0
      && !isSame
      && isContradictoryField
      && (patch.field === 'estimatedBudget' ? looksLikeBudgetChange(existingVal, cleanValue) : true);

    if (materialConflict) {
      const contradiction: BriefContradiction = {
        id: `conflict_${patch.section}_${patch.field}_${Date.now().toString(36)}`,
        section: patch.section,
        field: patch.field,
        previousValue: existingVal.slice(0, 500),
        incomingValue: cleanValue.slice(0, 500),
        summary: `Changed ${patch.field} from "${existingVal.slice(0, 120)}" to "${cleanValue.slice(0, 120)}". Please confirm which value should be used.`,
        resolved: false
      };
      next.contradictions = [
        ...next.contradictions.filter((c) => !(c.section === patch.section && c.field === patch.field && !c.resolved)),
        contradiction
      ];
      newContradictions.push(contradiction);

      sectionObj[patch.field] = {
        value: cleanValue,
        status: 'needs_clarification',
        provenance: 'requires_confirmation',
        confidence: patch.confidence ?? 75,
        sourceMessageId: meta.sourceMessageId ?? existing.sourceMessageId ?? null,
        sourceAttachmentId: meta.sourceAttachmentId ?? existing.sourceAttachmentId ?? null,
        updatedAt: now,
        previousValue: existingVal
      };
      next.history = appendBriefHistory(next, {
        timestamp: now,
        actor: 'system',
        kind: 'contradiction_detected',
        target: `${patch.section}.${patch.field}`,
        previousValue: existingVal,
        newValue: cleanValue,
        source: meta.sourceMessageId ?? 'chat',
        reason: contradiction.summary
      }).history;
      changedFields.push(`${patch.section}.${patch.field}`);
      continue;
    }

    // If user explicitly edits or confirms a field, mark any open contradiction on that field as resolved.
    if (meta.explicitUserEdit || patch.status === 'confirmed') {
      next.contradictions = next.contradictions.map((c) =>
        c.section === patch.section && c.field === patch.field ? { ...c, resolved: true } : c
      );
    }

    sectionObj[patch.field] = {
      value: cleanValue,
      status: patch.status,
      provenance: patch.provenance,
      confidence: patch.confidence ?? (patch.status === 'confirmed' ? 95 : 65),
      sourceMessageId: meta.sourceMessageId ?? existing?.sourceMessageId ?? null,
      sourceAttachmentId: meta.sourceAttachmentId ?? existing?.sourceAttachmentId ?? null,
      updatedAt: now,
      previousValue: existingVal && !isSame ? existingVal : (existing?.previousValue ?? null)
    };

    if (meta.explicitUserEdit) {
      next.history = appendBriefHistory(next, {
        timestamp: now,
        actor: 'buyer',
        kind: existingVal && !isSame ? 'field_edited' : 'field_confirmed',
        target: `${patch.section}.${patch.field}`,
        previousValue: existingVal,
        newValue: cleanValue,
        source: meta.sourceMessageId ?? 'inline_edit',
        reason: existingVal && !isSame ? 'Buyer edited field directly.' : 'Buyer confirmed field value.'
      }).history;
    } else if (isExplicitIntentionalCorrection && existingVal && !isSame) {
      next.history = appendBriefHistory(next, {
        timestamp: now,
        actor: 'buyer',
        kind: 'direction_changed',
        target: `${patch.section}.${patch.field}`,
        previousValue: existingVal,
        newValue: cleanValue,
        source: meta.sourceMessageId ?? 'chat',
        reason: 'Buyer explicitly updated a previous decision in conversation.'
      }).history;
    } else if (patch.provenance === 'document_derived' && meta.sourceAttachmentId) {
      next.history = appendBriefHistory(next, {
        timestamp: now,
        actor: 'system',
        kind: 'document_extracted',
        target: `${patch.section}.${patch.field}`,
        previousValue: existingVal,
        newValue: cleanValue,
        source: meta.sourceAttachmentId,
        reason: 'Extracted from uploaded document (awaiting buyer confirmation).'
      }).history;
    }
    changedFields.push(`${patch.section}.${patch.field}`);
  }

  // Keep brief title synced with objective/description if still empty.
  if (!next.title) {
    const candidate = next.overview.objective.value || next.productOrService.description.value;
    if (candidate) {
      next.title = candidate.slice(0, 120);
    }
  }

  const synced = syncDynamicIndustryAttributes(next);
  return { brief: synced, changedFields, newContradictions };
}

function normalizeCriterionKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
}

/**
 * Merges project-specific dynamic criteria discovered by the AI consultant into
 * brief.dynamicAttributes without restricting the project to predefined industries.
 * Preserves customer-confirmed criteria and records audit history.
 */
export function upsertDynamicCriteria(
  brief: LiveBusinessBrief,
  incoming: DynamicCriterionInput[],
  meta: { sourceMessageId?: string | null; sourceAttachmentId?: string | null } = {}
): { brief: LiveBusinessBrief; changedCriteria: string[] } {
  if (!incoming.length) {
    return { brief, changedCriteria: [] };
  }
  const now = new Date().toISOString();
  const next: LiveBusinessBrief = structuredClone(brief);
  const existing = [...(next.dynamicAttributes ?? [])];
  const changedCriteria: string[] = [];

  for (const item of incoming.slice(0, 12)) {
    const key = normalizeCriterionKey(item.key || item.label);
    const label = item.label.trim().slice(0, 120);
    if (key.length < 2 || label.length < 2) continue;

    const cleanValue = (item.value ?? '').trim().slice(0, 4000);
    const notApplicable = Boolean(item.notApplicable);
    const provenance: BriefFieldProvenance = item.provenance ?? (cleanValue ? 'inferred' : 'unknown');

    // Hard safety invariant: AI suggestions / inferences / document extractions never self-confirm.
    let status: BriefFieldStatus = item.status ?? (cleanValue ? 'inferred' : 'missing');
    if (provenance === 'ai_suggested') {
      status = 'suggested';
    } else if (provenance === 'inferred') {
      status = 'inferred';
    } else if (provenance === 'document_derived' || provenance === 'requires_confirmation') {
      status = 'needs_clarification';
    } else if (notApplicable && provenance === 'customer_confirmed') {
      status = 'optional';
    }

    const importance = item.importance ?? (item.mandatory ? 'critical' : 'medium');
    const mandatory = Boolean(item.mandatory || importance === 'critical');

    const idx = existing.findIndex(
      (a) => normalizeCriterionKey(a.key) === key || a.label.trim().toLowerCase() === label.toLowerCase()
    );

    if (idx >= 0) {
      const current = existing[idx]!;
      const isAiSoftUpdate = provenance === 'ai_suggested' || provenance === 'inferred' || provenance === 'unknown';
      if (current.status === 'confirmed' && isAiSoftUpdate && cleanValue !== current.value) {
        continue;
      }

      const valueChanged = cleanValue.length > 0 && normalizeForComparison(cleanValue) !== normalizeForComparison(current.value);
      const naChanged = notApplicable !== Boolean(current.notApplicable);
      if (!valueChanged && !naChanged && current.status === status) {
        continue;
      }

      existing[idx] = {
        ...current,
        label,
        labelAr: item.labelAr?.trim().slice(0, 120) || current.labelAr,
        description: item.description?.trim().slice(0, 400) || current.description || '',
        value: cleanValue || current.value,
        status: cleanValue || notApplicable ? status : current.status,
        provenance: cleanValue || notApplicable ? provenance : current.provenance,
        importance,
        mandatory,
        notApplicable,
        confidence: item.confidence ?? current.confidence ?? null,
        sourceMessageId: meta.sourceMessageId ?? current.sourceMessageId ?? null,
        sourceAttachmentId: meta.sourceAttachmentId ?? current.sourceAttachmentId ?? null,
        dependencies: item.dependencies?.slice(0, 6) ?? current.dependencies ?? [],
        previousValue: valueChanged && current.value ? current.value : (current.previousValue ?? null),
        updatedAt: now
      };
      changedCriteria.push(`dynamic.${key}`);
    } else if (existing.length < 24) {
      existing.push({
        key,
        label,
        labelAr: item.labelAr?.trim().slice(0, 120) || '',
        description: item.description?.trim().slice(0, 400) || '',
        industry: next.industryProfile ?? 'general',
        value: cleanValue,
        status: cleanValue || notApplicable ? status : (mandatory ? 'missing' : 'optional'),
        provenance,
        importance,
        mandatory,
        notApplicable,
        confidence: item.confidence ?? null,
        sourceMessageId: meta.sourceMessageId ?? null,
        sourceAttachmentId: meta.sourceAttachmentId ?? null,
        dependencies: item.dependencies?.slice(0, 6) ?? [],
        updatedAt: now,
        previousValue: null
      });
      changedCriteria.push(`dynamic.${key}`);
    }
  }

  next.dynamicAttributes = existing;
  return { brief: next, changedCriteria };
}

export type BriefMutationAction =
  | { action: 'edit'; section: BriefSectionKey; field: string; value: string }
  | { action: 'confirm'; section: BriefSectionKey; field: string }
  | { action: 'reject'; section: BriefSectionKey; field: string; reason?: string }
  | {
      action: 'resolve_contradiction';
      contradictionId: string;
      resolution: 'keep_previous' | 'accept_incoming' | 'custom';
      customValue?: string;
    }
  | {
      action: 'edit_dynamic' | 'confirm_dynamic' | 'reject_dynamic';
      attributeKey: string;
      value?: string;
    };

/**
 * Applies explicit buyer actions (edit, confirm, reject suggestion, resolve conflict,
 * or update dynamic industry attributes) with full history audit trail.
 */
export function applyBriefFieldAction(
  brief: LiveBusinessBrief,
  mutation: BriefMutationAction
): { status: 'ok'; brief: LiveBusinessBrief } | { status: 'invalid'; reason: string } {
  const now = new Date().toISOString();
  let next: LiveBusinessBrief = structuredClone(brief);

  if (mutation.action === 'edit') {
    if (!isValidBriefFieldPath(mutation.section, mutation.field)) {
      return { status: 'invalid', reason: 'Invalid brief field path.' };
    }
    const clean = mutation.value.trim();
    if (!clean) {
      return { status: 'invalid', reason: 'Value cannot be empty.' };
    }
    next = applyBriefPatches(
      next,
      [
        {
          section: mutation.section,
          field: mutation.field,
          value: clean,
          status: 'confirmed',
          provenance: 'customer_confirmed',
          confidence: 100
        }
      ],
      { explicitUserEdit: true }
    ).brief;
    next.requirements = deriveBriefRequirements(next);
    return { status: 'ok', brief: next };
  }

  if (mutation.action === 'confirm') {
    if (!isValidBriefFieldPath(mutation.section, mutation.field)) {
      return { status: 'invalid', reason: 'Invalid brief field path.' };
    }
    const existing = readBriefField(next, mutation.section, mutation.field);
    if (!existing || !existing.value.trim()) {
      return { status: 'invalid', reason: 'Nothing to confirm yet for this field.' };
    }
    next = applyBriefPatches(
      next,
      [
        {
          section: mutation.section,
          field: mutation.field,
          value: existing.value,
          status: 'confirmed',
          provenance: 'customer_confirmed',
          confidence: 100
        }
      ],
      { explicitUserEdit: true }
    ).brief;
    next.requirements = deriveBriefRequirements(next);
    return { status: 'ok', brief: next };
  }

  if (mutation.action === 'reject') {
    if (!isValidBriefFieldPath(mutation.section, mutation.field)) {
      return { status: 'invalid', reason: 'Invalid brief field path.' };
    }
    const ref = BRIEF_FIELD_CATALOG.find((e) => e.section === mutation.section && e.field === mutation.field);
    const sectionObj = next[mutation.section] as Record<string, BriefField>;
    const existing = sectionObj[mutation.field];
    const prevVal = existing?.value ?? '';
    sectionObj[mutation.field] = {
      value: '',
      status: ref?.mandatory ? 'missing' : 'optional',
      provenance: 'unknown',
      confidence: null,
      sourceMessageId: null,
      sourceAttachmentId: null,
      updatedAt: now,
      previousValue: prevVal || existing?.previousValue || null
    };
    next.contradictions = next.contradictions.map((c) =>
      c.section === mutation.section && c.field === mutation.field ? { ...c, resolved: true } : c
    );
    next = appendBriefHistory(next, {
      timestamp: now,
      actor: 'buyer',
      kind: 'suggestion_rejected',
      target: `${mutation.section}.${mutation.field}`,
      previousValue: prevVal,
      newValue: '',
      source: 'inline_reject',
      reason: mutation.reason?.trim() || 'Buyer rejected suggested or inferred value.'
    });
    next.requirements = deriveBriefRequirements(next);
    return { status: 'ok', brief: next };
  }

  if (mutation.action === 'resolve_contradiction') {
    const conflict = next.contradictions.find((c) => c.id === mutation.contradictionId);
    if (!conflict) {
      return { status: 'invalid', reason: 'Contradiction not found.' };
    }
    if (!isValidBriefFieldPath(conflict.section, conflict.field)) {
      return { status: 'invalid', reason: 'Invalid field referenced by contradiction.' };
    }
    const chosen = mutation.resolution === 'keep_previous'
      ? conflict.previousValue
      : mutation.resolution === 'custom'
        ? (mutation.customValue?.trim() ?? '')
        : conflict.incomingValue;
    if (!chosen) {
      return { status: 'invalid', reason: 'Chosen resolution value cannot be empty.' };
    }
    const sectionObj = next[conflict.section] as Record<string, BriefField>;
    sectionObj[conflict.field] = {
      ...(sectionObj[conflict.field] ?? emptyField(false, now)),
      value: chosen,
      status: 'confirmed',
      provenance: 'customer_confirmed',
      confidence: 100,
      updatedAt: now,
      previousValue: conflict.previousValue === chosen ? conflict.incomingValue : conflict.previousValue
    };
    next.contradictions = next.contradictions.map((c) =>
      c.id === conflict.id ? { ...c, resolved: true } : c
    );
    next = appendBriefHistory(next, {
      timestamp: now,
      actor: 'buyer',
      kind: 'contradiction_resolved',
      target: `${conflict.section}.${conflict.field}`,
      previousValue: conflict.previousValue,
      newValue: chosen,
      source: 'conflict_resolution',
      reason: `Resolved conflict (${mutation.resolution}).`
    });
    next.requirements = deriveBriefRequirements(next);
    return { status: 'ok', brief: next };
  }

  // Dynamic industry attributes actions
  const attrs = [...(next.dynamicAttributes ?? [])];
  const idx = attrs.findIndex((a) => a.key === mutation.attributeKey);
  if (idx < 0) {
    return { status: 'invalid', reason: 'Dynamic industry attribute not found.' };
  }
  const current = attrs[idx]!;
  if (mutation.action === 'edit_dynamic') {
    const clean = (mutation.value ?? '').trim();
    if (!clean) return { status: 'invalid', reason: 'Value cannot be empty.' };
    attrs[idx] = {
      ...current,
      value: clean.slice(0, 4000),
      status: 'confirmed',
      provenance: 'customer_confirmed',
      previousValue: current.value && current.value !== clean ? current.value : current.previousValue,
      updatedAt: now
    };
    next.dynamicAttributes = attrs;
    next = appendBriefHistory(next, {
      timestamp: now,
      actor: 'buyer',
      kind: 'dynamic_attribute_updated',
      target: `dynamic:${current.key}`,
      previousValue: current.value,
      newValue: clean,
      source: 'inline_edit',
      reason: `Updated ${current.label}.`
    });
    return { status: 'ok', brief: next };
  }

  if (mutation.action === 'confirm_dynamic') {
    if (!current.value.trim()) return { status: 'invalid', reason: 'Nothing to confirm for this attribute.' };
    attrs[idx] = {
      ...current,
      status: 'confirmed',
      provenance: 'customer_confirmed',
      updatedAt: now
    };
    next.dynamicAttributes = attrs;
    next = appendBriefHistory(next, {
      timestamp: now,
      actor: 'buyer',
      kind: 'field_confirmed',
      target: `dynamic:${current.key}`,
      previousValue: current.value,
      newValue: current.value,
      source: 'inline_confirm',
      reason: `Confirmed ${current.label}.`
    });
    return { status: 'ok', brief: next };
  }

  // reject_dynamic
  attrs[idx] = {
    ...current,
    value: '',
    status: current.mandatory ? 'missing' : 'optional',
    provenance: 'unknown',
    previousValue: current.value || current.previousValue,
    updatedAt: now
  };
  next.dynamicAttributes = attrs;
  next = appendBriefHistory(next, {
    timestamp: now,
    actor: 'buyer',
    kind: 'suggestion_rejected',
    target: `dynamic:${current.key}`,
    previousValue: current.value,
    newValue: '',
    source: 'inline_reject',
    reason: `Rejected suggested value for ${current.label}.`
  });
  return { status: 'ok', brief: next };
}

/**
 * Detects when a user asks for help, explanation, or says they don't know a technical term.
 */
export function detectUserHelpIntent(message: string): {
  needsHelp: boolean;
  topic: 'gsm' | 'moq' | 'budget' | 'manufacturing' | 'timeline' | 'general' | null;
} {
  const lower = message.trim().toLowerCase();
  const asksHelp =
    /\b(i don'?t know|idk|not sure|unsure|recommend|suggestion|can you explain|what is|what does|help me|no idea|where to start)\b/i.test(lower)
    || /(مش عارف|مش عارفة|مش متأكد|معرفش|يعني إيه|يعني ايه|اشرحلي|وضحلي|اقترح|ساعدني|محتاج مساعدة|ابدا منين|أبدأ منين)/i.test(lower);

  if (!asksHelp) {
    return { needsHelp: false, topic: null };
  }
  if (/\bgsm\b|وزن القماش|قماش|fabric weight/i.test(lower)) {
    return { needsHelp: true, topic: 'gsm' };
  }
  if (/\bmoq\b|minimum order|أقل كمية|اقل كمية|الحد الأدنى/i.test(lower)) {
    return { needsHelp: true, topic: 'moq' };
  }
  if (/budget|cost|price|ميزانية|تكلفة|فلوس|رأس مال/i.test(lower)) {
    return { needsHelp: true, topic: 'budget' };
  }
  if (/manufactur|factory|sample|tech pack|تصنيع|مصنع|عينات|باترون/i.test(lower)) {
    return { needsHelp: true, topic: 'manufacturing' };
  }
  if (/timeline|launch|deadline|وقت|مدة|إطلاق|تسليم/i.test(lower)) {
    return { needsHelp: true, topic: 'timeline' };
  }
  return { needsHelp: true, topic: 'general' };
}

/**
 * Extracts structured facts from a free-form EN or AR message in one pass.
 * Used both for deterministic discovery and as a baseline alongside live LLM extraction.
 */
export function extractStructuredPatchesFromMessage(
  message: string,
  currentBrief: LiveBusinessBrief
): BriefPatchItem[] {
  const text = message.trim();
  if (!text) {
    return [];
  }
  const lower = text.toLowerCase();
  const patches: BriefPatchItem[] = [];

  // 1. Budget extraction (EGP / USD / EUR / SAR / AED / numbers with budget cues or k/million)
  const currencyBudgetMatch =
    text.match(/(?:egp|usd|eur|sar|aed|gbp|\$|€|جنيه|ج\.م|دولار|ريال)\s*([\d,]+(?:\.\d+)?\s*(?:k|m|million|thousand|ألف|الف|مليون)?)/i)
    ?? text.match(/([\d,]+(?:\.\d+)?\s*(?:k|m|million|thousand|ألف|الف|مليون)?)\s*(?:egp|usd|eur|sar|aed|gbp|جنيه|ج\.م|دولار|ريال)/i)
    ?? text.match(/(?:budget|capital|spend|ميزانية|ميزانيتي|رأس مال)[^0-9]{0,20}([\d,]+(?:\.\d+)?\s*(?:k|m|million|ألف|الف|مليون)?)/i);
  if (currencyBudgetMatch) {
    const rawMatched = currencyBudgetMatch[0].replace(/^(?:budget|capital|spend|ميزانية|ميزانيتي|رأس مال)\s*(?:is|of|:|=)?\s*/i, '').trim();
    if (rawMatched.length >= 2) {
      patches.push({
        section: 'budgetAndResources',
        field: 'estimatedBudget',
        value: rawMatched,
        status: 'confirmed',
        provenance: 'customer_confirmed',
        confidence: 92
      });
    }
  }

  // 2. Location extraction
  const knownLocations: Array<{ regex: RegExp; label: string }> = [
    { regex: /\begypt\b|مصر/i, label: 'Egypt' },
    { regex: /\bcairo\b|القاهرة/i, label: 'Cairo, Egypt' },
    { regex: /\balexandria\b|الإسكندرية|الاسكندرية/i, label: 'Alexandria, Egypt' },
    { regex: /\bgiza\b|الجيزة/i, label: 'Giza, Egypt' },
    { regex: /\bsaudi\b|\bksa\b|\briyadh\b|\bjeddah\b|السعودية|الرياض|جدة/i, label: 'Saudi Arabia' },
    { regex: /\buae\b|\bdubai\b|\babu dhabi\b|الإمارات|الامارات|دبي/i, label: 'UAE' },
    { regex: /\bkuwait\b|الكويت/i, label: 'Kuwait' },
    { regex: /\bqatar\b|\bdoha\b|قطر|الدوحة/i, label: 'Qatar' },
    { regex: /\bjordan\b|\bamman\b|الأردن|عمان/i, label: 'Jordan' },
    { regex: /\beurope\b|\beu\b|أوروبا/i, label: 'Europe' },
    { regex: /\busa\b|\bunited states\b|\bus market\b|أمريكا/i, label: 'United States' }
  ];
  const matchedLocations = knownLocations.filter((loc) => loc.regex.test(text)).map((loc) => loc.label);
  if (matchedLocations.length > 0) {
    // Prefer the more specific city if both city and country matched.
    const bestLocation = matchedLocations.find((l) => l.includes(',')) ?? matchedLocations[0];
    patches.push({
      section: 'overview',
      field: 'location',
      value: bestLocation,
      status: 'confirmed',
      provenance: 'customer_confirmed',
      confidence: 90
    });
  }

  // 3. Industry detection
  const industries: Array<{ regex: RegExp; industry: string; category: string }> = [
    { regex: /clothing|apparel|fashion|t-?shirt|hoodie|garment|streetwear|textile|ملابس|أزياء|تيشيرت|قماش/i, industry: 'Apparel & Fashion', category: 'Apparel manufacturing & branding' },
    { regex: /food|cafe|coffee|restaurant|bakery|beverage|مطعم|كافيه|قهوة|أغذية|مخبز/i, industry: 'Food & Beverage', category: 'Food & beverage operations' },
    { regex: /furniture|wood|carpentry|أثاث|خشب|موبيليا/i, industry: 'Furniture & Woodworking', category: 'Furniture manufacturing' },
    { regex: /software|saas|mobile app|web app|platform|marketplace|تطبيق|برمجة|منصة|سوفتوير/i, industry: 'Software & Technology', category: 'Software development' },
    { regex: /cosmetic|skincare|perfume|beauty|مستحضرات|تجميل|عطور/i, industry: 'Beauty & Cosmetics', category: 'Cosmetics & private label' },
    { regex: /packaging|carton|box|print|تغليف|كرتون|طباعة/i, industry: 'Packaging & Printing', category: 'Packaging & printing' },
    { regex: /construction|fit-?out|interior|contractor|مقاولات|تشطيب|ديكور/i, industry: 'Construction & Fit-out', category: 'Construction & fit-out' },
    { regex: /logistics|shipping|freight|warehouse|شحن|توصيل|لوجستيات|تخزين/i, industry: 'Logistics & Supply Chain', category: 'Logistics & fulfillment' }
  ];
  const matchedIndustry = industries.find((ind) => ind.regex.test(text));
  if (matchedIndustry) {
    patches.push({
      section: 'overview',
      field: 'industry',
      value: matchedIndustry.industry,
      status: 'confirmed',
      provenance: 'customer_confirmed',
      confidence: 88
    });
    if (!currentBrief.productOrService.categories.value) {
      patches.push({
        section: 'productOrService',
        field: 'categories',
        value: matchedIndustry.category,
        status: 'inferred',
        provenance: 'inferred',
        confidence: 78
      });
    }
  }

  // 4. Business type (new brand vs existing company vs procurement)
  if (/\b(launch|start|brand[- ]?new|new brand|new business|startup)\b|أبدأ|ابدا|أطلق|اطلق|مشروع جديد|براند جديد/i.test(text)) {
    patches.push({
      section: 'overview',
      field: 'businessType',
      value: 'New business / brand launch',
      status: 'confirmed',
      provenance: 'customer_confirmed',
      confidence: 88
    });
  } else if (/\b(existing company|existing business|already have|expand|upgrade|our company)\b|شركة قائمة|عندنا شركة|توسيع/i.test(text)) {
    patches.push({
      section: 'overview',
      field: 'businessType',
      value: 'Existing business expansion / procurement',
      status: 'confirmed',
      provenance: 'customer_confirmed',
      confidence: 88
    });
  }

  // 5. Required services & execution model (multi-requirement extraction!)
  const serviceMatchers: Array<{ regex: RegExp; label: string }> = [
    { regex: /\bbranding\b|\blogo\b|brand identity|هوية بصرية|براندينج|لوجو/i, label: 'Branding & visual identity' },
    { regex: /product design|fashion design|tech pack|ui\/ux|تصميم المنتج|تصميم/i, label: 'Product design' },
    { regex: /\bsamples?\b|\bsampling\b|\bprototyp/i, label: 'Sampling & prototyping' },
    { regex: /عينات|عينة/i, label: 'Sampling & prototyping' },
    { regex: /\bmanufactur|production|factory|مصنع|تصنيع|إنتاج/i, label: 'Manufacturing & production' },
    { regex: /\bimport|sourcing from abroad|استيراد/i, label: 'Import & international sourcing' },
    { regex: /\bwholesale|ready[- ]?made|جاهز|جملة/i, label: 'Ready-made wholesale sourcing' },
    { regex: /\bpackaging|labels?|tags?|تغليف|تيكت|عبوات/i, label: 'Packaging & labeling' },
    { regex: /\bmarketing|social media|ads|تسويق|سوشيال|إعلانات/i, label: 'Marketing & launch campaigns' },
    { regex: /\bwebsite|e-?commerce|online store|shopify|موقع|متجر إلكتروني/i, label: 'E-commerce website' },
    { regex: /\bshipping|delivery|fulfillment|logistics|شحن|توصيل/i, label: 'Logistics & fulfillment' },
    { regex: /\blegal|registration|license|تراخيص|تأسيس شركة/i, label: 'Legal & business registration' },
    { regex: /\bsoftware|app development|backend|frontend|تطوير تطبيق|برمجة/i, label: 'Software development' }
  ];
  const matchedServices = Array.from(
    new Set(serviceMatchers.filter((m) => m.regex.test(text)).map((m) => m.label))
  );
  if (matchedServices.length > 0) {
    const existingServices = currentBrief.executionRequirements.requiredServices.value
      ? currentBrief.executionRequirements.requiredServices.value.split(/,\s*/).filter(Boolean)
      : [];
    const merged = Array.from(new Set([...existingServices, ...matchedServices]));
    patches.push({
      section: 'executionRequirements',
      field: 'requiredServices',
      value: merged.join(', '),
      status: 'confirmed',
      provenance: 'customer_confirmed',
      confidence: 92
    });
  }

  // Production / make-or-buy change detection
  if (/\bmanufactur|factory|تصنيع|مصنع/i.test(text) && !/\bimport ready/i.test(text)) {
    patches.push({
      section: 'executionRequirements',
      field: 'productionRequirements',
      value: 'Local or contract manufacturing',
      status: 'confirmed',
      provenance: 'customer_confirmed',
      confidence: 85
    });
  } else if (/\bimport\b|استيراد|ready[- ]?made|جاهز/i.test(text)) {
    patches.push({
      section: 'executionRequirements',
      field: 'productionRequirements',
      value: 'Import / ready-made sourcing',
      status: 'confirmed',
      provenance: 'customer_confirmed',
      confidence: 85
    });
  }

  // 6. Technical specs / quantity / quality
  const gsmMatch = text.match(/(\d{2,3}\s*gsm|100%\s*cotton|قطن\s*100%|heavyweight|oversized)/i);
  if (gsmMatch) {
    const existingSpecs = currentBrief.productOrService.technicalSpecs.value;
    const specValue = existingSpecs && !existingSpecs.toLowerCase().includes(gsmMatch[0].toLowerCase())
      ? `${existingSpecs}; ${gsmMatch[0]}`
      : gsmMatch[0];
    patches.push({
      section: 'productOrService',
      field: 'technicalSpecs',
      value: specValue,
      status: 'confirmed',
      provenance: 'customer_confirmed',
      confidence: 88
    });
  }

  const quantityMatch = text.match(/(\d[\d,]*\s*(?:pieces|pcs|units|shirts|t-?shirts|boxes|cartons|قطعة|قطع|وحدة|تيشيرت))/i);
  if (quantityMatch) {
    const existingSpecs = currentBrief.productOrService.technicalSpecs.value;
    const qtyText = `Initial quantity: ${quantityMatch[1]}`;
    patches.push({
      section: 'productOrService',
      field: 'technicalSpecs',
      value: existingSpecs ? `${existingSpecs}; ${qtyText}` : qtyText,
      status: 'confirmed',
      provenance: 'customer_confirmed',
      confidence: 90
    });
  }

  // 7. Timeline extraction
  const timelineMatch =
    text.match(/(?:within|in|by|launch in|launch by|deadline|خلال|قبل|في خلال)\s+([a-z0-9\u0600-\u06FF\s]{2,35}(?:weeks?|months?|days?|q[1-4]|202\d|أسابيع|اسابيع|شهور|أشهر|شهر|أيام|ايام))/i)
    ?? text.match(/\b(urgent|asap|next month|q[1-4]\s*202\d|الشهر الجاي|مستعجل|عاجل)\b/i);
  if (timelineMatch) {
    patches.push({
      section: 'timeline',
      field: 'expectedLaunchDate',
      value: timelineMatch[0].trim(),
      status: 'confirmed',
      provenance: 'customer_confirmed',
      confidence: 85
    });
  }

  // 8. Objective & product/service description when the message is substantive (not just "I don't know")
  const helpIntent = detectUserHelpIntent(text);
  const isShortClarification = text.length < 25;
  const isVagueOnly =
    helpIntent.needsHelp
    && !matchedIndustry
    && !currencyBudgetMatch
    && matchedServices.length === 0
    && text.length < 90;

  if (!isVagueOnly && !isShortClarification) {
    if (!currentBrief.overview.objective.value) {
      patches.push({
        section: 'overview',
        field: 'objective',
        value: text.slice(0, 400),
        status: 'confirmed',
        provenance: 'customer_confirmed',
        confidence: 90
      });
    }
    if (!currentBrief.productOrService.description.value) {
      // Extract focused product/service phrase if possible, otherwise summarize the user's description.
      const focusMatch = text.match(/(?:focused on|selling|for|making|build(?:ing)?|launch(?:ing)?)\s+([^.!?\n]{6,140})/i);
      const desc = focusMatch ? focusMatch[1].trim() : text.slice(0, 260);
      patches.push({
        section: 'productOrService',
        field: 'description',
        value: desc,
        status: 'confirmed',
        provenance: 'customer_confirmed',
        confidence: 86
      });
    }
  } else if (
    !currentBrief.overview.objective.value
    && !helpIntent.needsHelp
    && text.length >= 10
  ) {
    patches.push({
      section: 'overview',
      field: 'objective',
      value: text.slice(0, 400),
      status: 'confirmed',
      provenance: 'customer_confirmed',
      confidence: 80
    });
  }

  // 9. Target market cues
  const targetMatch = text.match(/(?:targeting|target audience|for|customers are|للشباب|للبنات|للشركات|للمطاعم)\s+([a-z0-9\u0600-\u06FF\s,-]{4,80})/i);
  if (targetMatch && !currentBrief.overview.targetMarket.value && /youth|men|women|b2b|b2c|gen z|corporate|retail|شباب|بنات|شركات|أفراد/i.test(lower)) {
    patches.push({
      section: 'overview',
      field: 'targetMarket',
      value: targetMatch[0].trim().slice(0, 160),
      status: 'confirmed',
      provenance: 'customer_confirmed',
      confidence: 82
    });
  }

  return patches;
}

/**
 * Synthesizes distinct multi-vendor requirements from the LiveBusinessBrief
 * using Blinkera's existing deterministic project analysis engine so requirements
 * never collapse into one generic item.
 */
export function deriveBriefRequirements(brief: LiveBusinessBrief): BriefExtractedRequirement[] {
  const existingByTitle = new Map(
    brief.requirements.map((r) => [r.title.toLowerCase(), r])
  );
  const serviceText = brief.executionRequirements.requiredServices.value;
  const serviceItems = serviceText
    ? serviceText.split(/[,،;\n]+/).map((s) => s.trim()).filter((s) => s.length >= 3)
    : [];

  const synthesized: BriefExtractedRequirement[] = [];
  const seenTitles = new Set<string>();

  const categoryForService = (label: string): string | null => {
    const l = label.toLowerCase();
    if (/brand|logo|identity|هوية/.test(l)) return 'branding-and-design';
    if (/design|tech pack|ui|ux|تصميم/.test(l)) return 'product-design';
    if (/sample|manufactur|production|factory|تصنيع|عينات/.test(l)) return 'manufacturing-and-production';
    if (/packaging|print|label|تغليف/.test(l)) return 'packaging-and-printing';
    if (/marketing|ads|social|تسويق/.test(l)) return 'marketing-and-growth';
    if (/software|web|e-?commerce|app|برمجة|متجر/.test(l)) return 'software-development';
    if (/logistics|shipping|fulfillment|شحن/.test(l)) return 'logistics-and-shipping';
    if (/legal|registration|license|تراخيص/.test(l)) return 'legal-and-compliance';
    return null;
  };

  const capabilitiesForCategory = (slug: string | null, label: string): string[] => {
    switch (slug) {
      case 'branding-and-design':
        return ['Brand identity', 'Visual system', 'Label & tag artwork'];
      case 'product-design':
        return ['Product design', 'Technical specs / Tech pack', 'Prototyping'];
      case 'manufacturing-and-production':
        return ['Sample making', 'Production run', 'Quality control'];
      case 'packaging-and-printing':
        return ['Structural packaging', 'Print production', 'Branded inserts'];
      case 'marketing-and-growth':
        return ['Go-to-market strategy', 'Content & paid acquisition'];
      case 'software-development':
        return ['System architecture', 'Frontend & backend delivery', 'QA & deployment'];
      case 'logistics-and-shipping':
        return ['Warehousing / fulfillment', 'Domestic & last-mile delivery'];
      case 'legal-and-compliance':
        return ['Commercial registration', 'Regulatory permits & contracts'];
      default:
        return [label];
    }
  };

  const fulfillmentForCategory = (slug: string | null): BriefExtractedRequirement['providerFulfillment'] => {
    if (slug === 'manufacturing-and-production' || slug === 'packaging-and-printing') {
      return 'single_or_multiple';
    }
    if (slug === 'branding-and-design' || slug === 'product-design') {
      return 'single_or_multiple';
    }
    return 'single_provider';
  };

  const execModeForCategory = (slug: string | null): BriefExtractedRequirement['executionMode'] => {
    if (slug === 'marketing-and-growth' || slug === 'legal-and-compliance') return 'parallel';
    if (slug === 'packaging-and-printing' || slug === 'logistics-and-shipping') return 'sequential';
    return 'sequential';
  };

  for (const [idx, item] of serviceItems.entries()) {
    const key = item.toLowerCase();
    if (seenTitles.has(key)) continue;
    seenTitles.add(key);
    const existing = existingByTitle.get(key);
    const cat = existing?.categorySlug ?? categoryForService(item);
    synthesized.push({
      id: existing?.id ?? `req-${idx + 1}`,
      title: item,
      description: existing?.description
        || `${item} for ${brief.productOrService.description.value || brief.overview.objective.value || 'the business project'}.`,
      scope: existing?.scope || `${item} deliverables aligned with ${brief.overview.location.value || 'target market'} operations.`,
      specifications: existing?.specifications || brief.productOrService.technicalSpecs.value.slice(0, 600),
      budgetAllocation: existing?.budgetAllocation || brief.budgetAndResources.budgetAllocation.value.slice(0, 200),
      providerCapabilities: existing?.providerCapabilities?.length
        ? existing.providerCapabilities
        : capabilitiesForCategory(cat, item),
      dependsOn: existing?.dependsOn ?? [],
      executionMode: existing?.executionMode ?? execModeForCategory(cat),
      providerFulfillment: existing?.providerFulfillment ?? fulfillmentForCategory(cat),
      timeline: existing?.timeline || brief.timeline.expectedLaunchDate.value.slice(0, 200),
      constraints: existing?.constraints || brief.additionalInfo.constraints.value.slice(0, 300),
      categorySlug: cat,
      priority: existing?.priority ?? (idx < 2 ? 'critical' : 'high'),
      requiredness: existing?.requiredness ?? 'required',
      status: existing?.status ?? (brief.executionRequirements.requiredServices.status === 'confirmed' ? 'confirmed' : 'suggested'),
      provenance: existing?.provenance ?? brief.executionRequirements.requiredServices.provenance,
      missingInformation: existing?.missingInformation ?? (
        brief.productOrService.technicalSpecs.value
          ? ''
          : 'Confirm exact specifications, scope deliverables, or quantity before provider matching.'
      )
    });
  }

  // Enrich with existing Blinkera requirements engine if brief has enough context.
  const objectiveText = [
    brief.overview.objective.value,
    brief.productOrService.description.value,
    brief.executionRequirements.requiredServices.value,
    brief.executionRequirements.productionRequirements.value
  ].filter(Boolean).join('. ');

  if (objectiveText.length >= 12 && synthesized.length < 3) {
    const analysis = buildDeterministicProjectAnalysis({
      name: (brief.title || brief.overview.objective.value || 'Business project').slice(0, 120),
      objective: objectiveText,
      budget: brief.budgetAndResources.estimatedBudget.value || 'not provided',
      deadline: brief.timeline.expectedLaunchDate.value || 'flexible'
    });
    for (const req of analysis.suggestedRequirements) {
      const key = req.title.toLowerCase();
      if (seenTitles.has(key)) continue;
      seenTitles.add(key);
      const existing = existingByTitle.get(key);
      synthesized.push({
        id: existing?.id ?? `req-${synthesized.length + 1}`,
        title: req.title,
        description: req.description || req.reason,
        scope: existing?.scope || req.description || '',
        specifications: existing?.specifications || brief.productOrService.technicalSpecs.value.slice(0, 600),
        budgetAllocation: existing?.budgetAllocation || '',
        providerCapabilities: existing?.providerCapabilities?.length
          ? existing.providerCapabilities
          : capabilitiesForCategory(req.categorySlug, req.title),
        dependsOn: existing?.dependsOn ?? [],
        executionMode: existing?.executionMode ?? execModeForCategory(req.categorySlug),
        providerFulfillment: existing?.providerFulfillment ?? fulfillmentForCategory(req.categorySlug),
        timeline: existing?.timeline || brief.timeline.expectedLaunchDate.value.slice(0, 200),
        constraints: existing?.constraints || brief.additionalInfo.constraints.value.slice(0, 300),
        categorySlug: req.categorySlug,
        priority: req.priority,
        requiredness:
          req.requiredness === 'optional'
            ? 'optional'
            : req.requiredness === 'recommended' || req.requiredness === 'conditional'
              ? 'conditional'
              : 'required',
        status: existing?.status ?? 'suggested',
        provenance: existing?.provenance ?? 'ai_suggested',
        missingInformation: req.missingInformation ?? ''
      });
      if (synthesized.length >= 8) break;
    }
  }

  // Synthesize structured execution dependency graph between related requirements.
  const findByCat = (slug: string) => synthesized.find((r) => r.categorySlug === slug);
  const brandReq = findByCat('branding-and-design');
  const designReq = findByCat('product-design');
  const mfgReq = findByCat('manufacturing-and-production');
  const pkgReq = findByCat('packaging-and-printing');
  const logReq = findByCat('logistics-and-shipping');
  const swReq = findByCat('software-development');

  for (const req of synthesized) {
    if (req.dependsOn.length > 0) continue;
    const deps: string[] = [];
    if (req.categorySlug === 'product-design' && brandReq && brandReq.id !== req.id) {
      deps.push(brandReq.id);
    }
    if (req.categorySlug === 'manufacturing-and-production') {
      if (designReq && designReq.id !== req.id) deps.push(designReq.id);
      else if (brandReq && brandReq.id !== req.id) deps.push(brandReq.id);
    }
    if (req.categorySlug === 'packaging-and-printing') {
      if (brandReq && brandReq.id !== req.id) deps.push(brandReq.id);
      if (mfgReq && mfgReq.id !== req.id) deps.push(mfgReq.id);
    }
    if (req.categorySlug === 'logistics-and-shipping') {
      if (pkgReq && pkgReq.id !== req.id) deps.push(pkgReq.id);
      else if (mfgReq && mfgReq.id !== req.id) deps.push(mfgReq.id);
    }
    if (req.categorySlug === 'software-development' && designReq && designReq.id !== req.id) {
      deps.push(designReq.id);
    }
    if (req.categorySlug === 'marketing-and-growth' && swReq && swReq.id !== req.id) {
      deps.push(swReq.id);
    }
    req.dependsOn = deps;
  }

  return synthesized;
}

/**
 * Bridges a LiveBusinessBrief back into DiscoveryAnswer[] so existing
 * ai_discovery_sessions.answers_json and downstream Blueprint builders stay in sync.
 */
export function liveBriefToDiscoveryAnswers(brief: LiveBusinessBrief): DiscoveryAnswer[] {
  const mapping: Array<{
    questionId: string;
    dimension: DiscoveryAnswer['dimension'];
    question: string;
    field: BriefField;
  }> = [
    { questionId: 'goal_outcome', dimension: 'goal', question: 'Business objective', field: brief.overview.objective },
    { questionId: 'situation_new_or_existing', dimension: 'situation', question: 'Business type', field: brief.overview.businessType },
    { questionId: 'financial_budget', dimension: 'financial', question: 'Estimated project budget', field: brief.budgetAndResources.estimatedBudget },
    { questionId: 'location_ops', dimension: 'location', question: 'Business location', field: brief.overview.location },
    { questionId: 'time_deadline', dimension: 'time', question: 'Expected timeline', field: brief.timeline.expectedLaunchDate },
    { questionId: 'scope_offer', dimension: 'scope', question: 'Product or service', field: brief.productOrService.description },
    { questionId: 'scope_make_or_buy', dimension: 'scope', question: 'Required services & production', field: brief.executionRequirements.requiredServices },
    { questionId: 'constraints_musts', dimension: 'constraints', question: 'Constraints & quality', field: brief.additionalInfo.constraints }
  ];

  const answers: DiscoveryAnswer[] = [];
  for (const row of mapping) {
    const val = row.field.value.trim();
    if (!val || row.field.status === 'missing') continue;
    const source: DiscoveryAnswer['source'] =
      row.field.provenance === 'customer_confirmed'
        ? 'customer_confirmed'
        : row.field.provenance === 'ai_suggested'
          ? 'ai_suggested'
          : row.field.provenance === 'inferred'
            ? 'inferred'
            : row.field.provenance === 'requires_confirmation'
              ? 'requires_confirmation'
              : 'unknown';
    const parsed = discoveryAnswerSchema.safeParse({
      dimension: row.dimension,
      questionId: row.questionId,
      question: row.question,
      answer: val.slice(0, 2000),
      skipped: false,
      source
    });
    if (parsed.success) {
      answers.push(parsed.data);
    }
  }
  return answers;
}

/**
 * Bootstraps a LiveBusinessBrief from a legacy discovery session (ideaText + answers)
 * so existing sessions open seamlessly in the new conversational workspace.
 */
export function bootstrapLiveBriefFromLegacySession(input: {
  ideaText: string;
  answers: DiscoveryAnswer[];
}): LiveBusinessBrief {
  let brief = createEmptyLiveBusinessBrief(input.ideaText.slice(0, 120));
  if (input.ideaText.trim()) {
    const patches = extractStructuredPatchesFromMessage(input.ideaText, brief);
    brief = applyBriefPatches(brief, patches, { explicitUserEdit: true }).brief;
  }

  const answerMap: Record<string, { section: BriefSectionKey; field: string }> = {
    goal_outcome: { section: 'overview', field: 'objective' },
    situation_new_or_existing: { section: 'overview', field: 'businessType' },
    financial_budget: { section: 'budgetAndResources', field: 'estimatedBudget' },
    location_ops: { section: 'overview', field: 'location' },
    time_deadline: { section: 'timeline', field: 'expectedLaunchDate' },
    scope_offer: { section: 'productOrService', field: 'description' },
    scope_make_or_buy: { section: 'executionRequirements', field: 'requiredServices' },
    constraints_musts: { section: 'additionalInfo', field: 'constraints' },
    risk_preference: { section: 'additionalInfo', field: 'preferences' }
  };

  const answerPatches: BriefPatchItem[] = [];
  for (const ans of input.answers) {
    if (ans.skipped || !ans.answer.trim()) continue;
    const target = answerMap[ans.questionId];
    if (!target) continue;
    answerPatches.push({
      section: target.section,
      field: target.field,
      value: ans.answer.trim(),
      status: ans.source === 'customer_confirmed' ? 'confirmed' : 'inferred',
      provenance: ans.source === 'ai_inferred' ? 'inferred' : ans.source
    });
  }

  if (answerPatches.length > 0) {
    brief = applyBriefPatches(brief, answerPatches, { explicitUserEdit: true }).brief;
  }

  brief.requirements = deriveBriefRequirements(brief);
  return brief;
}

function toBlueprintSource(provenance: BriefFieldProvenance, status: BriefFieldStatus): BlueprintFieldSource {
  if (status === 'missing' || provenance === 'unknown') return 'UNKNOWN';
  if (provenance === 'customer_confirmed' && status === 'confirmed') return 'CUSTOMER_CONFIRMED';
  if (provenance === 'document_derived') return 'DOCUMENT_EXTRACTED';
  if (provenance === 'ai_suggested' || status === 'suggested') return 'AI_SUGGESTED';
  if (provenance === 'requires_confirmation' || status === 'needs_clarification') return 'NEEDS_CONFIRMATION';
  return 'AI_INFERRED';
}

function toBlueprintField(field: BriefField, fallbackText: string): BlueprintField {
  const source = toBlueprintSource(field.provenance, field.status);
  return {
    value: field.value.trim() || fallbackText,
    source,
    confidence: field.confidence ?? (source === 'CUSTOMER_CONFIRMED' ? 90 : 35),
    verified: source === 'CUSTOMER_CONFIRMED',
    assumption: source !== 'CUSTOMER_CONFIRMED'
  };
}

/**
 * Converts a LiveBusinessBrief directly into the existing BusinessBlueprint schema
 * so existing Blueprint review, approval, and createProjectFromBlueprintSession
 * work with zero duplication.
 */
export function liveBriefToBusinessBlueprint(brief: LiveBusinessBrief): BusinessBlueprint {
  const metrics = calculateDiscoveryMetrics(brief);
  const answers = liveBriefToDiscoveryAnswers(brief);
  const base = buildDeterministicBusinessBlueprint({
    idea: brief.title || brief.overview.objective.value || brief.productOrService.description.value || 'Business Project',
    answers,
    completeness: {
      score: metrics.informationCompleteness,
      stage: metrics.stage,
      answeredEssential: BRIEF_FIELD_CATALOG.filter((e) => e.mandatory).length - metrics.projectReadiness.mandatoryMissing.length,
      totalEssential: BRIEF_FIELD_CATALOG.filter((e) => e.mandatory).length,
      missingEssentialQuestionIds: metrics.projectReadiness.mandatoryMissing.map((m) => m.field),
      missingClarityQuestionIds: [],
      criticalUnknowns: metrics.projectReadiness.mandatoryMissing.map((m) => `Missing: ${m.label}`),
      contradictions: metrics.projectReadiness.unresolvedContradictions.map((c) => c.summary),
      vagueAnswerQuestionIds: []
    }
  });

  const requirements = brief.requirements.length > 0 ? brief.requirements : deriveBriefRequirements(brief);
  const operationalNeeds = requirements.map((req, index) => ({
    id: req.id || `need-${index + 1}`,
    title: req.title,
    reason: req.description || `Required for ${brief.title || 'this project'}.`,
    priority: req.priority,
    categoryHint: req.categorySlug,
    requiredness: req.requiredness,
    decision: req.status === 'confirmed' ? ('accepted' as const) : ('pending' as const),
    confidence: req.status === 'confirmed' ? 90 : 65,
    missingInformation: req.missingInformation,
    reasoningSummary: req.description || req.title,
    dependsOnIds: []
  }));

  return {
    ...base,
    title: (brief.title || brief.overview.objective.value || 'Business Project').slice(0, 160),
    overview: {
      idea: toBlueprintField(brief.overview.objective, 'Not provided'),
      objective: toBlueprintField(brief.overview.objective, 'Not provided'),
      businessModel: toBlueprintField(brief.overview.businessType, 'Not confirmed yet'),
      targetMarket: toBlueprintField(brief.overview.targetMarket, 'Target market not confirmed'),
      intendedOutcome: toBlueprintField(brief.overview.objective, 'Not provided')
    },
    customerContext: {
      budget: toBlueprintField(brief.budgetAndResources.estimatedBudget, 'Not provided'),
      experience: toBlueprintField(brief.budgetAndResources.availableResources, 'Not provided'),
      location: toBlueprintField(brief.overview.location, 'Not provided'),
      preferences: toBlueprintField(brief.additionalInfo.preferences, 'Not provided'),
      constraints: toBlueprintField(brief.additionalInfo.constraints, 'None stated')
    },
    offer: {
      what: toBlueprintField(brief.productOrService.description, 'Not provided'),
      quantity: toBlueprintField(brief.productOrService.technicalSpecs, 'Not confirmed'),
      quality: toBlueprintField(brief.productOrService.qualityExpectations, 'Not confirmed'),
      makeOrBuy: toBlueprintField(brief.executionRequirements.productionRequirements, brief.executionRequirements.requiredServices.value || 'Not confirmed')
    },
    operationalNeeds: operationalNeeds.length > 0 ? operationalNeeds : base.operationalNeeds,
    financialNotes: {
      ...base.financialNotes,
      customerBudget: toBlueprintField(brief.budgetAndResources.estimatedBudget, 'Not provided')
    },
    completeness: {
      score: metrics.informationCompleteness,
      stage: metrics.stage,
      criticalUnknowns: metrics.projectReadiness.mandatoryMissing.map((m) => `Missing: ${m.label}`),
      contradictions: metrics.projectReadiness.unresolvedContradictions.map((c) => c.summary)
    }
  };
}
