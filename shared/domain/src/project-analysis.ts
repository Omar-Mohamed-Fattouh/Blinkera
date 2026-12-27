import { categoryCatalog, getCategorySourcingRole } from './categories';
import { categoryLabels, classifyFocusedProduct } from './project-category-focus';

export const analysisAdapters = ['deterministic_dev', 'openai', 'python_nlp', 'gemini'] as const;
export type AnalysisAdapter = (typeof analysisAdapters)[number];

export const analysisItemKinds = ['confirmed', 'suggested', 'missing', 'question', 'risk'] as const;
export type AnalysisItemKind = (typeof analysisItemKinds)[number];

export const analysisItemDecisions = ['pending', 'accepted', 'rejected'] as const;
export type AnalysisItemDecision = (typeof analysisItemDecisions)[number];

export type ProjectAnalysisInput = {
  name: string;
  objective: string;
  budget: string;
  deadline: string;
  attachedDraftObjectives?: string[];
  /** When `ar`, deterministic templates emit Arabic copy (MDB-011). */
  locale?: 'en' | 'ar';
};

export type ProjectAnalysisItemDraft = {
  kind: AnalysisItemKind;
  content: string;
  decision: AnalysisItemDecision;
};

export type SuggestedProjectRequirement = {
  title: string;
  description: string;
  categorySlug: string | null;
  priority: 'critical' | 'high' | 'medium' | 'low' | 'optional';
  origin: 'customer_provided' | 'ai_inferred' | 'ai_assumption' | 'ops_added';
  confidence: number;
  reason: string;
  /** required | recommended | optional | conditional — buyer-facing type. */
  requiredness?: 'required' | 'recommended' | 'optional' | 'conditional';
  missingInformation?: string;
  dependsOnIndexes?: number[];
};

export type DeterministicProjectAnalysis = {
  adapter: 'deterministic_dev';
  summary: string;
  suggestedCategorySlug: string | null;
  /**
   * Business-information completeness (0–100), not “AI finished” and not publish readiness.
   * Missing design/specs/volume/etc. must keep this below 100.
   */
  completenessScore: number;
  /** Whether the deterministic/AI analysis itself completed successfully. */
  analysisComplete: boolean;
  items: ProjectAnalysisItemDraft[];
  /** Multi-need pack inside one Business Project. Ops reviews before publish. */
  suggestedRequirements: SuggestedProjectRequirement[];
};

