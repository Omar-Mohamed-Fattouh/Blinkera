import {
  asList,
  asText,
  capacityFieldsFor,
  freshness,
  hasValue,
  type EcoData,
  type EcoEntityKey
} from './provider-ecosystem';
import { egyptCoverageMatch, isLocalEgyptArea } from './egypt-geography';
import { categoryLabels } from './project-category-focus';

export type IntelligenceRecord = {
  id: string;
  data: EcoData;
  attributes: EcoData;
  verificationStatus: string;
  flagged: boolean;
  updatedAt: string | null;
  meta?: Record<string, string | boolean | null>;
};

export type IntelligenceProfile = {
  organizationId: string;
  name: string;
  listingStatus: string;
  accountStatus: string;
  verificationStatus: string;
  records: Record<EcoEntityKey, IntelligenceRecord[]>;
  files: Array<{ id: string; entityType: string; entityId: string; mimeType: string }>;
  reviews: Array<{ id: string; rating: number }>;
  responseRate?: number | null;
};

export function profileSection(profile: IntelligenceProfile, key: EcoEntityKey): EcoData {
  return profile.records[key]?.[0]?.data ?? {};
}

export type QualityDimension = {
  key: string;
  en: string;
  ar: string;
  score: number;
  weight: number;
};

export type QualityRecommendation = {
  key: string;
  section: string;
  en: string;
  ar: string;
  severity: 'info' | 'warning';
};

const meaningful = (value: EcoData[string] | undefined, min = 20) => asText(value).trim().length >= min;
const ratio = (checks: Array<boolean | number>) => {
  if (!checks.length) return 0;
  return Math.round(100 * checks.reduce<number>((sum, c) => sum + (typeof c === 'number' ? c : c ? 1 : 0), 0) / checks.length);
};
const best = (values: number[]) => values.length ? Math.max(...values) : 0;

