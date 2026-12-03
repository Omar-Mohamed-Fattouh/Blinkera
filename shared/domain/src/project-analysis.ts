import { categoryCatalog, getCategorySourcingRole } from './categories';

export const analysisAdapters = ['deterministic_dev', 'openai', 'python_nlp'] as const;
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
};

export type DeterministicProjectAnalysis = {
  adapter: 'deterministic_dev';
  summary: string;
  suggestedCategorySlug: string | null;
  completenessScore: number;
  items: ProjectAnalysisItemDraft[];
  /** Multi-category needs inside one Business Project. Ops reviews before publish. */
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

/**
 * Reformat packed legacy ops-brief strings (product=…; volume=…) into readable lines.
 * Returns null when the content is not that legacy shape.
 */
export function presentAnalysisItemContent(content: string): string {
  const trimmed = content.trim();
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
  { key: 'idea', pattern: /business idea:\s*([\s\S]*?)(?=\n\s*(?:product or service|key objectives|quantity|preferred location|materials|quality|additional requirements):|$)/i },
  { key: 'product', pattern: /(?:product or service|key objectives):\s*([\s\S]*?)(?=\n\s*(?:quantity|preferred location|materials|quality|additional requirements):|$)/i },
  { key: 'quantity', pattern: /quantity\s*\/\s*scope:\s*([\s\S]*?)(?=\n\s*(?:preferred location|materials|quality|additional requirements):|$)/i },
  { key: 'location', pattern: /preferred location:\s*([\s\S]*?)(?=\n\s*(?:materials|quality|additional requirements):|$)/i },
  { key: 'materials', pattern: /materials\s*\/\s*specifications:\s*([\s\S]*?)(?=\n\s*(?:quality|additional requirements):|$)/i },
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
    'apparel', 'clothing', 'garment', 't-shirt', 'fabric', 'textile', 'footwear',
    'cut and sew', 'batch production', 'contract manufacturing', 'مصنع', 'تصنيع'
  ],
  'packaging-and-printing': [
    'packaging', 'printing', 'carton', 'label', 'box', 'print', 'corrugated', 'flexo', 'offset',
    'تغليف', 'طباعة'
  ],
  'raw-materials': [
    'raw material', 'resin', 'steel coil', 'polymer', 'ingredient supply', 'commodity supply',
    'مواد خام', 'خامات'
  ],
  logistics: [
    'logistics', 'freight', 'shipping', 'warehouse', 'fulfillment', 'courier', 'delivery fleet',
    'شحن', 'تخزين', 'لوجست'
  ],
  technology: [
    'hardware', 'iot', 'electronics', 'device', 'sensor', 'embedded', 'electrical', 'electricity',
    'power system', 'generator', 'transformer', 'wiring', 'solar', 'pos', 'kitchen display'
  ],
  'software-development': [
    'software', 'saas', 'mobile app', 'web app', 'api', 'platform development', 'erp',
    'backend', 'frontend', 'devops', 'mobile development', 'custom software', 'booking platform',
    'booking app', 'appointment', 'startup', 'hotel pms', 'property management', 'reservation system',
    'pos software', 'membership app', 'membership system', 'stadium ticketing', 'ecommerce',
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
  construction: [
    'construction', 'fit-out', 'renovation', 'civil works', 'building contractor',
    'cafe fit-out', 'hotel renovation', 'stadium', 'arena', 'clubhouse', 'pitch',
    'restaurant interior', 'تشطيب', 'فندق', 'كافيه', 'ملعب', 'نادي'
  ],
  engineering: [
    'engineering', 'mechanical design', 'industrial design', 'cad', 'prototype engineering',
    'electrical engineering', 'automation', 'industrial automation', 'hvac', 'kitchen engineering'
  ],
  equipment: [
    'equipment', 'machinery', 'machine supply', 'cnc', 'industrial oven', 'machine tools',
    'production equipment', 'factory machines', 'compressor', 'motor', 'espresso machine',
    'commercial kitchen', 'gym equipment', 'floodlights', 'turf', 'معدات'
  ],
  maintenance: [
    'maintenance', 'repair service', 'facility maintenance', 'after-sales service',
    'electrical maintenance', 'facility electrical', 'housekeeping ops'
  ],
  accounting: ['accounting', 'bookkeeping', 'tax filing', 'audit firm'],
  'legal-services': ['legal', 'lawyer', 'contract review', 'compliance counsel', 'licensing'],
  consulting: [
    'consulting', 'strategy advisory', 'business advisor', 'franchise consulting',
    'hospitality consulting', 'fnb consulting'
  ],
  recruitment: ['recruitment', 'hiring', 'staffing', 'talent search', 'chefs', 'hotel staff'],
  'professional-services': ['professional service', 'agency retainer', 'managed service'],
  suppliers: [
    'supplier', 'wholesale supplier', 'distributor', 'vendor sourcing',
    'food supplier', 'beverage supplier', 'linen supplier', 'kit supplier', 'توريد'
  ]
};

function scoreCategories(text: string): Array<{ slug: string; label: string; hits: number }> {
  const normalized = text.toLowerCase();
  const scored = categoryCatalog.map((category) => {
    const signals = categorySignals[category.slug] ?? [];
    const labelTokens = category.label.toLowerCase().split(/\s+/).filter((token) => token.length > 3);
    const hits = [...signals, ...labelTokens].reduce((count, signal) => (
      normalized.includes(signal) ? count + 1 : count
    ), 0);
    return { slug: category.slug, label: category.label, hits };
  });

  return scored
    .filter((entry) => entry.hits > 0)
    .sort((left, right) => right.hits - left.hits);
}

const digitalFamily = new Set([
  'software-development',
  'ui-ux-design',
  'digital-marketing',
  'technology'
]);

const physicalFamily = new Set([
  'manufacturing',
  'packaging-and-printing',
  'raw-materials',
  'equipment',
  'suppliers'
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

  return ranked.filter((entry, index) => {
    if (index === 0) {
      return true;
    }
    if ((primaryDigital || strongSoftware) && physicalFamily.has(entry.slug) && !wantsManufacture) {
      return false;
    }
    if (primaryPhysical && digitalFamily.has(entry.slug) && !strongSoftware) {
      return false;
    }
    return true;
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
  const suggestedCategorySlug = rankedCategories[0]?.slug ?? null;
  const focus = brief.product || brief.idea || input.name.trim() || 'this project';
  const suggestedRequirements: SuggestedProjectRequirement[] = rankedCategories.slice(0, 5).map((entry, index) => {
    const priority =
      index === 0 ? 'critical' as const
        : index === 1 ? 'high' as const
          : index === 2 ? 'medium' as const
            : 'optional' as const;
    const role = getCategorySourcingRole(entry.slug);
    return {
      // Keep titles short and category-led so locales can label the slug in UI
      // without embedding English role prose into marketplace listings.
      title: clip(entry.label, 160),
      description: clip(
        locale === 'ar'
          ? `لمشروع «${focus}»، بلينكيرا تقترح فرصة منفصلة حتى يتنافس المزوّدون في دور «${role}» دون خلط فئات أخرى.`
          : `For “${focus}”, Blinkera suggests a separate opportunity so providers who ${role.toLowerCase()} can compete without mixing other categories.`
      ),
      categorySlug: entry.slug,
      priority,
      origin: 'ai_inferred' as const,
      confidence: Math.max(35, 95 - index * 12),
      reason: clip(
        locale === 'ar'
          ? `إشارات الموجز طابقت ${entry.label} (${role}). على العمليات المراجعة والتوضيح إن لزم ثم نشر هذا الاحتياج وحده — دون خلط فئات.`
          : `Brief signals matched ${entry.label} (${role}). Ops should review, clarify if needed, then publish this need alone — never mix it with other categories.`
      )
    };
  });

  if (rankedCategories.length > 0) {
    const primary = rankedCategories[0];
    items.push({
      kind: 'suggested',
      content: clip(
        `Primary requirement category for provider matching: ${primary.label} (${primary.slug}). Ops can publish a separate opportunity per approved requirement.`
      ),
      decision: 'pending'
    });

    for (const secondary of rankedCategories.slice(1, 3)) {
      items.push({
        kind: 'suggested',
        content: clip(`Additional requirement candidate: ${secondary.label} (${secondary.slug}).`),
        decision: 'pending'
      });
    }
  } else {
    items.push({
      kind: 'question',
      content: 'Which provider categories should Blinkera use so relevant specialists see the right requirements?',
      decision: 'pending'
    });
  }

  items.push({
    kind: 'suggested',
    content: clipMultiline(
      buildOpsPublicBriefGuidance({
        product: brief.product,
        quantity: brief.quantity,
        location: brief.location,
        materials: brief.materials,
        quality: brief.quality,
        budget: input.budget,
        deadline: input.deadline
      })
    ),
    decision: 'pending'
  });

  if ((input.attachedDraftObjectives?.length ?? 0) === 0) {
    items.push({
      kind: 'risk',
      content: 'No structured request draft is attached. Category matching still works from the project brief, but ops may need to tighten the public opportunity text before publish.',
      decision: 'pending'
    });
  }

  if (!suggestedCategorySlug) {
    items.push({
      kind: 'risk',
      content: 'Without an approved category, publishing an opportunity cannot match providers accurately.',
      decision: 'pending'
    });
  }

  const requiredSignals = [
    Boolean(brief.product || brief.idea || brief.raw.length >= 40),
    Boolean(brief.quantity || hasSignal(corpus, [/\b\d[\d,]*/])),
    Boolean(brief.location),
    Boolean(brief.materials || brief.quality),
    Boolean(input.budget.trim()),
    Boolean(input.deadline.trim()),
    Boolean(suggestedCategorySlug)
  ];
  const completenessScore = Math.round((requiredSignals.filter(Boolean).length / requiredSignals.length) * 100);

  return {
    adapter: 'deterministic_dev',
    summary: clip(
      locale === 'ar'
        ? `تحليل منظم لمشروع الأعمال (مُعلَّم deterministic_dev — وليس نموذج ذكاء اصطناعي حي). استخرج احتياجات المشتري، واقترح متطلبات متعددة الفئات لمراجعة العمليات، ووضع فجوات قبل نشر فرص منفصلة.`
        : `Structured business-project analysis (labeled deterministic_dev — not a live AI model). Extracted buyer needs, proposed multi-category requirements for ops review, and flagged gaps before publishing separate opportunities.`
    ),
    suggestedCategorySlug,
    completenessScore,
    items,
    suggestedRequirements
  };
}