/** Align with project_analysis_items.content varchar(2000). */
function clip(value: string, max = 2000): string {
  const trimmed = value.trim().replace(/\s+/g, ' ');
  if (trimmed.length <= max) {
    return trimmed;
  }
  return `${trimmed.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

/** Keep intentional line breaks (ops guidance lists) while still fitting varchar(2000). */
function clipMultiline(value: string, max = 2000): string {
  const trimmed = value
    .trim()
    .replace(/[^\S\n]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n');
  if (trimmed.length <= max) {
    return trimmed;
  }
  return `${trimmed.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

type BriefContextLine = { label: string; value: string };

function buildOpsPublicBriefGuidance(input: {
  product?: string | null;
  quantity?: string | null;
  location?: string | null;
  materials?: string | null;
  quality?: string | null;
  budget?: string | null;
  deadline?: string | null;
}): string {
  const askFor = [
    'Company profile',
    'Service area or facility location',
    'Capacity / MOQ',
    'Pricing',
    'Lead time',
    'Evidence they can fulfill this brief'
  ];

  const context: BriefContextLine[] = [];
  if (input.product?.trim()) {
    context.push({ label: 'Product', value: input.product.trim() });
  }
  if (input.quantity?.trim()) {
    context.push({ label: 'Volume / scope', value: input.quantity.trim() });
  }
  if (input.location?.trim()) {
    context.push({ label: 'Location', value: input.location.trim() });
  }
  if (input.materials?.trim()) {
    context.push({ label: 'Technical specs', value: input.materials.trim() });
  }
  if (input.quality?.trim()) {
    context.push({ label: 'Quality / samples', value: input.quality.trim() });
  }
  if (input.budget?.trim()) {
    context.push({ label: 'Budget', value: input.budget.trim() });
  }
  if (input.deadline?.trim()) {
    context.push({ label: 'Timeline', value: input.deadline.trim() });
  }

  const lines = [
    'Ops public brief — ask matched providers for:',
    ...askFor.map((item) => `• ${item}`)
  ];
  if (context.length > 0) {
    lines.push('', 'Project context to include in the brief:');
    for (const row of context) {
      lines.push(`• ${row.label}: ${row.value}`);
    }
  }
  return lines.join('\n');
}

export const OPS_INTERNAL_ANALYSIS_PREFIX = '[ops-internal]';

/** Internal Operations / system guidance — never a customer Accept/Reject need. */
export function isOpsInternalAnalysisContent(content: string): boolean {
  return content.trim().toLowerCase().startsWith(OPS_INTERNAL_ANALYSIS_PREFIX);
}

export function stripOpsInternalPrefix(content: string): string {
  const trimmed = content.trim();
  if (!isOpsInternalAnalysisContent(trimmed)) {
    return trimmed;
  }
  return trimmed.slice(OPS_INTERNAL_ANALYSIS_PREFIX.length).trim();
}

/**
 * Customer-facing review surfaces: suggested business recommendations only.
 * Risks/missing/questions are notices; ops-internal items are hidden from buyers.
 */
export function classifyCustomerReviewItem(item: {
  kind: AnalysisItemKind | string;
  content: string;
}): 'hidden_ops' | 'notice' | 'recommendation' | 'confirmed_fact' {
  if (isOpsInternalAnalysisContent(item.content)) {
    return 'hidden_ops';
  }
  if (item.kind === 'confirmed') {
    return 'confirmed_fact';
  }
  if (item.kind === 'suggested') {
    return 'recommendation';
  }
  return 'notice';
}

/**
 * Reformat packed legacy ops-brief strings (product=…; volume=…) into readable lines.
 * Returns null when the content is not that legacy shape.
 */
export function presentAnalysisItemContent(content: string): string {
  const trimmed = stripOpsInternalPrefix(content);
  if (/Ops public brief — ask matched providers for:/i.test(trimmed)) {
    return trimmed;
  }

  const legacyPrefix = /^Ops public brief should ask matched providers for:\s*/i;
  if (!legacyPrefix.test(trimmed)) {
    return trimmed;
  }

  const withoutPrefix = trimmed.replace(legacyPrefix, '');
  const fulfillMatch = withoutPrefix.match(
    /^(.*?),?\s*and evidence they can fulfill\s*\(([\s\S]*)\)\.?\s*$/i
  );

  const askLead = (fulfillMatch?.[1] ?? withoutPrefix)
    .replace(/,\s*and\s*$/i, '')
    .trim();
  const contextBlob = (fulfillMatch?.[2] ?? '').trim().replace(/\.\s*$/, '');

  const askItems = askLead
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => part.replace(/^and\s+/i, '').trim())
    .filter(Boolean);
  if (fulfillMatch && !askItems.some((item) => /evidence/i.test(item))) {
    askItems.push('evidence they can fulfill this brief');
  }

  const contextLines: BriefContextLine[] = [];
  if (contextBlob) {
    const keyDefs = [
      { key: 'product', label: 'Product' },
      { key: 'volume', label: 'Volume / scope' },
      { key: 'location', label: 'Location' },
      { key: 'budget', label: 'Budget' },
      { key: 'timeline', label: 'Timeline' }
    ] as const;

    const hits: Array<{ label: string; valueStart: number; start: number }> = [];
    for (const def of keyDefs) {
      const re = new RegExp(`(?:^|;\\s*)${def.key}=`, 'ig');
      const match = re.exec(contextBlob);
      if (match) {
        hits.push({
          label: def.label,
          start: match.index,
          valueStart: match.index + match[0].length
        });
      }
    }
    hits.sort((a, b) => a.start - b.start);

    const flagParts: string[] = [];
    for (let index = 0; index < hits.length; index += 1) {
      const hit = hits[index]!;
      const end = index + 1 < hits.length ? hits[index + 1]!.start : contextBlob.length;
      const rawValue = contextBlob.slice(hit.valueStart, end).replace(/^;\s*/, '').replace(/;\s*$/, '').trim();
      const segments = rawValue.split(';').map((part) => part.trim()).filter(Boolean);
      const primary = segments[0] ?? '';
      flagParts.push(...segments.slice(1));
      if (primary) {
        contextLines.push({ label: hit.label, value: primary });
      }
    }

    // Any leading unkeyed text before the first key.
    if (hits.length > 0 && hits[0]!.start > 0) {
      flagParts.unshift(
        ...contextBlob
          .slice(0, hits[0]!.start)
          .split(';')
          .map((part) => part.trim())
          .filter(Boolean)
      );
    } else if (hits.length === 0) {
      flagParts.push(
        ...contextBlob
          .split(';')
          .map((part) => part.trim())
          .filter(Boolean)
      );
    }

    for (const flag of flagParts) {
      if (/technical specs/i.test(flag)) {
        contextLines.push({ label: 'Technical specs', value: 'Requested in the buyer brief' });
      } else if (/quality|sample/i.test(flag)) {
        contextLines.push({ label: 'Quality / samples', value: 'Stated in the buyer brief' });
      } else if (flag) {
        contextLines.push({ label: 'Note', value: flag });
      }
    }
  }

  const lines = [
    'Ops public brief — ask matched providers for:',
    ...(askItems.length > 0
      ? askItems.map((item) => `• ${item.charAt(0).toUpperCase()}${item.slice(1)}`)
      : [
          '• Company profile',
          '• Service area or facility location',
          '• Capacity / MOQ',
          '• Pricing',
          '• Lead time',
          '• Evidence they can fulfill this brief'
        ]),
  ];
  if (contextLines.length > 0) {
    lines.push('', 'Project context to include in the brief:');
    for (const row of contextLines) {
      lines.push(`• ${row.label}: ${row.value}`);
    }
  }
  return lines.join('\n');
}

const sectionPatterns: Array<{ key: keyof ParsedBrief; pattern: RegExp }> = [
  { key: 'idea', pattern: /business idea:\s*([\s\S]*?)(?=\n\s*(?:product or service|key objectives|quantity(?:\s*\/\s*scope)?|preferred location|materials(?:\s*\/\s*specifications)?|quality(?:\s*\/\s*certifications)?|additional requirements):|$)/i },
  { key: 'product', pattern: /(?:product or service|key objectives):\s*([\s\S]*?)(?=\n\s*(?:quantity(?:\s*\/\s*scope)?|preferred location|materials(?:\s*\/\s*specifications)?|quality(?:\s*\/\s*certifications)?|additional requirements):|$)/i },
  { key: 'quantity', pattern: /quantity\s*\/\s*scope:\s*([\s\S]*?)(?=\n\s*(?:preferred location|materials(?:\s*\/\s*specifications)?|quality(?:\s*\/\s*certifications)?|additional requirements):|$)/i },
  { key: 'location', pattern: /preferred location:\s*([\s\S]*?)(?=\n\s*(?:materials(?:\s*\/\s*specifications)?|quality(?:\s*\/\s*certifications)?|additional requirements):|$)/i },
  { key: 'materials', pattern: /materials\s*\/\s*specifications:\s*([\s\S]*?)(?=\n\s*(?:quality(?:\s*\/\s*certifications)?|additional requirements):|$)/i },
  { key: 'quality', pattern: /quality\s*\/\s*certifications:\s*([\s\S]*?)(?=\n\s*(?:additional requirements):|$)/i },
  { key: 'extras', pattern: /additional requirements:\s*([\s\S]*)$/i }
];

export type ParsedProjectBrief = {
  idea: string;
  product: string;
  quantity: string;
  location: string;
  materials: string;
  quality: string;
  extras: string;
  raw: string;
};

type ParsedBrief = ParsedProjectBrief;

function parseBrief(objective: string): ParsedBrief {
  const raw = objective.trim();
  const parsed: ParsedBrief = {
    idea: '',
    product: '',
    quantity: '',
    location: '',
    materials: '',
    quality: '',
    extras: '',
    raw
  };

  for (const { key, pattern } of sectionPatterns) {
    const match = raw.match(pattern);
    if (match?.[1]?.trim()) {
      parsed[key] = match[1].trim();
    }
  }

  if (!parsed.idea && !parsed.product && raw) {
    parsed.idea = raw;
  }

  return parsed;
}

export function parseProjectBrief(objective: string): ParsedProjectBrief {
  return parseBrief(objective);
}

/** Keyword signals used to recommend opportunity categories for provider matching. */
const categorySignals: Record<string, string[]> = {
  manufacturing: [
    'manufactur', 'factory', 'production line', 'assembly', 'private label', 'production run',
    'cut and sew', 'batch production', 'contract manufacturing', 'مصنع', 'تصنيع'
  ],
  'apparel-manufacturing': [
    'apparel', 'clothing', 'garment', 't-shirt', 'knitwear', 'sportswear', 'workwear',
    'footwear', 'cut and sew', 'sewing workshop', 'clothing brand', 'streetwear',
    'uniform production', 'staff uniforms', 'staff uniform',
    'ملابس', 'خياطة', 'تيشيرت'
  ],
  'food-processing': [
    'food factory', 'food processing', 'beverage production', 'bakery production', 'dairy plant',
    'juice line', 'juice manufacturing', 'juice plant', 'snack manufacturing', 'food manufacturing',
    'مصنع أغذية', 'تصنيع غذائي', 'عصير'
  ],
  'packaging-and-printing': [
    'packaging', 'printing', 'carton', 'label', 'box', 'print', 'corrugated', 'flexo', 'offset',
    'jumbo bag', 'fibc', 'industrial bag', 'تغليف', 'طباعة'
  ],
  'raw-materials': [
    'raw material', 'resin', 'steel coil', 'polymer', 'ingredient supply', 'commodity supply',
    'fabric sourcing', 'yarn', 'مواد خام', 'خامات', 'قماش'
  ],
  logistics: [
    'logistics', 'freight', 'shipping', 'warehouse', 'fulfillment', 'courier', 'delivery fleet',
    'شحن', 'تخزين', 'لوجست'
  ],
  'cold-chain-logistics': [
    'cold chain', 'cold-chain', 'refrigerated', 'frozen logistics', 'temperature controlled',
    'cold storage transport', 'سلسلة تبريد'
  ],
  technology: [
    'hardware', 'iot', 'electronics', 'device', 'sensor', 'embedded', 'electrical', 'electricity',
    'power system', 'generator', 'transformer', 'wiring', 'pos', 'kitchen display'
  ],
  'software-development': [
    'software', 'saas', 'mobile app', 'web app', 'api', 'platform development', 'erp',
    'backend', 'frontend', 'devops', 'mobile development', 'custom software', 'booking platform',
    'booking app', 'appointment', 'startup', 'hotel pms', 'property management', 'reservation system',
    'pos software', 'membership app', 'membership system', 'stadium ticketing', 'ecommerce',
    'online store', 'storefront', 'shopify', 'd2c', 'e-commerce', 'booking system',
    'app for clinics', 'bookings and reminders', 'clinic booking',
    'سوفتوير', 'تطبيق'
  ],
  'ui-ux-design': [
    'ui/ux', 'ux design', 'ui design', 'user experience', 'wireframe', 'prototype', 'figma',
    'product design', 'interface design', 'brand identity system'
  ],
  'digital-marketing': [
    'digital marketing', 'seo', 'paid ads', 'social media marketing', 'performance marketing',
    'go to market', 'launch marketing', 'acquisition', 'brand launch', 'influencer',
    'تسويق', 'براند'
  ],
  'fashion-product-development': [
    'product development', 'pattern making', 'sampling', 'tech pack', 'fashion design',
    'collection development', 'sample room', 'عينات', 'باترون'
  ],
  construction: [
    'construction', 'renovation', 'civil works', 'building contractor', 'office fit-out',
    'mep', 'as-built', 'stadium', 'arena', 'clubhouse', 'pitch', 'تشطيب', 'ملعب', 'نادي'
  ],
  'hospitality-fit-out': [
    'cafe fit-out', 'hotel renovation', 'restaurant interior', 'coffee shop interior',
    'hospitality fit', 'kitchen fit-out', 'hotel furniture', 'فندق', 'كافيه', 'مطعم', 'تشطيب كافيه'
  ],
  engineering: [
    'engineering', 'mechanical design', 'industrial design', 'cad', 'prototype engineering',
    'electrical engineering', 'automation', 'industrial automation', 'hvac', 'kitchen engineering'
  ],
  equipment: [
    'equipment', 'machinery', 'machine supply', 'cnc', 'industrial oven', 'machine tools',
    'production equipment', 'factory machines', 'compressor', 'motor', 'gym equipment',
    'floodlights', 'turf', 'معدات'
  ],
  'commercial-kitchen-equipment': [
    'espresso machine', 'commercial kitchen', 'grinder', 'oven', 'dishwasher', 'kitchen equipment',
    'coffee machine', 'barista equipment', 'معدات مطبخ'
  ],
  'medical-equipment': [
    'medical equipment', 'clinic equipment', 'hospital furniture', 'lab equipment', 'ultrasound',
    'diagnostic device', 'medical supplies', 'clinical laboratory', 'lab analyzers', 'hematology',
    'chemistry analyzer', 'معدات طبية', 'عيادة', 'معمل'
  ],
  maintenance: [
    'maintenance', 'repair service', 'facility maintenance', 'after-sales service',
    'electrical maintenance', 'facility electrical', 'housekeeping ops'
  ],
  accounting: [
    'accounting', 'bookkeeping', 'tax filing', 'audit firm', 'tax advisor', 'tax consultant',
    'محاسب', 'ضرائب', 'تسجيل ضريبي'
  ],
  'legal-services': [
    'legal', 'lawyer', 'contract review', 'compliance counsel', 'licensing',
    'محامي', 'تأسيس شركة', 'عقد مساهمين', 'ذات مسؤولية محدودة'
  ],
  consulting: [
    'consulting', 'strategy advisory', 'business advisor', 'franchise consulting',
    'hospitality consulting', 'fnb consulting'
  ],
  recruitment: ['recruitment', 'hiring', 'staffing', 'talent search', 'chefs', 'hotel staff'],
  'professional-services': ['professional service', 'agency retainer', 'managed service'],
  suppliers: [
    'wholesale supplier', 'distributor network', 'vendor sourcing',
    'food supplier', 'beverage supplier', 'linen supplier', 'kit supplier',
    'wholesale distribution', 'finished-goods wholesale', 'food distribution',
    'shared suppliers', 'identical skus', 'pastries and retail'
  ],
  'agriculture-supply': [
    'agriculture', 'irrigation', 'greenhouse', 'fertilizer', 'animal feed', 'poultry',
    'farm equipment', 'aquaculture', 'broiler', 'زراعة', 'ري', 'أعلاف'
  ],
  'renewable-energy': [
    'solar', 'renewable energy', 'photovoltaic', 'pv system', 'battery storage', 'energy efficiency',
    'طاقة شمسية'
  ],
  'waste-and-recycling': [
    'waste management', 'recycling', 'water treatment', 'industrial waste', 'environmental consulting',
    'إعادة تدوير', 'مخلفات'
  ],
  'event-production': [
    'event management', 'exhibition', 'conference', 'audio visual', 'av production', 'signage',
    'corporate event', 'معرض', 'فعالية'
  ]
};

/** Ambiguous label tokens that must not score categories by themselves. */
const blockedLabelTokens = new Set([
  'materials', 'services', 'printing', 'professional', 'suppliers', 'supplier',
  'product', 'development', 'fashion', 'commercial', 'kitchen', 'medical',
  'equipment', 'agriculture', 'energy', 'waste', 'event', 'production', 'other',
  'apparel', 'processing', 'hospitality', 'chain', 'cold', 'renewable', 'recycling'
]);

/** Strip honesty / section-header noise so scoring uses real buyer content. */
function scoringCorpus(text: string): string {
  return text
    .split(/\r?\n/)
    .filter((line) => {
      const normalized = line.trim().toLowerCase();
      if (!normalized) return false;
      if (/not a (market|supplier) quote|price promise|deterministic_dev|labeled ai/i.test(normalized)) {
        return false;
      }
      if (/^ai business discovery context/.test(normalized)) {
        return false;
      }
      // Bare section headers without content after the colon.
      if (/^(business idea|product or service|key objectives|quantity\s*\/\s*scope|preferred location|materials\s*\/\s*specifications|quality\s*\/\s*certifications|additional requirements)\s*:?\s*$/i.test(normalized)) {
        return false;
      }
      return true;
    })
    .join('\n')
    .toLowerCase();
}

const signalPatterns = new Map<string, RegExp>();

/** Match word starts so short signals such as "ري" do not match unrelated words like "مصري". */
function containsCategorySignal(text: string, signal: string): boolean {
  if (!text.includes(signal)) return false;
  let pattern = signalPatterns.get(signal);
  if (!pattern) {
    const escaped = signal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const arabic = /[\u0600-\u06ff]/.test(signal);
    const short = signal.length <= 4;
    const prefix = arabic
      ? '(?:^|[^\\p{L}\\p{N}])(?:وال|بال|فال|كال|لل|ال|و|ب|ل|ف)?'
      : '(?:^|[^\\p{L}\\p{N}])';
    const suffix = short ? (arabic ? '(?=$|[^\\p{L}\\p{N}])' : '(?:s|es)?(?=$|[^\\p{L}\\p{N}])') : '';
    pattern = new RegExp(prefix + escaped + suffix, 'iu');
    signalPatterns.set(signal, pattern);
  }
  return pattern.test(text);
}

function scoreCategories(text: string): Array<{ slug: string; label: string; hits: number }> {
  const normalized = scoringCorpus(text);
  const hospitalityWithoutBrand = isHospitalityContext(normalized)
    && !/clothing brand|apparel brand|fashion brand|streetwear|ملابس|برند ملابس/.test(normalized);
  const scored = categoryCatalog.map((category) => {
    const signals = categorySignals[category.slug] ?? [];
    const labelTokens = category.label
      .toLowerCase()
      .split(/\s+/)
      .filter((token) => token.length > 3 && !blockedLabelTokens.has(token));
    let hits = [...signals, ...labelTokens].reduce((count, signal) => (
      containsCategorySignal(normalized, signal) ? count + 1 : count
    ), 0);
    // Hotel/restaurant uniforms are procurement line-items, not apparel-brand launches.
    if (
      hospitalityWithoutBrand
      && (category.slug === 'apparel-manufacturing' || category.slug === 'fashion-product-development')
    ) {
      hits = 0;
    }
    return { slug: category.slug, label: category.label, hits };
  });

  return scored
    .filter((entry) => entry.hits > 0)
    .sort((left, right) => right.hits - left.hits);
}

function isHospitalityContext(corpus: string): boolean {
  const normalized = scoringCorpus(corpus);
  // "hospitality brand" on manufactured goods is not a cafe/hotel launch.
  if (/hospitality brand|for a hospitality brand/.test(normalized) && !/hotel|cafe|restaurant|coffee shop|كافيه|مطعم|فندق/.test(normalized)) {
    return false;
  }
  return /hotel|cafe|coffee shop|restaurant|boutique hotel|fnb|f&b|hospitality fit|كافيه|مطعم|فندق/.test(normalized)
    || (/\bhospitality\b/.test(normalized) && /open|opening|fit-out|staff|kitchen|branch/.test(normalized));
}

function isApparelContext(corpus: string): boolean {
  const normalized = scoringCorpus(corpus);
  // Explicit pivot away from manufacturing / clothing brand.
  if (/no manufacturing needed|only want (a )?software|marketplace software|not a clothing brand anymore/.test(normalized)) {
    return false;
  }
  // Multi-vendor hospitality/clinic procurement mentioning uniforms is not a clothing-brand launch.
  if (isHospitalityContext(normalized) || /clinic|hospital|polyclinic|عيادة/.test(normalized)) {
    return /clothing brand|apparel brand|fashion brand|streetwear|private label tees|hoodie|ملابس|برند ملابس/.test(normalized);
  }
  return /clothing|apparel|garment|t-?shirt|fashion|hoodie|dress|staff uniforms|uniform production|ملابس|أزياء|برند/.test(normalized);
}

function isBeginnerContext(corpus: string): boolean {
  return /no experience|beginner|first time|brand new|مبتدئ|بدون خبرة|مش عندي خبرة/.test(
    scoringCorpus(corpus)
  );
}

function hasStrongPackagingSignal(corpus: string): boolean {
  return /hang tag|label printing|polybag|mailer|carton|packaging design|printed label|تغليف|ستكر|ليبل/.test(
    scoringCorpus(corpus)
  );
}

function hasWholesaleDistributionIntent(corpus: string): boolean {
  return /wholesale distribution|distribute finished|reseller network|distributor network|finished-goods wholesale|food supplier|beverage supplier|food distribution|shared suppliers|identical skus|linen supplier/.test(
    scoringCorpus(corpus)
  );
}

function hasSpecificProfessionalService(corpus: string): boolean {
  return /lawyer|legal counsel|accountant|bookkeeping|agency retainer|managed service|محامي|محاسب/.test(
    scoringCorpus(corpus)
  );
}

/**
 * Buyer-facing need title — WHAT they need — not the marketplace category label.
 */
function composeNeedTitle(input: {
  slug: string;
  focus: string;
  locale: 'en' | 'ar';
  apparel: boolean;
}): string {
  const { slug, focus, locale, apparel } = input;
  if (apparel) {
    const apparelTitles: Record<string, { en: string; ar: string }> = {
      manufacturing: { en: 'Garment Manufacturing', ar: 'تصنيع الملابس' },
      'apparel-manufacturing': { en: 'Garment Manufacturing', ar: 'تصنيع الملابس' },
      'raw-materials': { en: 'Fabric & Raw Materials Sourcing', ar: 'توريد الأقمشة والخامات' },
      'packaging-and-printing': { en: 'Labels & Packaging', ar: 'الليبلات والتغليف' },
      'fashion-product-development': { en: 'Clothing Design & Product Development', ar: 'تصميم الملابس وتطوير المنتج' },
      'ui-ux-design': { en: 'Clothing Design & Product Development', ar: 'تصميم الملابس وتطوير المنتج' },
      consulting: { en: 'Clothing Design & Product Development', ar: 'تصميم الملابس وتطوير المنتج' },
      'digital-marketing': { en: 'Branding & Visual Identity', ar: 'الهوية البصرية والبراند' },
      engineering: { en: 'Clothing Design & Product Development', ar: 'تصميم الملابس وتطوير المنتج' }
    };
    if (apparelTitles[slug]) {
      return apparelTitles[slug]![locale];
    }
  }

  const roleShort: Record<string, { en: string; ar: string }> = {
    manufacturing: { en: 'Manufacturing', ar: 'التصنيع' },
    'raw-materials': { en: 'Materials sourcing', ar: 'توريد المواد' },
    'packaging-and-printing': { en: 'Packaging & print', ar: 'التغليف والطباعة' },
    'software-development': { en: 'Software build', ar: 'بناء البرمجيات' },
    'digital-marketing': { en: 'Launch marketing', ar: 'تسويق الإطلاق' },
    'ui-ux-design': { en: 'Product / brand design', ar: 'تصميم المنتج أو البراند' },
    construction: { en: 'Fit-out / construction', ar: 'التشطيب أو الإنشاء' },
    equipment: { en: 'Equipment supply', ar: 'توريد المعدات' },
    logistics: { en: 'Logistics & fulfillment', ar: 'اللوجستيات والتنفيذ' },
    consulting: { en: 'Advisory support', ar: 'دعم استشاري' },
    suppliers: { en: 'Finished-goods wholesale', ar: 'تجارة جملة للمنتج النهائي' },
    'professional-services': { en: 'Specialized professional help', ar: 'خدمة مهنية متخصصة' }
  };
  const short = roleShort[slug]?.[locale] ?? categoryLabels[slug]?.[locale]
    ?? (locale === 'ar' ? 'احتياج تشغيلي' : 'Operational need');
  const focusBit = clip(focus, 100);
  return clip(`${short}${focusBit ? `${locale === 'ar' ? ' — ' : ' for '}${focusBit}` : ''}`, 160);
}

const digitalFamily = new Set([
  'software-development',
  'ui-ux-design',
  'digital-marketing',
  'technology'
]);

const physicalFamily = new Set([
  'manufacturing',
  'apparel-manufacturing',
  'food-processing',
  'packaging-and-printing',
  'raw-materials',
  'equipment',
  'commercial-kitchen-equipment',
  'medical-equipment',
  'suppliers',
  'agriculture-supply'
]);

/**
 * Drop incoherent secondary categories when the brief is clearly digital or clearly physical.
 * Example: software company briefs must not invent manufacturing / wholesale packs.
 */
function filterCoherentCategories(
  ranked: Array<{ slug: string; label: string; hits: number }>,
  corpus: string
): Array<{ slug: string; label: string; hits: number }> {
  if (ranked.length === 0) {
    return ranked;
  }

  const normalized = corpus.toLowerCase();
  const wantsManufacture = /\bmanufactur|\bfactory|\bإنتاج|\bمصنع|\bprivate label\b/.test(normalized)
    && !/\bhire builders|\bhire providers|\bnot sure\b/.test(normalized);
  const primary = ranked[0]!;
  const primaryDigital = digitalFamily.has(primary.slug);
  const primaryPhysical = physicalFamily.has(primary.slug);
  const strongSoftware = /\bsoftware\b|\bsaas\b|\bmarketplace\b|\bweb app\b|\bmobile app\b|\bتطبيق\b|\bسوفتوير\b/.test(normalized);

  const primaryHits = Math.max(1, primary.hits);
  return ranked.filter((entry, index) => {
    if (index === 0) {
      return true;
    }
    // Relative gate: drop weak secondaries (mirrors python MIN_RELATIVE idea).
    if (entry.hits < 2 && entry.hits / primaryHits < 0.45) {
      return false;
    }
    if ((primaryDigital || strongSoftware) && physicalFamily.has(entry.slug) && !wantsManufacture) {
      return false;
    }
    if (primaryPhysical && digitalFamily.has(entry.slug) && !strongSoftware) {
      return false;
    }
    if (entry.slug === 'suppliers' && !hasWholesaleDistributionIntent(corpus)) {
      return false;
    }
    if (entry.slug === 'professional-services' && !hasSpecificProfessionalService(corpus)) {
      return false;
    }
    return true;
  });
}

function buildApparelRequirementPack(input: {
  focus: string;
  locale: 'en' | 'ar';
  corpus: string;
  brief: ParsedBrief;
}): SuggestedProjectRequirement[] {
  const { focus, locale, corpus, brief } = input;
  const beginner = isBeginnerContext(corpus);
  const packaging = hasStrongPackagingSignal(corpus);
  const hasDesign = /design|sample|collection|موضة|تصميم|كوليكشن/.test(scoringCorpus(corpus))
    || Boolean(brief.product);
  const hasFabricDetail = Boolean(brief.materials?.trim())
    || /fabric|gsm|cotton|قماش|قطن/.test(scoringCorpus(corpus));
  const hasQty = Boolean(brief.quantity?.trim())
    || /\b\d[\d,]*/.test(corpus);

  const needs: SuggestedProjectRequirement[] = [];

  needs.push({
    title: composeNeedTitle({ slug: 'fashion-product-development', focus, locale, apparel: true }),
    description: clip(
      locale === 'ar'
        ? `تحديد تصميم المجموعة الأولى ومواصفات القطع قبل التصنيع — خاصة أن المشروع في مرحلة البداية.`
        : `Define the first collection’s designs and garment specs before manufacturing — especially important for a first launch.`
    ),
    categorySlug: 'fashion-product-development',
    priority: beginner || !hasDesign ? 'critical' : 'high',
    origin: 'ai_inferred',
    confidence: hasDesign ? 70 : 55,
    requiredness: 'required',
    missingInformation: hasDesign
      ? ''
      : (locale === 'ar'
        ? 'لا توجد تصميمات أو مواصفات قطع مؤكدة بعد.'
        : 'No confirmed designs or garment specifications yet.'),
    reason: clip(
      locale === 'ar'
        ? `المشتري يريد إطلاق مجموعة ملابس${beginner ? ' وهو مبتدئ' : ''}. بدون تصميم ومواصفات لا يمكن توريد خامات أو تصنيع بدقة.`
        : `Buyer wants to launch a clothing collection${beginner ? ' as a beginner' : ''}. Without design/specs, fabric sourcing and manufacturing cannot be scoped honestly.`
    ),
    dependsOnIndexes: []
  });

  needs.push({
    title: composeNeedTitle({ slug: 'raw-materials', focus, locale, apparel: true }),
    description: clip(
      locale === 'ar'
        ? `تأمين الأقمشة والخامات المناسبة للمجموعة بعد وضوح التصميم والمواصفات.`
        : `Source fabrics and materials for the collection once design direction and specs are clearer.`
    ),
    categorySlug: 'raw-materials',
    priority: 'high',
    origin: 'ai_inferred',
    confidence: hasFabricDetail ? 75 : 50,
    requiredness: 'required',
    missingInformation: hasFabricDetail
      ? ''
      : (locale === 'ar'
        ? 'نوع القماش والوزن والمورد المفضل غير مؤكدين.'
        : 'Fabric type, weight/GSM, and preferred material approach are not confirmed.'),
    reason: clip(
      locale === 'ar'
        ? `مشروع ملابس يحتاج خامات/أقمشة كاحتياج مستقل عن المصنع — وليس فئة «موردين» عامة.`
        : `An apparel launch needs fabric/materials as its own need — not a generic “Suppliers” category.`
    ),
    dependsOnIndexes: [0]
  });

  needs.push({
    title: composeNeedTitle({ slug: 'apparel-manufacturing', focus, locale, apparel: true }),
    description: clip(
      locale === 'ar'
        ? `تصنيع/خياطة المجموعة عبر ورشة أو مصنع مناسب بعد اعتماد العينات والمواصفات.`
        : `Cut-and-sew / garment production through a suitable workshop or factory after samples and specs are agreed.`
    ),
    categorySlug: 'apparel-manufacturing',
    priority: 'critical',
    origin: 'ai_inferred',
    confidence: 80,
    requiredness: 'required',
    missingInformation: hasQty
      ? ''
      : (locale === 'ar'
        ? 'كمية الإنتاج الأولى / MOQ غير محددة.'
        : 'First-run quantity / MOQ is not specified.'),
    reason: clip(
      locale === 'ar'
        ? `إطلاق براند ملابس يتطلب تصنيع ملابس كاحتياج أساسي منفصل عن توريد الخامات.`
        : `Launching a clothing brand requires apparel manufacturing as a core need, separate from fabric sourcing.`
    ),
    dependsOnIndexes: [0, 1]
  });

  needs.push({
    title: composeNeedTitle({ slug: 'digital-marketing', focus, locale, apparel: true }),
    description: clip(
      locale === 'ar'
        ? `بناء هوية بصرية بسيطة واسم/مظهر البراند قبل الإطلاق التسويقي.`
        : `Build a simple brand identity (name/look) before go-to-market spend.`
    ),
    categorySlug: 'digital-marketing',
    priority: 'medium',
    origin: 'ai_inferred',
    confidence: 55,
    requiredness: 'recommended',
    missingInformation: locale === 'ar'
      ? 'اتجاه الهوية البصرية غير مؤكد بعد.'
      : 'Brand visual direction is not confirmed yet.',
    reason: clip(
      locale === 'ar'
        ? `براند جديد يستفيد من هوية واضحة، لكنها قد تسير بالتوازي مع التصميم ولا تُعامل كمانع للتصنيع.`
        : `A new brand benefits from clear identity; this can run in parallel with design and is not a hard manufacturing blocker.`
    ),
    dependsOnIndexes: []
  });

  if (packaging) {
    needs.push({
      title: composeNeedTitle({ slug: 'packaging-and-printing', focus, locale, apparel: true }),
      description: clip(
        locale === 'ar'
          ? `ليبلات/تغليف مذكورة في سياق المشروع — احتياج اختياري حتى تتضح الكمية والتصميم.`
          : `Labels/packaging were mentioned in context — keep optional until quantity and design are clearer.`
      ),
      categorySlug: 'packaging-and-printing',
      priority: 'optional',
      origin: 'ai_inferred',
      confidence: 50,
      requiredness: 'optional',
      missingInformation: locale === 'ar'
        ? 'مواصفات الليبل والتغليف غير مكتملة.'
        : 'Label and packaging specs are incomplete.',
      reason: clip(
        locale === 'ar'
          ? `الموجز أشار لتغليف/طباعة؛ لا نجعلها إلزامية تلقائيًا لمجرد وجود كلمة عامة.`
          : `Brief signals packaging/print; do not auto-mandate it from a generic keyword alone.`
      ),
      dependsOnIndexes: [0]
    });
  }

  return needs;
}

function buildHospitalityRequirementPack(input: {
  focus: string;
  locale: 'en' | 'ar';
  corpus: string;
  brief: ParsedBrief;
}): SuggestedProjectRequirement[] {
  const { focus, locale, corpus } = input;
  const normalized = scoringCorpus(corpus);
  const needsEquipment = /espresso|grinder|kitchen equipment|commercial kitchen|oven|dishwasher|معدات مطبخ|coffee machine/.test(normalized);
  const needsSuppliers = /food supplier|beverage|linen|pastries|food distribution|shared suppliers|identical skus/.test(normalized);
  const needsSoftware = /booking|pos|pms|reservation|membership|storefront|software|نظام حجز/.test(normalized);
  const needsMaintenance = /maintenance|cleaning|housekeeping|صيانة/.test(normalized);
  const multiBranch = /branch|branches|chain|multiple|ثلاثة|فروع/.test(normalized);

  const needs: SuggestedProjectRequirement[] = [];

  needs.push({
    title: locale === 'ar' ? 'تشطيب ضيافة / مطبخ' : 'Hospitality fit-out',
    description: clip(
      locale === 'ar'
        ? `تشطيب المساحة والضيافة لمشروع «${focus}» قبل التجهيز والتشغيل.`
        : `Fit out the hospitality space for “${focus}” before equipment install and opening.`
    ),
    categorySlug: 'hospitality-fit-out',
    priority: 'critical',
    origin: 'ai_inferred',
    confidence: 78,
    requiredness: 'required',
    missingInformation: /sqm|m2|متر|rooms|seats/.test(normalized)
      ? ''
      : (locale === 'ar' ? 'مساحة الوحدة وتخطيطها غير مكتملين.' : 'Unit size / layout is incomplete.'),
    reason: clip(
      locale === 'ar'
        ? 'مشاريع المقاهي/المطاعم/الفنادق تحتاج تشطيب ضيافة كاحتياج مستقل.'
        : 'Cafe/restaurant/hotel launches need hospitality fit-out as its own sourcing need.'
    ),
    dependsOnIndexes: []
  });

  needs.push({
    title: locale === 'ar' ? 'معدات مطبخ تجاري' : 'Commercial kitchen equipment',
    description: clip(
      locale === 'ar'
        ? `توريد معدات المطبخ/البار المناسبة لـ «${focus}».`
        : `Supply the commercial kitchen / bar equipment required for “${focus}”.`
    ),
    categorySlug: 'commercial-kitchen-equipment',
    priority: needsEquipment || multiBranch ? 'critical' : 'high',
    origin: 'ai_inferred',
    confidence: needsEquipment ? 82 : 60,
    requiredness: 'required',
    missingInformation: needsEquipment
      ? ''
      : (locale === 'ar' ? 'قائمة المعدات غير مؤكدة.' : 'Equipment list is not confirmed yet.'),
    reason: clip(
      locale === 'ar'
        ? 'التشغيل الضيافي يحتاج معدات مطبخ/قهوة منفصلة عن التشطيب.'
        : 'Hospitality operations need kitchen/coffee equipment separate from fit-out.'
    ),
    dependsOnIndexes: [0]
  });

  if (needsSuppliers || multiBranch) {
    needs.push({
      title: locale === 'ar' ? 'توريد أغذية ومستلزمات' : 'Food & hospitality supplies',
      description: clip(
        locale === 'ar'
          ? `ترتيبات توريد أغذية/مستلزمات متكررة لـ «${focus}».`
          : `Recurring food / hospitality supply arrangements for “${focus}”.`
      ),
      categorySlug: 'suppliers',
      priority: 'high',
      origin: 'ai_inferred',
      confidence: 70,
      requiredness: 'recommended',
      missingInformation: locale === 'ar' ? 'SKU والحجم الأسبوعي غير مؤكدين.' : 'SKUs and weekly volumes are not confirmed.',
      reason: clip(
        locale === 'ar'
          ? 'سلاسل/فروع الضيافة تحتاج موردين ثابتين للمنتجات النهائية أو المستلزمات.'
          : 'Hospitality branches need reliable finished-goods / consumable suppliers.'
      ),
      dependsOnIndexes: []
    });
  }

  if (needsSoftware) {
    needs.push({
      title: locale === 'ar' ? 'نظام حجز / نقاط بيع' : 'Booking / POS software',
      description: clip(
        locale === 'ar'
          ? `برمجيات الحجز أو نقاط البيع لـ «${focus}».`
          : `Booking or POS software for “${focus}”.`
      ),
      categorySlug: 'software-development',
      priority: 'medium',
      origin: 'ai_inferred',
      confidence: 65,
      requiredness: 'recommended',
      missingInformation: locale === 'ar' ? 'متطلبات النظام غير مكتملة.' : 'System requirements are incomplete.',
      reason: clip(
        locale === 'ar'
          ? 'الموجز أشار لنظام حجز/تشغيل رقمي كاحتياج مستقل.'
          : 'Brief signals a booking/ops software need as its own opportunity.'
      ),
      dependsOnIndexes: []
    });
  }

  if (needsMaintenance) {
    needs.push({
      title: locale === 'ar' ? 'صيانة وتشغيل' : 'Maintenance & housekeeping ops',
      description: clip(
        locale === 'ar'
          ? `صيانة وتنظيف وتشغيل مستمر لـ «${focus}».`
          : `Ongoing maintenance / housekeeping operations for “${focus}”.`
      ),
      categorySlug: 'maintenance',
      priority: 'medium',
      origin: 'ai_inferred',
      confidence: 60,
      requiredness: 'optional',
      missingInformation: '',
      reason: clip(
        locale === 'ar'
          ? 'الافتتاح يحتاج خطة صيانة/تنظيف منفصلة عن التوريد.'
          : 'Opening needs maintenance/cleaning as a separate operational need.'
      ),
      dependsOnIndexes: []
    });
  }

  return needs;
}

function buildGenericRequirementPack(input: {
  ranked: Array<{ slug: string; label: string; hits: number }>;
  focus: string;
  locale: 'en' | 'ar';
  corpus: string;
}): SuggestedProjectRequirement[] {
  const { ranked, focus, locale, corpus } = input;
  const apparel = isApparelContext(corpus);
  const capped = ranked.slice(0, 4);
  return capped.map((entry, index) => {
    const role = getCategorySourcingRole(entry.slug);
    const requiredness =
      index === 0 ? 'required' as const
        : index === 1 ? 'recommended' as const
          : 'optional' as const;
    return {
      title: composeNeedTitle({ slug: entry.slug, focus, locale, apparel }),
      description: clip(
        locale === 'ar'
          ? `احتياج لمشروع «${focus}»: مزودون في مجال ${categoryLabels[entry.slug]?.ar ?? role}.`
          : `Need for “${focus}”: providers who ${role.toLowerCase()}.`
      ),
      categorySlug: entry.slug,
      priority:
        index === 0 ? 'critical' as const
          : index === 1 ? 'high' as const
            : index === 2 ? 'medium' as const
              : 'optional' as const,
      origin: 'ai_inferred' as const,
      confidence: Math.max(40, 92 - index * 14),
      requiredness,
      missingInformation: '',
      reason: clip(
        locale === 'ar'
          ? `وصف المشروع «${focus}» يشير إلى احتياج في مجال ${categoryLabels[entry.slug]?.ar ?? entry.label}.`
          : `The description of “${focus}” indicates a need in ${entry.label}.`
      ),
      dependsOnIndexes: index > 0 && requiredness === 'required' ? [0] : []
    };
  });
}

function hasSignal(text: string, patterns: RegExp[]): boolean {
  return patterns.some((pattern) => pattern.test(text));
}

export function buildDeterministicProjectAnalysis(input: ProjectAnalysisInput): DeterministicProjectAnalysis {
  const locale = input.locale === 'ar' ? 'ar' : 'en';
  const items: ProjectAnalysisItemDraft[] = [];
  const brief = parseBrief(input.objective);
  const corpus = [
    input.name,
    input.objective,
    input.budget,
    input.deadline,
    ...(input.attachedDraftObjectives ?? [])
  ].join('\n');

  items.push({
    kind: 'confirmed',
    content: clip(
      locale === 'ar'
        ? `تم تأكيد عنوان المشروع: ${input.name.trim()}`
        : `Project title confirmed: ${input.name.trim()}`
    ),
    decision: 'accepted'
  });

  if (brief.idea || brief.raw) {
    items.push({
      kind: 'confirmed',
      content: clip(`Buyer need captured: ${brief.idea || brief.raw}`),
      decision: 'accepted'
    });
  }

  if (brief.product) {
    items.push({
      kind: 'confirmed',
      content: clip(`Product / service to source: ${brief.product}`),
      decision: 'accepted'
    });
  }

  if (brief.quantity) {
    items.push({
      kind: 'confirmed',
      content: clip(`Quantity / scope stated: ${brief.quantity}`),
      decision: 'accepted'
    });
  } else if (!hasSignal(corpus, [/\b\d[\d,]*(?:\s*(?:units?|pcs|pieces|kg|tons?|meters?|users?|licenses?|sites?))?\b/i])) {
    items.push({
      kind: 'missing',
      content: 'Quantity, scope, MOQ, or capacity target is missing. Providers cannot size a proposal without a volume or scope target.',
      decision: 'pending'
    });
    items.push({
      kind: 'question',
      content: 'What quantity, capacity, or first-phase scope should matched providers quote against?',
      decision: 'pending'
    });
  }

  if (brief.location) {
    items.push({
      kind: 'confirmed',
      content: clip(`Location preference stated: ${brief.location}`),
      decision: 'accepted'
    });
  } else {
    items.push({
      kind: 'missing',
      content: 'Preferred work, supply, or delivery location is missing.',
      decision: 'pending'
    });
    items.push({
      kind: 'question',
      content: 'Where should the work happen, and where should delivery or handover take place?',
      decision: 'pending'
    });
  }

  if (brief.materials) {
    items.push({
      kind: 'confirmed',
      content: clip(`Materials / technical specs stated: ${brief.materials}`),
      decision: 'accepted'
    });
  } else {
    items.push({
      kind: 'missing',
      content: 'Technical specifications, features, materials, or acceptance criteria are thin or missing.',
      decision: 'pending'
    });
    items.push({
      kind: 'question',
      content: 'What technical specs, materials, features, or acceptance criteria must providers meet?',
      decision: 'pending'
    });
  }

  if (brief.quality) {
    items.push({
      kind: 'confirmed',
      content: clip(`Quality / certification notes stated: ${brief.quality}`),
      decision: 'accepted'
    });
  } else if (!hasSignal(corpus, [/sample/i, /certif/i, /iso\b/i, /qc\b/i, /quality/i, /acceptance/i, /sla\b/i])) {
    items.push({
      kind: 'missing',
      content: 'Quality standards, acceptance tests, samples, or certifications are not specified.',
      decision: 'pending'
    });
    items.push({
      kind: 'question',
      content: 'Do you need samples, site visits, acceptance tests, SLAs, or any certifications before kickoff or scale-up?',
      decision: 'pending'
    });
  }

  if (input.budget.trim()) {
    items.push({
      kind: 'confirmed',
      content: clip(`Budget note provided: ${input.budget.trim()}`),
      decision: 'accepted'
    });
  } else {
    items.push({
      kind: 'missing',
      content: 'Budget range is missing.',
      decision: 'pending'
    });
    items.push({
      kind: 'question',
      content: 'What budget range should providers use when preparing proposals?',
      decision: 'pending'
    });
  }

  if (input.deadline.trim()) {
    items.push({
      kind: 'confirmed',
      content: clip(`Timeline note provided: ${input.deadline.trim()}`),
      decision: 'accepted'
    });
  } else {
    items.push({
      kind: 'missing',
      content: 'Timeline or deadline is missing.',
      decision: 'pending'
    });
    items.push({
      kind: 'question',
      content: 'When do you need samples, production start, or final delivery?',
      decision: 'pending'
    });
  }

  const rankedCategories = filterCoherentCategories(scoreCategories(corpus), corpus);
  const focus = brief.product || brief.idea || input.name.trim() || 'this project';
  const broadLaunch = /clothing brand|apparel brand|fashion brand|private label|hotel opening|open(?:ing)? (?:a |an )?(?:new )?(?:boutique )?(?:hotel|cafe|restaurant|coffee shop)|multi-vendor|براند ملابس|علامه ملابس|علامة ملابس|افتتاح (?:فندق|مطعم|كافيه|مقهى)/i
    .test(`${input.name}\n${brief.idea}\n${brief.product}`);
  const multipleProducts = brief.product.split(/[,،;؛\n]/).filter((part) => part.trim()).length >= 3;
  const focused = brief.product && !broadLaunch && !multipleProducts
    ? classifyFocusedProduct(brief.product)
    : null;
  const apparel = !focused && isApparelContext(corpus);
  const hospitality = !focused && !apparel && isHospitalityContext(corpus);
  const suggestedRequirements: SuggestedProjectRequirement[] = focused
    ? [{
        title: clip(brief.product, 160),
        description: clip([
          brief.product,
          brief.quantity ? `${locale === 'ar' ? 'الكمية أو نطاق العمل' : 'Quantity / scope'}: ${brief.quantity}` : '',
          brief.location ? `${locale === 'ar' ? 'الموقع' : 'Location'}: ${brief.location}` : '',
          brief.materials ? `${locale === 'ar' ? 'المواصفات' : 'Specifications'}: ${brief.materials}` : ''
        ].filter(Boolean).join('\n'), 2000),
        categorySlug: focused.slug,
        priority: 'critical',
        origin: 'customer_provided',
        confidence: 85,
        requiredness: 'required',
        missingInformation: '',
        reason: locale === 'ar'
          ? `التصنيف المقترح «${focused.ar}» مبني على المنتج أو الخدمة التي حددتها.`
          : `The suggested category “${focused.en}” is based on the product or service you specified.`,
        dependsOnIndexes: []
      }]
    : apparel
    ? buildApparelRequirementPack({ focus, locale, corpus, brief })
    : hospitality
      ? buildHospitalityRequirementPack({ focus, locale, corpus, brief })
      : buildGenericRequirementPack({ ranked: rankedCategories, focus, locale, corpus });

  // Overall project matching hint prefers apparel manufacturing for apparel packs; otherwise first need.
  const suggestedCategorySlug = focused
    ? focused.slug
    : apparel
    ? (suggestedRequirements.find((row) => row.categorySlug === 'apparel-manufacturing')?.categorySlug
      ?? suggestedRequirements.find((row) => row.categorySlug === 'manufacturing')?.categorySlug
      ?? suggestedRequirements[0]?.categorySlug
      ?? null)
    : hospitality
      ? (suggestedRequirements.find((row) => row.categorySlug === 'hospitality-fit-out')?.categorySlug
        ?? suggestedRequirements.find((row) => row.categorySlug === 'commercial-kitchen-equipment')?.categorySlug
        ?? suggestedRequirements[0]?.categorySlug
        ?? null)
      : (suggestedRequirements[0]?.categorySlug
        ?? rankedCategories[0]?.slug
        ?? null);

  // Optional/recommended pack summary for buyers who still use analysis-item review.
  // Concrete needs live on project_requirements (buyer_decision) — do not duplicate Accept/Reject here.
  if (suggestedRequirements.length > 0) {
    const recommended = suggestedRequirements.filter(
      (need) => need.requiredness === 'recommended' || need.requiredness === 'optional' || need.requiredness === 'conditional'
    );
    for (const need of recommended) {
      items.push({
        kind: 'suggested',
        content: clip(
          `${need.title}: ${need.reason}${need.missingInformation ? ` Missing: ${need.missingInformation}` : ''}`
        ),
        decision: 'pending'
      });
    }
  }

  if (suggestedRequirements.length === 0) {
    items.push({
      kind: 'question',
      content: locale === 'ar'
        ? 'ما الاحتياج التشغيلي الأساسي الذي تريد بلينكيرا أن تساعد في توريده؟'
        : 'What is the primary operational need Blinkera should help you source?',
      decision: 'pending'
    });
  }

  // Internal ops guidance — risk/notice, never a customer Accept/Reject business need.
  items.push({
    kind: 'risk',
    content: clipMultiline(
      `[ops-internal] ${buildOpsPublicBriefGuidance({
        product: brief.product,
        quantity: brief.quantity,
        location: brief.location,
        materials: brief.materials,
        quality: brief.quality,
        budget: input.budget,
        deadline: input.deadline
      })}`
    ),
    decision: 'accepted'
  });

  if ((input.attachedDraftObjectives?.length ?? 0) === 0) {
    items.push({
      kind: 'risk',
      content: '[ops-internal] No structured request draft is attached. Ops may need to tighten public opportunity text before publish.',
      decision: 'accepted'
    });
  }

  if (!suggestedCategorySlug) {
    items.push({
      kind: 'risk',
      content: '[ops-internal] Without a category slug on requirements, provider matching cannot run accurately.',
      decision: 'accepted'
    });
  }

  // Business-information completeness — NOT “analysis finished”.
  const businessSignals = [
    Boolean((brief.product || brief.idea || focus).trim().length >= 8),
    Boolean(brief.quantity || hasSignal(corpus, [/\b\d[\d,]*(?:\s*(?:units?|pcs|pieces))?/i])),
    Boolean(brief.location || /cairo|egypt|الرياض|دبي|القاهرة|مصر/i.test(corpus)),
    Boolean(brief.materials?.trim() || brief.quality?.trim()),
    Boolean(input.budget.trim() && !/^not provided$/i.test(input.budget.trim())),
    Boolean(input.deadline.trim() && !/^flexible$/i.test(input.deadline.trim())),
    suggestedRequirements.every((row) => !row.missingInformation?.trim())
  ];
  // Apparel beginners without designs/qty/fabric should not hit 100%.
  if (apparel) {
    businessSignals.push(
      !isBeginnerContext(corpus) || Boolean(brief.product && brief.materials)
    );
  }
  const completenessScore = Math.min(
    95,
    Math.round((businessSignals.filter(Boolean).length / businessSignals.length) * 100)
  );

  return {
    adapter: 'deterministic_dev',
    summary: clip(
      locale === 'ar'
        ? `تحليل منظم لمشروع الأعمال (مُعلَّم deterministic_dev — وليس نموذج ذكاء اصطناعي حي). اقترح احتياجات تشغيلية محددة للمراجعة — اكتمال التحليل لا يعني جاهزية التوريد أو النشر.`
        : `Structured business-project analysis (labeled deterministic_dev — not a live AI model). Proposed specific operational needs for review — analysis completion does not mean sourcing or publish readiness.`
    ),
    suggestedCategorySlug,
    completenessScore,
    analysisComplete: true,
    items,
    suggestedRequirements
  };
}