export function evaluateProviderQuality(profile: IntelligenceProfile, now = new Date()) {
  const identity = profileSection(profile, 'identity');
  const overview = profileSection(profile, 'overview');
  const spec = profileSection(profile, 'specializations');
  const capacityRecord = profile.records.capacity[0];
  const capacity = capacityRecord?.data ?? {};
  const availabilityRecord = profile.records.availability[0];
  const availability = availabilityRecord?.data ?? {};
  const commercial = profileSection(profile, 'commercial');
  const categories = [...asList(spec.primaryCategories), ...asList(spec.secondaryCategories)];
  const active = (key: EcoEntityKey) => (profile.records[key] ?? []).filter((r) => !r.flagged);
  const offerings = active('offerings');
  const capabilities = active('capabilities');
  const experience = active('experience');
  const portfolio = active('portfolio');
  const documents = active('documents');
  const filesFor = (type: string, id: string) => profile.files.filter((f) => f.entityType === type && f.entityId === id);
  const recommendations: QualityRecommendation[] = [];
  const add = (condition: boolean, key: string, section: string, en: string, ar: string, severity: 'info' | 'warning' = 'info') => {
    if (condition) recommendations.push({ key, section, en, ar, severity });
  };

  const individual = identity.entityKind === 'individual';
  const identityScore = ratio([
    hasValue(identity.displayName),
    hasValue(identity.providerTypeSlug),
    meaningful(identity.valueProposition, 15),
    hasValue(identity.hqCountry) && hasValue(identity.hqCity),
    hasValue(identity.serviceArea) || hasValue(identity.operatingCountries),
    hasValue(identity.languages),
    meaningful(overview.summary, 60),
    meaningful(overview.problemsSolved, 20),
    hasValue(overview.industries),
    individual || hasValue(identity.legalName)
  ]);

  const inconsistentOfferings = offerings.filter((o) => !categories.includes(asText(o.data.category)));
  const categoryScore = ratio([
    asList(spec.primaryCategories).length > 0,
    capabilities.length > 0,
    capabilities.some((c) => categories.includes(asText(c.data.category))),
    offerings.length === 0 ? categories.length > 0 : inconsistentOfferings.length === 0
  ]);

  const offeringScore = best(offerings.map((o) => ratio([
    meaningful(o.data.description, 40),
    hasValue(o.data.specifications) || hasValue(o.data.serviceDeliverables),
    hasValue(o.data.pricingModel),
    hasValue(o.data.leadTimeDays) || hasValue(o.data.deliveryTimeDays),
    o.data.kind === 'service' ? hasValue(o.data.minimumEngagement) || hasValue(o.data.serviceDeliverables) : hasValue(o.data.moq),
    hasValue(o.data.geographicAvailability)
  ])));

  const contextFields = capacityFieldsFor({
    providerType: asText(identity.providerTypeSlug) || null,
    secondaryTypes: asList(identity.secondaryTypes),
    categories
  });
  const attrs = capacityRecord?.attributes ?? {};
  const filledAttrs = contextFields.filter((f) => hasValue(attrs[f.key])).length;
  const capabilityScore = ratio([
    capabilities.length > 0,
    capabilities.some((c) => meaningful(c.data.description, 15)),
    filledAttrs >= Math.min(3, contextFields.length),
    hasValue(capacity.capacityAmount) && hasValue(capacity.capacityUnit)
  ]);

  const experienceScore = best(experience.map((e) => ratio([
    meaningful(e.data.description, 40),
    hasValue(e.data.scope),
    hasValue(e.data.scale) || hasValue(e.data.quantity),
    hasValue(e.data.outcomes) || hasValue(e.data.measurableResults),
    hasValue(e.data.startDate) || hasValue(e.data.completionDate),
    filesFor('experience', e.id).length > 0 || ['platform_verified', 'client_confirmed'].includes(e.verificationStatus)
  ])));

  const portfolioScore = best(portfolio.map((p) => ratio([
    meaningful(p.data.description, 40),
    filesFor('portfolio', p.id).length > 0 || hasValue(p.data.videoLinks),
    hasValue(p.data.outcomes) || hasValue(p.data.caseStudy),
    hasValue(p.data.capabilities)
  ])));

  const verifiedDocs = documents.filter((d) => d.verificationStatus === 'verified' || d.verificationStatus === 'requires_renewal');
  const verificationScore = profile.verificationStatus === 'verified' ? 100 :
    verifiedDocs.length ? 70 :
    ['submitted', 'under_review'].includes(profile.verificationStatus) ? 35 : 0;

  const freshScore = (record: IntelligenceRecord | undefined) => {
    switch (freshness(record?.updatedAt, now)) {
      case 'fresh': return 100;
      case 'aging': return 55;
      case 'stale': return 15;
      default: return 0;
    }
  };
  const capacityFreshness = hasValue(capacity.capacityAmount) ? freshScore(capacityRecord) : 0;
  const availabilityFreshness = hasValue(availability.status) ? freshScore(availabilityRecord) : 0;
  const commercialScore = ratio([
    hasValue(commercial.pricingMethod),
    hasValue(commercial.currencies),
    hasValue(commercial.paymentTerms),
    hasValue(commercial.preferredProjectSize) || hasValue(commercial.minimumValue),
    hasValue(commercial.leadTimeDays) || hasValue(capacity.leadTimeDays)
  ]);
  const invalidDocs = documents.filter((d) => ['expired', 'rejected', 'requires_renewal'].includes(d.verificationStatus));
  const documentScore = documents.length ? ratio(documents.map((d) => !invalidDocs.includes(d))) : 0;

  const inconsistencies: QualityRecommendation[] = [];
  const issue = (key: string, section: string, en: string, ar: string) =>
    inconsistencies.push({ key, section, en, ar, severity: 'warning' });

  if (inconsistentOfferings.length) {
    issue('offering-category', 'offerings',
      'Some offerings use categories that are not listed in your business categories.',
      'بعض المنتجات أو الخدمات تتبع تصنيفات غير مضافة إلى تصنيفات نشاطك.');
  }
  const year = Number(identity.yearEstablished);
  if (hasValue(identity.yearEstablished) && !individual) {
    // Companies may inherit earlier experience, so only flag clearly impossible work dates.
    const early = experience.filter((e) => hasValue(e.data.startDate) && Number(asText(e.data.startDate).slice(0, 4)) < year);
    if (early.length) {
      issue('experience-before-founding', 'experience',
        'Some work history starts before the year the business was established. Clarify this in the project description.',
        'بعض الأعمال السابقة بدأت قبل سنة تأسيس النشاط. وضّح ذلك في وصف المشروع.');
    }
  }
  if (availability.status === 'available' && asText(capacity.utilization) === '100') {
    issue('utilization', 'availability',
      'You are marked as available while your reported utilization is 100%.',
      'تم تحديد حالتك كمتاح بينما نسبة الاستخدام المسجلة هي 100%.');
  }
  if (hasValue(availability.currentCapacity) && hasValue(capacity.capacityAmount) &&
      Number(availability.currentCapacity) > Number(capacity.capacityAmount)) {
    issue('current-capacity', 'availability',
      'Current available capacity exceeds your stated total capacity.',
      'الطاقة المتاحة حاليًا تتجاوز إجمالي الطاقة المسجلة.');
  }
  const seen = new Set<string>();
  for (const o of offerings) {
    const key = asText(o.data.title).trim().toLowerCase();
    if (seen.has(key)) {
      issue('duplicate-offering', 'offerings', 'Two offerings have the same name.', 'يوجد منتجان أو خدمتان بالاسم نفسه.');
      break;
    }
    seen.add(key);
  }
  const flagged = (Object.keys(profile.records) as EcoEntityKey[]).some((key) => profile.records[key].some((r) => r.flagged));
  if (flagged) {
    issue('flagged', 'quality', 'Operations flagged some profile information for clarification.', 'طلب فريق العمليات توضيح بعض المعلومات في الملف.');
  }
  const consistencyScore = Math.max(0, 100 - inconsistencies.length * 25);

  const dimensions: QualityDimension[] = [
    { key: 'identity', en: 'Identity and overview', ar: 'الهوية والنبذة', score: identityScore, weight: 18 },
    { key: 'categories', en: 'Category accuracy', ar: 'دقة التصنيفات', score: categoryScore, weight: 12 },
    { key: 'offerings', en: 'Products and services', ar: 'المنتجات والخدمات', score: offeringScore, weight: 14 },
    { key: 'capabilities', en: 'Capabilities and capacity', ar: 'القدرات والطاقة', score: capabilityScore, weight: 14 },
    { key: 'experience', en: 'Experience evidence', ar: 'أدلة الخبرة', score: experienceScore, weight: 8 },
    { key: 'portfolio', en: 'Portfolio', ar: 'معرض الأعمال', score: portfolioScore, weight: 6 },
    { key: 'verification', en: 'Verification', ar: 'التحقق', score: verificationScore, weight: 7 },
    { key: 'capacityFreshness', en: 'Capacity freshness', ar: 'حداثة بيانات الطاقة', score: capacityFreshness, weight: 5 },
    { key: 'availabilityFreshness', en: 'Availability freshness', ar: 'حداثة بيانات التوفر', score: availabilityFreshness, weight: 5 },
    { key: 'commercial', en: 'Commercial clarity', ar: 'وضوح الشروط التجارية', score: commercialScore, weight: 5 },
    { key: 'consistency', en: 'Data consistency', ar: 'اتساق البيانات', score: consistencyScore, weight: 6 }
  ];
  if (documents.length) {
    dimensions.push({ key: 'documents', en: 'Document validity', ar: 'صلاحية المستندات', score: documentScore, weight: 4 });
  }

  // An entirely empty profile must not receive points for consistency.
  const started = hasValue(identity.providerTypeSlug) || hasValue(overview.summary) || offerings.length > 0;
  const totalWeight = dimensions.reduce((sum, d) => sum + d.weight, 0);
  const score = started ? Math.round(dimensions.reduce((sum, d) => sum + d.score * d.weight, 0) / totalWeight) : 0;

  add(!meaningful(overview.summary, 60), 'summary', 'overview',
    'Write a specific summary describing what you provide and which businesses you serve.',
    'اكتب ملخصًا محددًا يوضح ما تقدمه وأنواع الشركات التي تخدمها.');
  add(categories.length === 0, 'categories', 'specializations',
    'Choose at least one primary category so Blinkera can find relevant opportunities.',
    'اختر تصنيفًا رئيسيًا واحدًا على الأقل لتتمكن Blinkera من العثور على فرص مناسبة.');
  add(offerings.length === 0, 'offerings', 'offerings',
    'Add a product or service with its specifications and typical lead time.',
    'أضف منتجًا أو خدمة مع المواصفات ومدة التنفيذ المعتادة.');
  add(!hasValue(capacity.capacityAmount), 'capacity', 'capacity',
    ['manufacturer', 'workshop'].includes(asText(identity.providerTypeSlug))
      ? 'Your profile is missing monthly production capacity. Adding this information may help Blinkera evaluate your suitability for larger manufacturing opportunities.'
      : 'Add your operating capacity to help Blinkera assess whether you can handle an opportunity.',
    ['manufacturer', 'workshop'].includes(asText(identity.providerTypeSlug))
      ? 'ملفك لا يتضمن الطاقة الإنتاجية الشهرية. إضافة هذه المعلومة قد تساعد Blinkera على تقييم ملاءمتك لفرص التصنيع الأكبر.'
      : 'أضف طاقتك التشغيلية لمساعدة Blinkera على تقييم قدرتك على تنفيذ الفرص.');
  add(hasValue(capacity.capacityAmount) && capacityFreshness < 100, 'capacity-stale', 'capacity',
    'Review and confirm your capacity; it has not been updated in the last 30 days.',
    'راجع طاقتك التشغيلية وأكدها؛ لم يتم تحديثها خلال آخر 30 يومًا.', 'warning');
  add(!hasValue(availability.status) || availabilityFreshness < 100, 'availability', 'availability',
    'Update your current availability. Blinkera does not assume availability from an active account.',
    'حدّث حالة توفرك الحالية. لا تفترض Blinkera توفرك لمجرد أن الحساب نشط.');
  add(experience.length === 0 && portfolio.length === 0, 'evidence', 'portfolio',
    'Add a previous project or a work sample. New businesses can use samples or pilot work as evidence.',
    'أضف مشروعًا سابقًا أو عينة من أعمالك. يمكن للأنشطة الجديدة استخدام العينات أو الأعمال التجريبية.');
  add(invalidDocs.length > 0, 'documents', 'documents',
    'Some documents are expired, rejected, or due for renewal.',
    'بعض المستندات منتهية أو مرفوضة أو تحتاج إلى تجديد.', 'warning');
  add(commercialScore < 60, 'commercial', 'commercial',
    'Add your pricing method, preferred currencies, and payment terms to improve commercial matching.',
    'أضف طريقة التسعير والعملات المفضلة وشروط الدفع لتحسين المطابقة التجارية.');

  return { score, dimensions, recommendations: [...inconsistencies, ...recommendations], inconsistencies };
}

const stopWords = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'are', 'our', 'your', 'you', 'will',
  'have', 'has', 'into', 'need', 'needs', 'required', 'require', 'project', 'projects',
  'business', 'services', 'service', 'provide', 'provides', 'providing', 'company',
  'work', 'we', 'can', 'all', 'any', 'other', 'including', 'include', 'a', 'an', 'of', 'to',
  'in', 'on', 'is', 'it', 'as', 'by', 'or', 'be', 'at',
  'في', 'من', 'على', 'الى', 'إلى', 'عن', 'مع', 'هذا', 'هذه', 'التي', 'الذي', 'او', 'أو',
  'و', 'نحن', 'مشروع', 'مشاريع', 'خدمات', 'خدمة', 'شركة', 'مطلوب', 'نحتاج'
]);

const synonymGroups: string[][] = [
  ['egypt', 'مصر', 'eg'],
  ['cairo', 'القاهرة', 'القاهره'],
  ['giza', 'الجيزة', 'الجيزه'],
  ['alexandria', 'الاسكندرية', 'الإسكندرية'],
  ['saudi', 'السعودية', 'ksa', 'sa'],
  ['uae', 'الامارات', 'الإمارات', 'ae'],
  ['apparel', 'garment', 'garments', 'clothing', 'clothes', 'ملابس', 'الملابس'],
  ['cotton', 'قطن', 'القطن', 'قطني', 'قطنية'],
  ['fabric', 'fabrics', 'textile', 'textiles', 'قماش', 'اقمشة', 'أقمشة'],
  ['manufacturing', 'manufacture', 'manufacturer', 'production', 'تصنيع', 'التصنيع', 'انتاج', 'إنتاج'],
  ['software', 'برمجيات', 'البرمجيات', 'برنامج'],
  ['logistics', 'shipping', 'freight', 'شحن', 'الشحن', 'لوجستيات'],
  ['construction', 'بناء', 'انشاءات', 'إنشاءات', 'مقاولات'],
  ['consulting', 'consultancy', 'استشارات', 'استشاري'],
  ['branding', 'brand', 'هوية', 'علامة'],
  ['food', 'foods', 'غذاء', 'اغذية', 'أغذية', 'غذائي'],
  ['wholesale', 'wholesaler', 'جملة', 'الجملة'],
  ['worldwide', 'global', 'international', 'عالمي', 'دولي'],
  ['arabic', 'العربية', 'عربي'],
  ['english', 'الانجليزية', 'الإنجليزية', 'انجليزي']
];

export function normalizeText(value: string): string {
  return value.toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}

const synonymMap = new Map<string, string>();
for (const group of synonymGroups) {
  const canonical = normalizeText(group[0]!);
  for (const word of group) synonymMap.set(normalizeText(word), canonical);
}

export function tokens(value: string): string[] {
  const result: string[] = [];
  for (let word of normalizeText(value).split(/[^\p{L}\p{N}]+/u)) {
    if (!word || stopWords.has(word)) continue;
    word = synonymMap.get(word) ?? word;
    if (word.length > 4 && word.endsWith('ies')) word = word.slice(0, -3) + 'y';
    else if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss') && !word.endsWith('us')) word = word.slice(0, -1);
    if (word.startsWith('ال') && word.length > 4) word = word.slice(2);
    if (word.length >= 2 || /^\d$/.test(word)) result.push(word);
  }
  return [...new Set(result)];
}

export function similarity(required: string, candidate: string): number {
  const a = tokens(required);
  const b = new Set(tokens(candidate));
  if (!a.length || !b.size) return 0;
  return a.filter((t) => b.has(t)).length / a.length;
}

export function phraseMatch(required: string, candidates: string[]): { score: number; value: string | null } {
  let bestScore = 0;
  let bestValue: string | null = null;
  for (const candidate of candidates) {
    const score = similarity(required, candidate);
    if (score > bestScore) {
      bestScore = score;
      bestValue = candidate;
    }
  }
  return { score: bestScore, value: bestValue };
}

export type OpportunityCriteria = {
  buyerIndustry?: string;
  requiredProducts?: string[];
  requiredCapabilities?: string[];
  specifications?: string[];
  quantity?: string | null;
  quantityUnit?: string;
  scope?: string;
  location?: string;
  country?: string;
  remote?: boolean;
  timeline?: string;
  maxLeadTimeDays?: number | null;
  requiredCertifications?: string[];
  deliveryRequirements?: string[];
  mandatoryConstraints?: string[];
  budgetMin?: string | null;
  budgetMax?: string | null;
  currency?: string;
  urgent?: boolean;
};

export type MatchOpportunity = {
  id: string;
  title: string;
  brief: string;
  category: string | null;
  customerOrganizationId: string;
  criteria: OpportunityCriteria;
};

export type ConstraintResult = {
  key: string;
  status: 'satisfied' | 'unknown' | 'failed';
  en: string;
  ar: string;
};

export type MatchEvidence = {
  type: string;
  id: string;
  label: string;
  verified: boolean;
};

export type IntelligenceMatch = {
  algorithmVersion: string;
  eligibility: 'eligible' | 'potential' | 'ineligible';
  score: number;
  constraints: ConstraintResult[];
  matchedCapabilities: string[];
  relevantExperience: Array<{ id: string; title: string; score: number }>;
  evidence: MatchEvidence[];
  verifiedFacts: string[];
  unverifiedClaims: string[];
  missingInformation: string[];
  risks: string[];
  breakdown: Array<{ key: string; en: string; ar: string; score: number; weight: number }>;
  explanation: { en: string; ar: string };
};

export const PROVIDER_MATCH_VERSION = 'provider-intelligence-v2';

type RelatedCategoryMatch = {
  kind: 'specialization' | 'supply';
  category: string;
  evidence: string;
  record?: IntelligenceRecord;
  recordType?: 'offerings' | 'capabilities';
};

const relatedTerms = {
  apparel: ['apparel', 'garment', 'garments', 'clothing', 'clothes', 'fashion', 'menswear', 'womenswear', 'shirt', 'shirts', 'tshirt', 'tshirts', 'polo', 'polos', 'hoodie', 'hoodies', 'dress', 'dresses', 'uniform', 'uniforms', 'knitwear', 'sportswear', 'ملابس', 'هدوم', 'أزياء', 'ازياء', 'قميص', 'قمصان', 'تيشيرت', 'تيشيرتات', 'أزياء'],
  food: ['food', 'foods', 'beverage', 'beverages', 'bakery', 'snack', 'snacks', 'dairy', 'ingredients', 'غذاء', 'أغذية', 'اغذية', 'طعام', 'مشروبات', 'مخبوزات'],
  furniture: ['furniture', 'cabinet', 'cabinets', 'أثاث', 'اثاث'],
  construction: ['construction', 'building', 'buildings', 'construction materials', 'بناء', 'إنشاءات', 'مباني'],
  software: ['software', 'application', 'applications', 'website', 'web', 'mobile app', 'saas', 'برمجيات', 'تطبيق', 'موقع'],
  design: ['design', 'ui', 'ux', 'تصميم'],
  logistics: ['logistics', 'shipping', 'freight', 'transport', 'delivery', 'شحن', 'نقل', 'لوجستيات']
};

const materialTerms: Record<string, string[]> = {
  cotton: ['cotton', 'قطن', 'قطني', 'قطنية'],
  linen: ['linen', 'كتان'],
  wool: ['wool', 'صوف'],
  silk: ['silk', 'حرير'],
  polyester: ['polyester', 'بوليستر'],
  denim: ['denim', 'جينز'],
  leather: ['leather', 'جلد', 'جلود'],
  steel: ['steel', 'حديد', 'صلب'],
  aluminum: ['aluminum', 'aluminium', 'ألومنيوم', 'الومنيوم', 'ألمنيوم'],
  wood: ['wood', 'wooden', 'timber', 'خشب', 'أخشاب'],
  plastic: ['plastic', 'plastics', 'بلاستيك'],
  glass: ['glass', 'زجاج'],
  cement: ['cement', 'concrete', 'أسمنت', 'اسمنت', 'خرسانة'],
  wheat: ['wheat', 'flour', 'قمح', 'دقيق'],
  coffee: ['coffee', 'بن', 'قهوة'],
  cocoa: ['cocoa', 'chocolate', 'كاكاو', 'شوكولاتة']
};

const textileMaterials = new Set(['cotton', 'linen', 'wool', 'silk', 'polyester', 'denim']);
const genericTextiles = ['fabric', 'fabrics', 'textile', 'textiles', 'yarn', 'yarns', 'knit fabric', 'قماش', 'أقمشة', 'اقمشة', 'نسيج', 'منسوجات', 'خيوط'];

function relatedWords(value: string): string[] {
  return normalizeText(value).split(/[^\p{L}\p{N}]+/u).filter(Boolean).map((word) =>
    word.startsWith('ال') && word.length > 3 ? word.slice(2) : word);
}

function containsTerm(value: string, terms: string[]): boolean {
  const text = ` ${relatedWords(value).join(' ')} `;
  return terms.some((term) => {
    const normalized = relatedWords(term).join(' ');
    return Boolean(normalized) && text.includes(` ${normalized} `);
  });
}

function materialKeys(value: string): string[] {
  return Object.entries(materialTerms).filter(([, terms]) => containsTerm(value, terms)).map(([key]) => key);
}

/** Related categories are candidates only when the published scope supports the relationship. */
export function relatedCategoryMatch(profile: IntelligenceProfile, opportunity: MatchOpportunity): RelatedCategoryMatch | null {
  const target = opportunity.category;
  if (!target) return null;
  const spec = profileSection(profile, 'specializations');
  const overview = profileSection(profile, 'overview');
  const categories = [...asList(spec.primaryCategories), ...asList(spec.secondaryCategories)];
  if (categories.includes(target)) return null;

  // Copied project briefs can list every service in the original project.
  // Only the opportunity's own category determines which kind of provider is needed.
  const brief = opportunity.brief.replace(/Required services\s*:[\s\S]*?(?=Technical specs\s*:|\n|$)/gi, ' ');
  const scope = [
    opportunity.title, brief, opportunity.criteria.scope ?? '',
    ...(opportunity.criteria.requiredProducts ?? []),
    ...(opportunity.criteria.requiredCapabilities ?? []),
    ...(opportunity.criteria.specifications ?? [])
  ].join(' ');

  const offerings = (profile.records.offerings ?? []).filter((r) => !r.flagged && r.data.availability !== 'unavailable');
  const capabilities = (profile.records.capabilities ?? []).filter((r) => !r.flagged);
  const entries: Array<{ text: string; label: string; record?: IntelligenceRecord; recordType?: 'offerings' | 'capabilities' }> = [
    ...offerings.map((r) => ({
      text: [r.data.title, r.data.description, r.data.materials, r.data.specifications].map(asText).join(' '),
      label: asText(r.data.title), record: r, recordType: 'offerings' as const
    })),
    ...capabilities.map((r) => ({
      text: [r.data.title, r.data.description, r.data.relatedCapabilities].map(asText).join(' '),
      label: asText(r.data.title), record: r, recordType: 'capabilities' as const
    })),
    ...[...asList(spec.subcategories), ...asList(overview.specializations)].map((v) => ({ text: v, label: v }))
  ];
  if (!entries.length) {
    const summary = asText(overview.summary);
    if (summary) entries.push({ text: summary, label: summary.slice(0, 120) });
  }

  const result = (kind: RelatedCategoryMatch['kind'], category: string, entry: typeof entries[number]): RelatedCategoryMatch => ({
    kind, category, evidence: entry.label, record: entry.record, recordType: entry.recordType
  });

  const generalManufacturing = ['manufacturing', 'group-manufacturing-industrial'].includes(target);
  const isApparel = target === 'apparel-manufacturing' || containsTerm(scope, relatedTerms.apparel);
  const isFood = target === 'food-processing' || containsTerm(scope, relatedTerms.food);
  const supplierCategories = ['raw-materials', 'suppliers', 'group-materials-supply'];
  const productionTarget = generalManufacturing || ['apparel-manufacturing', 'food-processing', 'construction', 'fashion-product-development'].includes(target);

  const buyerSuppliesMaterials = /\b(?:buyer|customer|client)[ -](?:will\s+)?(?:supplies|supplied|provides|provided)\b|\b(?:materials?|fabrics?)\s+(?:are\s+|is\s+)?(?:supplied|provided)\s+by\s+(?:the\s+)?(?:buyer|customer|client)\b|\bno\s+(?:material|fabric)\s+suppliers?\b/i.test(scope)
    || /(?:الخامات|الأقمشة|الاقمشة)\s+(?:مقدمة|مقدمة من|من المشتري|يوفرها المشتري)|(?:المشتري|العميل)\s+(?:سيوفر|يوفر)\s+(?:الخامات|الأقمشة)/u.test(scope);

  for (const category of categories) {
    if (supplierCategories.includes(category)) {
      const supplierTarget = productionTarget || supplierCategories.includes(target);
      if (!supplierTarget || buyerSuppliesMaterials) continue;
      const needed = materialKeys(scope);
      const relevantNeeded = needed.filter((key) => {
        if (target === 'apparel-manufacturing') return textileMaterials.has(key) || key === 'leather';
        if (target === 'food-processing') return ['wheat', 'coffee', 'cocoa'].includes(key);
        return true;
      });
      let fallback: RelatedCategoryMatch | null = null;
      for (const entry of entries) {
        const offered = materialKeys(entry.text);
        if (relevantNeeded.some((key) => offered.includes(key))) return result('supply', category, entry);
        const textile = containsTerm(entry.text, genericTextiles) || offered.some((key) => textileMaterials.has(key));
        if (textile && isApparel && !isFood) {
          const neededTextiles = relevantNeeded.filter((key) => textileMaterials.has(key));
          const offeredTextiles = offered.filter((key) => textileMaterials.has(key));
          if ((!needed.length || neededTextiles.length) && (!neededTextiles.length || !offeredTextiles.length)) {
            fallback ??= result('supply', category, entry);
          }
        }
      }
      if (fallback) return fallback;
      continue;
    }

    const specialization: Record<string, string[]> = {
      'apparel-manufacturing': relatedTerms.apparel,
      'food-processing': relatedTerms.food,
      'software-development': relatedTerms.software,
      'ui-ux-design': relatedTerms.design,
      'cold-chain-logistics': ['cold chain', 'cold-chain', 'refrigerated', 'مبرد', 'مبردات'],
      logistics: relatedTerms.logistics
    };
    const broadParents: Record<string, string[]> = {
      manufacturing: ['apparel-manufacturing', 'food-processing'],
      'group-manufacturing-industrial': ['apparel-manufacturing', 'food-processing'],
      technology: ['software-development', 'ui-ux-design'],
      'group-technology': ['software-development', 'ui-ux-design'],
      logistics: ['cold-chain-logistics'],
      'group-logistics': ['logistics', 'cold-chain-logistics']
    };
    if (broadParents[target]?.includes(category)) {
      const terms = specialization[category] ?? [];
      if (containsTerm(scope, terms)) {
        const entry = entries.find((e) => containsTerm(e.text, terms));
        if (entry) return result('specialization', category, entry);
      }
    }
    const reverseParents: Record<string, string[]> = {
      manufacturing: ['apparel-manufacturing', 'food-processing'],
      technology: ['software-development'],
      software: []
    };
    if (reverseParents[category]?.includes(target)) {
      const terms = specialization[target] ?? [];
      const entry = entries.find((e) => containsTerm(e.text, terms));
      if (entry) return result('specialization', category, entry);
    }
  }
  return null;
}

function recordText(record: IntelligenceRecord): string {
  const excluded = new Set([
    'visibility', 'clientName', 'clientReference', 'registrationNumber', 'taxInformation',
    'documentNumber', 'businessEmail', 'businessPhone', 'currency', 'priceMin', 'priceMax',
    'relatedOfferings', 'videoLinks', 'externalUrl'
  ]);
  return [
    ...Object.entries(record.data).filter(([key]) => !excluded.has(key)).map(([, value]) => asText(value)),
    ...Object.values(record.attributes).map((value) => asText(value))
  ].filter(Boolean).join(' ');
}

const verifiedRecord = (record: IntelligenceRecord) =>
  ['verified', 'platform_verified', 'client_confirmed', 'requires_renewal'].includes(record.verificationStatus);

function locationMatch(required: string, coverage: string[]): boolean {
  const req = tokens(required);
  if (!req.length) return false;
  return coverage.some((area) => {
    const a = tokens(area);
    if (a.includes('worldwide')) return true;
    const egyptian = egyptCoverageMatch(required, area);
    if (egyptian !== undefined) return egyptian;
    return a.some((t) => req.includes(t));
  });
}

function unitNormalize(unit: string): string {
  const u = normalizeText(unit).trim();
  if (['unit', 'units', 'piece', 'pieces', 'pcs', 'pc', 'قطعة', 'قطع', 'وحدة', 'وحدات'].includes(u)) return 'unit';
  if (['project', 'projects', 'مشروع', 'مشاريع'].includes(u)) return 'project';
  if (['meter', 'meters', 'metre', 'metres', 'm', 'متر'].includes(u)) return 'meter';
  if (['kg', 'kilogram', 'kilograms', 'كجم'].includes(u)) return 'kg';
  return u.replace(/s$/, '');
}

export function matchProviderIntelligence(
  profile: IntelligenceProfile,
  opportunity: MatchOpportunity,
  now = new Date()
): IntelligenceMatch {
  const c = opportunity.criteria;
  const identity = profileSection(profile, 'identity');
  const overview = profileSection(profile, 'overview');
  const spec = profileSection(profile, 'specializations');
  const capacityRecord = profile.records.capacity[0];
  const capacity = capacityRecord?.data ?? {};
  const availabilityRecord = profile.records.availability[0];
  const availability = availabilityRecord?.data ?? {};
  const commercial = profileSection(profile, 'commercial');
  const active = (key: EcoEntityKey) => (profile.records[key] ?? []).filter((r) => !r.flagged);
  const categories = [...asList(spec.primaryCategories), ...asList(spec.secondaryCategories)];
  const offerings = active('offerings').filter((o) => o.data.availability !== 'unavailable');
  const capabilities = active('capabilities');
  const experience = active('experience');
  const portfolio = active('portfolio');
  const documents = active('documents');
  const locations = active('locations');

  const constraints: ConstraintResult[] = [];
  const add = (key: string, status: ConstraintResult['status'], en: string, ar: string) =>
    constraints.push({ key, status, en, ar });

  if (profile.organizationId === opportunity.customerOrganizationId) {
    add('account', 'failed', 'A buyer cannot match its own organization.', 'لا يمكن مطابقة المشتري مع مؤسسته نفسها.');
  } else if (profile.accountStatus !== 'active') {
    add('account', 'failed', 'Provider account is restricted or suspended.', 'حساب المورد مقيد أو موقوف.');
  } else if (profile.listingStatus !== 'listed') {
    add('account', 'failed', 'Provider profile is not published.', 'ملف المورد غير منشور.');
  }

  const related = relatedCategoryMatch(profile, opportunity);
  if (!opportunity.category) {
    add('category', 'unknown', 'The opportunity has no category.', 'الفرصة لا تحتوي على تصنيف.');
  } else if (categories.includes(opportunity.category)) {
    add('category', 'satisfied',
      `Provider works in ${categoryLabels[opportunity.category]?.en ?? opportunity.category.replace(/-/g, ' ')}.`,
      `يعمل المورد في مجال ${categoryLabels[opportunity.category]?.ar ?? opportunity.category.replace(/-/g, ' ')}.`);
  } else if (related) {
    add('category', 'unknown',
      related.kind === 'supply'
        ? `Related supplier: ${related.evidence}. Confirm whether the buyer needs a separate material supplier.`
        : `Related category ${related.category.replace(/-/g, ' ')}: ${related.evidence}. Confirm the scope with the buyer.`,
      related.kind === 'supply'
        ? `مورد مرتبط: ${related.evidence}. تأكد مما إذا كان المشتري يحتاج إلى مورد خامات منفصل.`
        : `تصنيف مرتبط ${categoryLabels[related.category]?.ar ?? related.category.replace(/-/g, ' ')}: ${related.evidence}. تأكد من نطاق العمل مع المشتري.`);
  } else {
    add('category', 'failed',
      `Required category ${categoryLabels[opportunity.category]?.en ?? opportunity.category.replace(/-/g, ' ')} is not offered.`,
      `التصنيف المطلوب ${categoryLabels[opportunity.category]?.ar ?? opportunity.category.replace(/-/g, ' ')} غير متاح لدى المورد.`);
  }

  const capabilityLabels = [
    ...capabilities.map((r) => asText(r.data.title)),
    ...offerings.map((r) => asText(r.data.title)),
    ...asList(overview.specializations)
  ].filter(Boolean);
  const capabilityCorpus = [
    ...capabilities.map(recordText),
    ...offerings.map(recordText),
    asText(overview.specializations),
    ...Object.values(capacityRecord?.attributes ?? {}).map(asText)
  ].filter(Boolean);

  const matchedCapabilities = new Set<string>();
  const checkTerms = (key: string, terms: string[], corpus: string[], labelEn: string, labelAr: string) => {
    for (const term of terms) {
      const match = phraseMatch(term, corpus);
      if (match.score >= 0.8) {
        add(`${key}:${term}`, 'satisfied', `${labelEn}: ${term}.`, `${labelAr}: ${term}.`);
        const label = phraseMatch(term, capabilityLabels);
        matchedCapabilities.add(label.score >= 0.5 && label.value ? label.value : term);
      } else if (match.score >= 0.4) {
        add(`${key}:${term}`, 'unknown', `${labelEn} needs clarification: ${term}.`, `${labelAr} يحتاج إلى توضيح: ${term}.`);
      } else {
        // Absence of a declaration is unknown unless the provider has described its scope.
        // Treat an explicit negative statement as a failure.
        const negative = corpus.some((text) => {
          const n = normalizeText(text);
          return ['not ', 'no ', 'without ', 'لا ', 'بدون '].some((prefix) => n.includes(prefix + normalizeText(term)));
        });
        add(`${key}:${term}`, negative ? 'failed' : 'unknown',
          negative ? `${labelEn} is explicitly unavailable: ${term}.` : `${labelEn} is not documented: ${term}.`,
          negative ? `${labelAr} غير متوفر وفقًا لبيانات المورد: ${term}.` : `${labelAr} غير موثق: ${term}.`);
      }
    }
  };

  checkTerms('capability', c.requiredCapabilities ?? [], capabilityCorpus, 'Capability', 'القدرة');
  checkTerms('specification', c.specifications ?? [], capabilityCorpus, 'Technical specification', 'المواصفة التقنية');
  for (const constraint of constraints) {
    if (constraint.key.startsWith('specification:')) {
      constraint.ar = constraint.ar
        .replace('المواصفة التقنية غير موثق:', 'المواصفة التقنية غير موثقة:')
        .replace('المواصفة التقنية غير متوفر وفقًا لبيانات المورد:', 'المواصفة التقنية غير متوفرة وفقًا لبيانات المورد:')
        .replace('المواصفة التقنية يحتاج إلى توضيح:', 'المواصفة التقنية تحتاج إلى توضيح:');
    }
  }

  const coverage = [
    asText(identity.serviceArea),
    ...asList(identity.operatingCountries),
    ...locations.flatMap((l) => {
      const city = asText(l.data.city);
      const region = asText(l.data.region);
      const country = asText(l.data.country);
      // A branch address does not mean the provider serves the entire country.
      return city || region ? [city, region] : [country];
    }),
    ...asList(capacityRecord?.attributes.distributionRegions),
    ...asList(capacityRecord?.attributes.deliveryCoverage),
    ...asList(capacityRecord?.attributes.geographicCoverage),
    ...asList(capacityRecord?.attributes.constructionCoverage)
  ].filter(Boolean);
  const requiredLocation = [c.location, c.country].filter(Boolean).join(', ');
  let geographicScore = 0;
  if (c.remote) {
    geographicScore = 100;
    if (requiredLocation) add('location', 'satisfied', 'The opportunity supports remote delivery.', 'الفرصة تدعم التنفيذ عن بُعد.');
  } else if (requiredLocation) {
    const restricted = asList(commercial.geographicRestrictions);
    const isRestricted = restricted.some((r) => locationMatch(requiredLocation, [r]) && !tokens(r).includes('worldwide'));
    const cityMatch = c.location ? locationMatch(c.location, coverage) : false;
    const countryMatch = c.country
      ? locationMatch(c.country, c.location ? coverage.filter((area) => !isLocalEgyptArea(area)) : coverage)
      : false;
    if (isRestricted) {
      add('location', 'failed', `Provider excludes ${requiredLocation}.`, `يستبعد المورد المنطقة ${requiredLocation}.`);
    } else if (cityMatch || countryMatch) {
      geographicScore = cityMatch ? 100 : 75;
      add('location', 'satisfied', `Provider covers ${cityMatch ? c.location : c.country}.`, `يغطي المورد ${cityMatch ? c.location : c.country}.`);
    } else if (coverage.length === 0) {
      add('location', 'unknown', 'Provider service coverage is not specified.', 'نطاق خدمة المورد غير محدد.');
    } else {
      add('location', 'failed', `Provider coverage does not include ${requiredLocation}.`, `نطاق خدمة المورد لا يشمل ${requiredLocation}.`);
    }
  } else if (coverage.length) {
    geographicScore = 50;
  }

  for (const cert of c.requiredCertifications ?? []) {
    const candidates = documents.filter((d) => similarity(cert, `${asText(d.data.title)} ${asText(d.data.documentKind).replace(/_/g, ' ')}`) >= 0.8);
    const valid = candidates.find((d) => d.verificationStatus === 'verified' || d.verificationStatus === 'requires_renewal');
    if (valid) {
      add(`certification:${cert}`, 'satisfied', `Verified certification: ${cert}.`, `شهادة موثقة: ${cert}.`);
    } else if (candidates.some((d) => d.verificationStatus === 'expired') && candidates.every((d) => ['expired', 'rejected'].includes(d.verificationStatus))) {
      add(`certification:${cert}`, 'failed', `Required certification is expired or rejected: ${cert}.`, `الشهادة المطلوبة منتهية أو مرفوضة: ${cert}.`);
    } else {
      add(`certification:${cert}`, 'unknown', `Required certification has not been verified: ${cert}.`, `لم يتم توثيق الشهادة المطلوبة: ${cert}.`);
    }
  }

  const relevantOfferings = offerings
    .map((o) => {
      const requested = [...(c.requiredProducts ?? []), opportunity.title, ...(c.requiredCapabilities ?? [])].join(' ');
      const text = recordText(o);
      const productScores = (c.requiredProducts ?? []).map((p) => similarity(p, text));
      const score = productScores.length
        ? productScores.reduce((a, b) => a + b, 0) / productScores.length
        : similarity(requested, text);
      return { o, score: score * (o.data.category === opportunity.category ? 1 : 0.35) };
    })
    .sort((a, b) => b.score - a.score);
  const bestOffering = relevantOfferings.find((x) => x.o.data.category === opportunity.category)?.o;

  const capacityFresh = freshness(capacityRecord?.updatedAt, now);
  const availabilityFresh = freshness(availabilityRecord?.updatedAt, now);
  let capacityScore = 0;
  const quantity = c.quantity != null && c.quantity !== '' ? Number(c.quantity) : null;
  if (quantity !== null && Number.isFinite(quantity)) {
    const unit = unitNormalize(c.quantityUnit ?? '');
    const offeringUnit = unitNormalize(asText(bestOffering?.data.unit));
    const capacityUnit = unitNormalize(asText(capacity.capacityUnit));
    const offeringUnitsMatch = !unit || !offeringUnit || unit === offeringUnit;
    const capacityUnitsMatch = !unit || !capacityUnit || unit === capacityUnit;

    const minValue = bestOffering && hasValue(bestOffering.data.moq) && offeringUnitsMatch
      ? Number(bestOffering.data.moq)
      : hasValue(capacity.moq) && capacityUnitsMatch ? Number(capacity.moq)
      : hasValue(commercial.moq) ? Number(commercial.moq) : null;
    const maxValue = hasValue(capacity.maxOrder) && capacityUnitsMatch ? Number(capacity.maxOrder) : null;

    if (minValue !== null && quantity < minValue) {
      add('minimum', 'failed', `Quantity ${quantity} is below the minimum of ${minValue}.`, `الكمية ${quantity} أقل من الحد الأدنى ${minValue}.`);
    } else if (minValue !== null) {
      add('minimum', 'satisfied', 'Quantity meets the minimum order.', 'الكمية تحقق الحد الأدنى للطلب.');
    }
    if (maxValue !== null && quantity > maxValue) {
      add('maximum', 'failed', `Quantity ${quantity} exceeds the maximum of ${maxValue}.`, `الكمية ${quantity} تتجاوز الحد الأقصى ${maxValue}.`);
    } else if (maxValue !== null) {
      add('maximum', 'satisfied', 'Quantity is within the maximum order size.', 'الكمية ضمن الحد الأقصى للطلب.');
    }

    if (hasValue(capacity.capacityAmount) && capacityUnitsMatch) {
      let availableCapacity = Number(capacity.capacityAmount);
      if (hasValue(availability.currentCapacity) && availabilityFresh === 'fresh') {
        availableCapacity = Math.min(availableCapacity, Number(availability.currentCapacity));
      } else if (hasValue(capacity.utilization)) {
        availableCapacity = availableCapacity * (1 - Number(capacity.utilization) / 100);
      }
      // Allow production across the requested lead time or until the buyer's deadline.
      let multiplier = 1;
      let availableDays = c.maxLeadTimeDays ?? null;
      if (!availableDays && c.timeline && /^\d{4}-\d{2}-\d{2}$/.test(c.timeline)) {
        const deadline = Date.parse(`${c.timeline}T23:59:59Z`);
        if (Number.isFinite(deadline) && deadline > now.getTime()) {
          availableDays = (deadline - now.getTime()) / 86400000;
        }
      }
      if (availableDays && capacity.capacityPeriod === 'day') multiplier = Math.max(1, availableDays);
      if (availableDays && capacity.capacityPeriod === 'week') multiplier = Math.max(1, availableDays / 7);
      if (availableDays && capacity.capacityPeriod === 'month') multiplier = Math.max(1, availableDays / 30);
      const total = availableCapacity * multiplier;
      if (capacityFresh === 'stale' || capacityFresh === 'unknown') {
        add('capacity', 'unknown', 'Capacity information is outdated and needs confirmation.', 'بيانات الطاقة قديمة وتحتاج إلى تأكيد.');
        capacityScore = total >= quantity ? 30 : 10;
      } else if (total >= quantity) {
        add('capacity', 'satisfied', 'Reported capacity can cover the requested quantity.', 'الطاقة المسجلة تكفي لتغطية الكمية المطلوبة.');
        capacityScore = capacityFresh === 'fresh' ? 100 : 70;
      } else {
        add('capacity', 'failed', 'Reported available capacity is insufficient for the requested quantity.', 'الطاقة المتاحة المسجلة لا تكفي للكمية المطلوبة.');
        capacityScore = 0;
      }
    } else {
      add('capacity', 'unknown', 'Comparable capacity information is missing.', 'لا تتوفر بيانات طاقة قابلة للمقارنة.');
    }
  } else if (hasValue(capacity.capacityAmount)) {
    capacityScore = capacityFresh === 'fresh' ? 75 : capacityFresh === 'aging' ? 50 : 20;
  }

  const leadValue = bestOffering && hasValue(bestOffering.data.leadTimeDays) ? bestOffering.data.leadTimeDays
    : hasValue(capacity.leadTimeDays) ? capacity.leadTimeDays : commercial.leadTimeDays;
  let leadScore = 0;
  if (c.maxLeadTimeDays != null) {
    if (!hasValue(leadValue)) {
      add('leadTime', 'unknown', 'Provider lead time is not specified.', 'مدة التنفيذ لدى المورد غير محددة.');
    } else if (Number(leadValue) <= c.maxLeadTimeDays) {
      add('leadTime', 'satisfied', `Lead time of ${asText(leadValue)} days meets the deadline.`, `مدة التنفيذ ${asText(leadValue)} يوم تتوافق مع الموعد.`);
      leadScore = 100;
    } else {
      add('leadTime', 'failed', `Lead time of ${asText(leadValue)} days exceeds ${c.maxLeadTimeDays} days.`, `مدة التنفيذ ${asText(leadValue)} يوم تتجاوز ${c.maxLeadTimeDays} يوم.`);
    }
  } else if (hasValue(leadValue)) {
    leadScore = 70;
  }

  const deliveryCorpus = [
    ...asList(capacity.deliveryTerms),
    asText(commercial.deliveryTerms),
    asText(capacityRecord?.attributes.deliveryCapabilities),
    ...asList(capacityRecord?.attributes.transportModes)
  ].filter(Boolean);
  checkTerms('delivery', c.deliveryRequirements ?? [], deliveryCorpus, 'Delivery requirement', 'متطلب التسليم');
  checkTerms('constraint', c.mandatoryConstraints ?? [], [
    ...capabilityCorpus,
    ...deliveryCorpus,
    ...documents.filter(verifiedRecord).map((d) => asText(d.data.title))
  ], 'Mandatory requirement', 'المتطلب الإلزامي');

  const availabilityStatus = asText(availability.status);
  if (availabilityStatus === 'unavailable' || availabilityStatus === 'fully_booked') {
    add('availability', 'failed', 'Provider is currently unavailable for new work.', 'المورد غير متاح حاليًا لأعمال جديدة.');
  } else if (c.urgent) {
    if (availabilityFresh !== 'fresh' && availabilityFresh !== 'aging') {
      add('availability', 'unknown', 'Urgent availability needs confirmation.', 'التوفر للطلبات العاجلة يحتاج إلى تأكيد.');
    } else if (availability.urgent === true) {
      add('availability', 'satisfied', 'Provider accepts urgent requests.', 'يقبل المورد الطلبات العاجلة.');
    } else {
      add('availability', 'unknown', 'Provider has not confirmed urgent availability.', 'لم يؤكد المورد توفره للطلبات العاجلة.');
    }
  }

  const query = [
    opportunity.title,
    opportunity.brief,
    ...(c.requiredProducts ?? []),
    ...(c.requiredCapabilities ?? []),
    ...(c.specifications ?? [])
  ].join(' ');
  const focused = [
    ...(c.requiredProducts ?? []),
    ...(c.requiredCapabilities ?? [])
  ];
  const focusText = focused.length ? focused.join(' ') : query;

  for (const label of capabilityLabels) {
    if (similarity(label, query) >= 0.6) matchedCapabilities.add(label);
  }

  const capabilityScore = Math.round(100 * Math.min(1,
    focused.length
      ? focused.reduce((sum, term) => sum + phraseMatch(term, capabilityCorpus).score, 0) / focused.length
      : Math.min(1, phraseMatch(opportunity.title, capabilityCorpus).score * 0.6 +
          (capabilityLabels.some((l) => similarity(l, query) >= 0.6) ? 0.4 : 0))
  ));
  const offeringScore = Math.round(100 * Math.min(1, (relevantOfferings[0]?.score ?? 0) * (focused.length ? 1 : 1.5)));

  const industry = c.buyerIndustry ?? '';
  const industryScore = industry
    ? Math.round(100 * Math.max(
        similarity(industry, [...asList(overview.industries), ...asList(spec.industryExpertise)].join(' ')),
        ...experience.map((e) => similarity(industry, asText(e.data.clientIndustry)))
      ))
    : 0;

  const relevantExperience = experience.map((e) => {
    const categoryFit = e.data.category && e.data.category === opportunity.category ? 0.35 : 0;
    const textFit = Math.min(1, similarity(focusText, recordText(e)) * (focused.length ? 1 : 1.6));
    const industryFit = industry && similarity(industry, asText(e.data.clientIndustry)) >= 0.5 ? 0.1 : 0;
    let scaleFit = 0.5;
    if (quantity && hasValue(e.data.quantity)) {
      const previous = Number(e.data.quantity);
      scaleFit = previous > 0 ? Math.min(1, previous / quantity) : 0;
    }
    const date = asText(e.data.completionDate) || asText(e.data.startDate);
    const ageYears = date ? (now.getTime() - Date.parse(date)) / (365.25 * 86400000) : null;
    const recency = ageYears === null ? 0.6 : ageYears <= 2 ? 1 : ageYears <= 5 ? 0.75 : 0.4;
    const verification = e.verificationStatus === 'client_confirmed' ? 1 : e.verificationStatus === 'platform_verified' ? 0.95 : 0.7;
    const relevance = categoryFit + textFit * 0.55 + industryFit;
    const score = relevance <= 0 ? 0 : Math.round(100 * Math.min(1, relevance) * (0.65 + 0.15 * scaleFit + 0.1 * recency + 0.1 * verification));
    return {
      id: e.id,
      title: e.data.confidentiality === 'confidential' ? 'Confidential project' : asText(e.data.title),
      score
    };
  }).filter((e) => e.score > 0).sort((a, b) => b.score - a.score).slice(0, 3);

  // Use the best relevant experience; additional entries add only a small amount.
  const experienceScore = relevantExperience.length
    ? Math.min(100, relevantExperience[0]!.score + (relevantExperience[1] ? Math.round(relevantExperience[1].score * 0.1) : 0))
    : 0;

  const relevantPortfolio = portfolio.map((p) => ({
    p,
    score: Math.round(100 * Math.min(1,
      (p.data.category === opportunity.category && opportunity.category ? 0.35 : 0) +
      Math.min(0.65, similarity(focusText, recordText(p)) * (focused.length ? 0.65 : 1))
    ))
  })).filter((p) => p.score > 0).sort((a, b) => b.score - a.score);
  const portfolioScore = relevantPortfolio[0]?.score ?? 0;

  const verifiedCerts = documents.filter((d) => d.verificationStatus === 'verified' || d.verificationStatus === 'requires_renewal');
  const certificationScore = (c.requiredCertifications ?? []).length
    ? Math.round(100 * (c.requiredCertifications ?? []).filter((cert) =>
        verifiedCerts.some((d) => similarity(cert, `${asText(d.data.title)} ${asText(d.data.documentKind).replace(/_/g, ' ')}`) >= 0.8)
      ).length / (c.requiredCertifications ?? []).length)
    : verifiedCerts.length ? 80 : profile.verificationStatus === 'verified' ? 60 : 0;

  const qualityEvidence = Math.round(100 * Math.min(1,
    (hasValue(capacityRecord?.attributes.qualityControl) ? 0.3 : 0) +
    (offerings.some((o) => hasValue(o.data.qualityStandards)) ? 0.3 : 0) +
    ([...experience, ...portfolio].some(verifiedRecord) ? 0.4 : 0)
  ));

  // New providers receive a neutral prior rather than a penalty for having no reviews.
  const reviewScore = profile.reviews.length
    ? Math.round(100 * ((profile.reviews.reduce((sum, r) => sum + r.rating, 0) + 8) / (profile.reviews.length + 2)) / 5)
    : 80;
  const responseScore = profile.responseRate == null ? 60 : Math.round(profile.responseRate * 100);

  let commercialScore = 60;
  const commercialChecks: number[] = [];
  if (c.currency && asList(commercial.currencies).length) {
    commercialChecks.push(asList(commercial.currencies).includes(c.currency) ? 100 : 20);
  }
  if (c.budgetMax && hasValue(commercial.minimumValue) && asList(commercial.currencies).includes(c.currency ?? '')) {
    commercialChecks.push(Number(commercial.minimumValue) <= Number(c.budgetMax) ? 100 : 0);
  }
  if (industry && asList(commercial.industries).length) {
    commercialChecks.push(similarity(industry, asList(commercial.industries).join(' ')) > 0 ? 100 : 50);
  }
  if (commercialChecks.length) commercialScore = Math.round(commercialChecks.reduce((a, b) => a + b, 0) / commercialChecks.length);

  const freshMap = { fresh: 100, aging: 55, stale: 10, unknown: 0 };
  const freshnessScore = Math.round((freshMap[capacityFresh] + freshMap[availabilityFresh]) / 2);

  const breakdown = [
    { key: 'capabilities', en: 'Capability relevance', ar: 'ملاءمة القدرات', score: capabilityScore, weight: 22 },
    { key: 'offerings', en: 'Product and service similarity', ar: 'تشابه المنتجات والخدمات', score: offeringScore, weight: 16 },
    { key: 'industry', en: 'Industry experience', ar: 'الخبرة القطاعية', score: industryScore, weight: 6 },
    { key: 'experience', en: 'Relevant work history', ar: 'سجل الأعمال المرتبط', score: experienceScore, weight: 10 },
    { key: 'portfolio', en: 'Relevant portfolio', ar: 'معرض الأعمال المرتبط', score: portfolioScore, weight: 5 },
    { key: 'capacity', en: 'Capacity fit', ar: 'ملاءمة الطاقة', score: capacityScore, weight: 9 },
    { key: 'location', en: 'Geographic fit', ar: 'ملاءمة الموقع', score: geographicScore, weight: 7 },
    { key: 'leadTime', en: 'Lead time', ar: 'مدة التنفيذ', score: leadScore, weight: 5 },
    { key: 'certifications', en: 'Verified certifications', ar: 'الشهادات الموثقة', score: certificationScore, weight: 4 },
    { key: 'quality', en: 'Quality evidence', ar: 'أدلة الجودة', score: qualityEvidence, weight: 4 },
    { key: 'reviews', en: 'Verified reviews', ar: 'التقييمات الموثقة', score: reviewScore, weight: 3 },
    { key: 'response', en: 'Response performance', ar: 'أداء الاستجابة', score: responseScore, weight: 2 },
    { key: 'commercial', en: 'Commercial compatibility', ar: 'التوافق التجاري', score: commercialScore, weight: 3 },
    { key: 'freshness', en: 'Data freshness', ar: 'حداثة البيانات', score: freshnessScore, weight: 4 }
  ];
  if (related) {
    for (const item of breakdown) {
      if (item.key === 'capabilities') item.score = Math.max(item.score, 50);
      if (item.key === 'offerings' && related.recordType === 'offerings') item.score = Math.max(item.score, 50);
    }
  }
  const score = Math.round(breakdown.reduce((sum, b) => sum + b.score * b.weight, 0) / breakdown.reduce((sum, b) => sum + b.weight, 0));

  const eligibility = constraints.some((x) => x.status === 'failed') ? 'ineligible'
    : constraints.some((x) => x.status === 'unknown') ? 'potential' : 'eligible';

  const evidence: MatchEvidence[] = [];
  for (const cap of capabilities) {
    if (matchedCapabilities.has(asText(cap.data.title))) {
      evidence.push({ type: 'capabilities', id: cap.id, label: asText(cap.data.title), verified: verifiedRecord(cap) });
    }
  }
  for (const { o, score: s } of relevantOfferings.slice(0, 2)) {
    if (s > 0) evidence.push({ type: 'offerings', id: o.id, label: asText(o.data.title), verified: verifiedRecord(o) });
  }
  for (const e of relevantExperience) {
    const original = experience.find((r) => r.id === e.id)!;
    evidence.push({ type: 'experience', id: e.id, label: e.title, verified: verifiedRecord(original) });
  }
  for (const { p } of relevantPortfolio.slice(0, 2)) {
    evidence.push({ type: 'portfolio', id: p.id, label: asText(p.data.title), verified: verifiedRecord(p) });
  }
  for (const d of verifiedCerts) {
    evidence.push({ type: 'documents', id: d.id, label: asText(d.data.title), verified: true });
  }
  for (const l of locations) {
    if (verifiedRecord(l) && requiredLocation && locationMatch(requiredLocation, [asText(l.data.city), asText(l.data.country)])) {
      evidence.push({ type: 'locations', id: l.id, label: `${asText(l.data.title)} (${asText(l.data.city)})`, verified: true });
    }
  }

  const missingInformation = constraints.filter((x) => x.status === 'unknown').map((x) => x.en);
  const risks: string[] = [];
  if (!availabilityStatus) risks.push('Current availability has not been reported.');
  else if (availabilityFresh === 'stale' || availabilityFresh === 'unknown') risks.push('Availability information is outdated.');
  if (hasValue(capacity.capacityAmount)) {
    risks.push('Capacity is provider-reported and has not been independently verified.');
    if (capacityFresh === 'stale') risks.push('Capacity information is outdated.');
  }
  if (profile.verificationStatus !== 'verified') risks.push('Provider verification has not been completed.');
  if (Object.values(profile.records).some((list) => list.some((r) => r.flagged))) risks.push('Operations has flagged some provider information.');

  if (related) {
    matchedCapabilities.add(related.evidence);
    if (related.record && related.recordType && !evidence.some((e) => e.type === related.recordType && e.id === related.record!.id)) {
      evidence.unshift({
        type: related.recordType,
        id: related.record.id,
        label: related.evidence,
        verified: verifiedRecord(related.record)
      });
    }
  }
  const reasons = related
    ? [related.evidence, ...[...matchedCapabilities].filter((v) => v !== related.evidence)].slice(0, 4)
    : [...matchedCapabilities].slice(0, 4);
  const verifiedLocation = evidence.find((e) => e.type === 'locations');
  if (verifiedLocation) reasons.push(verifiedLocation.label);
  const categoryLabel = categoryLabels[opportunity.category ?? '']?.en ?? (opportunity.category ?? '').replace(/-/g, ' ');
  const categoryLabelAr = categoryLabels[opportunity.category ?? '']?.ar ?? categoryLabel;
  const failed = constraints.filter((x) => x.status === 'failed');
  const explanation = failed.length ? {
    en: `Not currently eligible: ${failed.map((x) => x.en).join(' ')}`,
    ar: `غير مؤهل حاليًا: ${failed.map((x) => x.ar).join(' ')}`
  } : {
    en: related?.kind === 'supply'
      ? `Recommended as a potential material supplier based on: ${reasons.join(', ')}. Confirm the supply scope with the buyer.`
      : reasons.length
      ? `Recommended based on: ${reasons.join(', ')}.`
      : categories.includes(opportunity.category ?? '')
        ? `The provider lists the required category: ${categoryLabel}. Further capability details are needed to assess fit.`
        : 'The provider profile does not show a match for this opportunity.',
    ar: related?.kind === 'supply'
      ? `تم الترشيح كمورد خامات محتمل بناءً على: ${reasons.join('، ')}. تأكد من نطاق التوريد مع المشتري.`
      : reasons.length
      ? `تم الترشيح بناءً على: ${reasons.join('، ')}.`
      : categories.includes(opportunity.category ?? '')
        ? `يتضمن ملف المورد التصنيف المطلوب: ${categoryLabelAr}. نحتاج إلى تفاصيل إضافية عن القدرات لتقييم الملاءمة.`
        : 'لا يُظهر ملف المورد تطابقًا مع هذه الفرصة.'
  };

  return {
    algorithmVersion: PROVIDER_MATCH_VERSION,
    eligibility,
    score,
    constraints,
    matchedCapabilities: [...matchedCapabilities],
    relevantExperience,
    evidence,
    verifiedFacts: evidence.filter((e) => e.verified).map((e) => e.label),
    unverifiedClaims: evidence.filter((e) => !e.verified).map((e) => e.label),
    missingInformation,
    risks,
    breakdown,
    explanation
  };
}

export function compareIntelligenceMatches(a: IntelligenceMatch, b: IntelligenceMatch): number {
  const rank = { eligible: 0, potential: 1, ineligible: 2 };
  return rank[a.eligibility] - rank[b.eligibility] || b.score - a.score;
}
