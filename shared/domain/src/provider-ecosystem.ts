import { z } from 'zod';

export type EcoValue = string | string[] | boolean | null;
export type EcoData = Record<string, EcoValue>;
export type EcoOption = { value: string; en: string; ar: string };
export type EcoFieldType =
  | 'text' | 'long' | 'number' | 'money' | 'list' | 'urls' | 'select'
  | 'bool' | 'date' | 'url' | 'email' | 'category' | 'categories'
  | 'currency' | 'offerings' | 'secret';

export interface EcoField {
  key: string;
  en: string;
  ar: string;
  type: EcoFieldType;
  required?: boolean;
  privacy?: 'public' | 'private' | 'secret';
  hint?: [string, string];
  max?: number;
  advanced?: boolean;
  when?: { key: string; in: string[] };
  options?: EcoOption[];
  default?: EcoValue;
}

export interface EcoEntity {
  key: string;
  table: string;
  en: string;
  ar: string;
  singleton: boolean;
  fields: EcoField[];
}

function opts(spec: string): EcoOption[] {
  return spec.split('|').map((part) => {
    const [value = '', en = '', ar = ''] = part.split(':');
    return { value, en, ar };
  });
}

function f(
  key: string,
  en: string,
  ar: string,
  type: EcoFieldType = 'text',
  extra: Partial<Omit<EcoField, 'key' | 'en' | 'ar' | 'type'>> = {}
): EcoField {
  return { key, en, ar, type, ...extra };
}

const priv = { privacy: 'private' as const };
const adv = { advanced: true };
const req = { required: true };
const product = { when: { key: 'kind', in: ['product'] } };
const service = { when: { key: 'kind', in: ['service'] } };

function select(key: string, en: string, ar: string, spec: string, extra: Partial<EcoField> = {}): EcoField {
  return f(key, en, ar, 'select', { options: opts(spec), ...extra });
}

const yesNo = 'yes:Yes:نعم|limited:Limited:محدود|no:No:لا';
const pricing = 'fixed:Fixed price:سعر ثابت|per_unit:Per unit:لكل وحدة|hourly:Hourly:بالساعة|daily:Daily:باليوم|retainer:Retainer:عقد دوري|quote:On request:عند الطلب|tiered:Tiered:شرائح سعرية';
const visibility = select('visibility', 'Visibility', 'الظهور', 'private:Private — Blinkera matching and Operations only:خاص — للمطابقة وفريق العمليات فقط|public:Public:عام', { default: 'private' });

export const providerFamilies = ['manufacturing', 'supply', 'services', 'logistics', 'software', 'construction'] as const;
export type ProviderFamily = (typeof providerFamilies)[number];

export const providerFamilyByType: Record<string, ProviderFamily> = {
  manufacturer: 'manufacturing',
  workshop: 'manufacturing',
  'raw-material-supplier': 'supply',
  'product-supplier': 'supply',
  distributor: 'supply',
  wholesaler: 'supply',
  'trading-company': 'supply',
  'equipment-vendor': 'supply',
  logistics: 'logistics',
  'software-company': 'software',
  'technology-company': 'software',
  construction: 'construction',
  'digital-agency': 'services',
  maintenance: 'services',
  'professional-services': 'services',
  consultant: 'services',
  freelancer: 'services',
  'individual-professional': 'services',
  'service-company': 'services',
  'multi-service': 'services',
  other: 'services'
};

export const additionalProviderTypes = [
  { slug: 'individual-professional', label: 'Individual Professional', description: 'Independent specialist providing professional business services.', suggestedCategorySlugs: ['professional-services'], sortOrder: 120 },
  { slug: 'freelancer', label: 'Freelancer', description: 'Independent professional delivering projects or ongoing services.', suggestedCategorySlugs: ['professional-services', 'technology'], sortOrder: 130 },
  { slug: 'consultant', label: 'Consultant', description: 'Business, technical, or industry consulting.', suggestedCategorySlugs: ['consulting'], sortOrder: 140 },
  { slug: 'wholesaler', label: 'Wholesaler', description: 'Bulk supply to businesses and resellers.', suggestedCategorySlugs: ['suppliers'], sortOrder: 150 },
  { slug: 'trading-company', label: 'Trading Company', description: 'Domestic and international trade in goods.', suggestedCategorySlugs: ['suppliers', 'raw-materials'], sortOrder: 160 },
  { slug: 'service-company', label: 'Service Company', description: 'Business or operational services delivered by a team.', suggestedCategorySlugs: ['professional-services'], sortOrder: 170 },
  { slug: 'technology-company', label: 'Technology Company', description: 'Technology products, systems integration, and IT services.', suggestedCategorySlugs: ['technology'], sortOrder: 180 },
  { slug: 'contractor', label: 'Contractor', description: 'Project contracting and on-site execution.', suggestedCategorySlugs: ['construction', 'engineering'], sortOrder: 190 },
  { slug: 'equipment-vendor', label: 'Equipment Vendor', description: 'Sale or rental of business and industrial equipment.', suggestedCategorySlugs: ['equipment'], sortOrder: 200 },
  { slug: 'multi-service', label: 'Multi-service Business', description: 'Combines several business activities.', suggestedCategorySlugs: [], sortOrder: 210 }
] as const;
providerFamilyByType.contractor = 'construction';

export const providerTypeArabic: Record<string, string> = {
  manufacturer: 'مصنع / جهة تصنيع',
  workshop: 'ورشة',
  'raw-material-supplier': 'مورد مواد خام',
  'product-supplier': 'مورد منتجات',
  distributor: 'موزع / مستورد / مصدر',
  logistics: 'شحن وخدمات لوجستية',
  'software-company': 'شركة برمجيات',
  'digital-agency': 'وكالة تسويق وتصميم',
  construction: 'إنشاءات وهندسة',
  maintenance: 'صيانة ومعدات',
  'professional-services': 'خدمات مهنية',
  other: 'نوع آخر من أنشطة الأعمال',
  'individual-professional': 'محترف مستقل',
  freelancer: 'مستقل',
  consultant: 'مستشار',
  wholesaler: 'تاجر جملة',
  'trading-company': 'شركة تجارية',
  'service-company': 'شركة خدمات',
  'technology-company': 'شركة تكنولوجيا',
  contractor: 'مقاول',
  'equipment-vendor': 'مورد معدات',
  'multi-service': 'نشاط متعدد الخدمات'
};

export const categoryArabic: Record<string, string> = {
  manufacturing: 'التصنيع',
  'apparel-manufacturing': 'تصنيع الملابس',
  'food-processing': 'تصنيع الأغذية',
  'raw-materials': 'المواد الخام',
  suppliers: 'التوريد والتوزيع',
  logistics: 'الخدمات اللوجستية',
  'cold-chain-logistics': 'لوجستيات التبريد',
  technology: 'التكنولوجيا',
  'software-development': 'تطوير البرمجيات',
  'ui-ux-design': 'تصميم واجهات وتجربة المستخدم',
  'digital-marketing': 'التسويق الرقمي',
  'packaging-and-printing': 'التغليف والطباعة',
  construction: 'الإنشاءات',
  'hospitality-fit-out': 'تجهيز المنشآت الفندقية',
  engineering: 'الهندسة',
  accounting: 'المحاسبة',
  'legal-services': 'الخدمات القانونية',
  consulting: 'الاستشارات',
  recruitment: 'التوظيف',
  equipment: 'المعدات',
  'commercial-kitchen-equipment': 'معدات المطابخ التجارية',
  'medical-equipment': 'المعدات الطبية',
  maintenance: 'الصيانة',
  'professional-services': 'الخدمات المهنية',
  'agriculture-supply': 'التوريد الزراعي',
  'renewable-energy': 'الطاقة المتجددة',
  'waste-and-recycling': 'إدارة المخلفات وإعادة التدوير',
  'event-production': 'تنظيم الفعاليات',
  'fashion-product-development': 'تطوير منتجات الأزياء',
  other: 'أخرى'
};

export const defaultCategoryCapabilities: Record<string, string[]> = {
  manufacturing: ['Contract manufacturing', 'Assembly', 'Private labeling', 'Prototyping'],
  'apparel-manufacturing': ['Apparel manufacturing', 'Cut and sew', 'Garment printing', 'Private labeling'],
  'food-processing': ['Food processing', 'Food packaging', 'Private labeling'],
  'raw-materials': ['Material sourcing', 'Bulk supply', 'Fabric sourcing'],
  suppliers: ['Wholesale', 'Distribution', 'Import and export'],
  logistics: ['Freight transport', 'Warehousing', 'Customs clearance', 'Last-mile delivery'],
  'cold-chain-logistics': ['Refrigerated transport', 'Cold storage'],
  technology: ['Systems integration', 'IoT', 'IT infrastructure'],
  'software-development': ['Web development', 'Mobile development', 'API integration', 'Software maintenance'],
  'ui-ux-design': ['UI design', 'UX research', 'Brand design'],
  'digital-marketing': ['Brand strategy', 'Content production', 'Performance marketing'],
  'packaging-and-printing': ['Custom packaging', 'Printing'],
  construction: ['Civil works', 'Fit-out', 'MEP'],
  'hospitality-fit-out': ['Hospitality fit-out', 'Interior installation'],
  engineering: ['Engineering design', 'Technical consulting'],
  accounting: ['Bookkeeping', 'Tax advisory', 'Audit'],
  'legal-services': ['Legal advisory', 'Contract drafting'],
  consulting: ['Business strategy', 'Operations consulting', 'Market research'],
  recruitment: ['Recruitment', 'Staffing'],
  equipment: ['Industrial equipment supply', 'Equipment installation', 'Equipment rental'],
  'commercial-kitchen-equipment': ['Kitchen equipment supply', 'Kitchen installation'],
  'medical-equipment': ['Medical equipment supply', 'Biomedical maintenance'],
  maintenance: ['Preventive maintenance', 'Repair'],
  'professional-services': ['Business process outsourcing', 'Training'],
  'agriculture-supply': ['Agricultural inputs', 'Agricultural equipment'],
  'renewable-energy': ['Solar installation', 'Energy consulting'],
  'waste-and-recycling': ['Waste collection', 'Recycling'],
  'event-production': ['Event planning', 'Audio-visual production'],
  'fashion-product-development': ['Pattern making', 'Fashion sampling'],
  other: []
};

const orgOnly = { when: { key: 'entityKind', in: ['organization'] } };

export const familyCapacityFields: Record<ProviderFamily, EcoField[]> = {
  manufacturing: [
    f('factoryLocations', 'Factory locations', 'مواقع المصانع', 'list'),
    f('productionLines', 'Production lines', 'خطوط الإنتاج', 'list'),
    f('machinery', 'Machinery', 'الآلات', 'list'),
    f('equipment', 'Equipment', 'المعدات', 'list', adv),
    f('productionProcesses', 'Production processes', 'عمليات الإنتاج', 'list'),
    f('materials', 'Material capabilities', 'المواد التي تعمل بها', 'list'),
    f('customization', 'Customization', 'إمكانات التخصيص', 'long', adv),
    select('samples', 'Sample availability', 'توفر العينات', yesNo, adv),
    f('qualityControl', 'Quality-control process', 'إجراءات مراقبة الجودة', 'long'),
    f('certifications', 'Reported certifications', 'الشهادات المصرح بها', 'list', { ...adv, hint: ['Upload certificates in Verification to have them verified.', 'ارفع الشهادات في مركز التحقق لتوثيقها.'] }),
    f('peakSeason', 'Peak-season limitations', 'قيود مواسم الذروة', 'long', adv)
  ],
  supply: [
    f('productCategories', 'Product categories', 'فئات المنتجات', 'list'),
    f('brands', 'Brands distributed', 'العلامات التجارية الموزعة', 'list'),
    select('inventoryStatus', 'Inventory status', 'حالة المخزون', 'in_stock:In stock:متوفر في المخزون|limited:Limited stock:مخزون محدود|on_order:Made or sourced to order:حسب الطلب|out_of_stock:Out of stock:غير متوفر'),
    f('stockQuantities', 'Stock quantities', 'كميات المخزون', 'long', { ...priv, ...adv }),
    f('wholesale', 'Wholesale capabilities', 'إمكانات البيع بالجملة', 'long'),
    f('distributionRegions', 'Distribution regions', 'مناطق التوزيع', 'list'),
    f('deliveryCapabilities', 'Delivery capabilities', 'إمكانات التوصيل', 'long'),
    f('restockingLeadTime', 'Restocking lead time (days)', 'مدة إعادة التخزين (أيام)', 'number', adv),
    f('importExport', 'Import/export capabilities', 'إمكانات الاستيراد والتصدير', 'long', adv)
  ],
  services: [
    f('serviceSpecialties', 'Service specialties', 'تخصصات الخدمة', 'list'),
    f('teamComposition', 'Team composition', 'تكوين الفريق', 'long', adv),
    f('availableProfessionals', 'Available professionals', 'عدد المتخصصين المتاحين', 'number'),
    f('geographicCoverage', 'Geographic coverage', 'التغطية الجغرافية', 'list'),
    f('typicalDuration', 'Typical project duration', 'المدة المعتادة للمشروع', 'text'),
    f('tools', 'Tools and technologies', 'الأدوات والتقنيات', 'list'),
    f('support', 'Support arrangements', 'ترتيبات الدعم', 'long', adv),
    f('serviceLevels', 'Service-level capabilities', 'مستويات الخدمة', 'long', adv)
  ],
  logistics: [
    f('transportModes', 'Transport modes', 'وسائل النقل', 'list'),
    f('fleet', 'Vehicle and fleet capabilities', 'إمكانات المركبات والأسطول', 'long'),
    f('storageCapacity', 'Storage capacity', 'سعة التخزين', 'text'),
    f('warehouses', 'Warehouse locations', 'مواقع المخازن', 'list'),
    f('deliveryCoverage', 'Delivery coverage', 'نطاق التوصيل', 'list'),
    f('cargoTypes', 'Cargo types', 'أنواع البضائع', 'list'),
    f('customs', 'Customs and logistics capabilities', 'إمكانات التخليص والخدمات اللوجستية', 'long'),
    f('operatingConstraints', 'Operating constraints', 'قيود التشغيل', 'long', adv)
  ],
  software: [
    f('technologyStack', 'Technology stack', 'التقنيات المستخدمة', 'list'),
    f('productSpecializations', 'Product specializations', 'تخصصات المنتجات', 'list'),
    f('frameworks', 'Frameworks', 'أطر العمل', 'list'),
    f('integrations', 'Integrations', 'التكاملات', 'list'),
    f('teamCapabilities', 'Team capabilities', 'قدرات الفريق', 'long'),
    f('projectSize', 'Project size', 'حجم المشروعات', 'text'),
    f('softwareSupport', 'Support and maintenance', 'الدعم والصيانة', 'long', adv),
    f('hosting', 'Hosting and deployment', 'الاستضافة والنشر', 'list', adv),
    f('securityEvidence', 'Security and compliance evidence', 'أدلة الأمان والامتثال', 'long', { ...priv, ...adv })
  ],
  construction: [
    f('constructionSpecialties', 'Construction specialties', 'تخصصات الإنشاءات', 'list'),
    f('constructionEquipment', 'Equipment', 'المعدات', 'list'),
    f('workforce', 'Workforce capacity', 'عدد العمالة المتاحة', 'number'),
    f('constructionCoverage', 'Geographic coverage', 'التغطية الجغرافية', 'list'),
    f('projectSizeRange', 'Project size range', 'نطاق حجم المشروعات', 'text'),
    f('safety', 'Safety procedures', 'إجراءات السلامة', 'long'),
    f('licenses', 'Reported licenses and certifications', 'التراخيص والشهادات المصرح بها', 'list', adv),
    f('projectReferences', 'Previous project references', 'مراجع مشروعات سابقة', 'long', { ...priv, ...adv })
  ]
};

export const categoryAttributeFields: Record<string, EcoField[]> = {
  'apparel-manufacturing': [
    f('apparelFabrics', 'Fabrics', 'الأقمشة', 'list'),
    f('apparelGarments', 'Garment types', 'أنواع الملابس', 'list'),
    f('apparelSizing', 'Sizing and finishing', 'المقاسات والتشطيب', 'text', adv)
  ],
  'fashion-product-development': [
    f('fashionDeliverables', 'Fashion development deliverables', 'مخرجات تطوير الأزياء', 'list')
  ],
  'food-processing': [
    f('foodStorage', 'Storage conditions', 'ظروف التخزين', 'text'),
    f('foodSafety', 'Food safety practices', 'ممارسات سلامة الغذاء', 'long'),
    f('foodShelfLife', 'Shelf life', 'مدة الصلاحية', 'text', adv)
  ],
  'raw-materials': [
    f('materialGrades', 'Material grades', 'درجات المواد', 'list')
  ],
  equipment: [
    f('equipmentCondition', 'Equipment condition and origin', 'حالة المعدات ومنشأها', 'text'),
    f('equipmentInstallation', 'Installation and spare parts', 'التركيب وقطع الغيار', 'long', adv)
  ],
  'medical-equipment': [
    f('medicalRegulation', 'Regulatory classifications', 'التصنيفات التنظيمية', 'list')
  ],
  'cold-chain-logistics': [
    f('temperatureRange', 'Temperature range', 'نطاق درجة الحرارة', 'text')
  ],
  'software-development': [
    f('softwarePlatforms', 'Supported platforms', 'المنصات المدعومة', 'list')
  ],
  consulting: [
    f('consultingMethods', 'Consulting methods', 'منهجيات الاستشارات', 'list')
  ],
  'ui-ux-design': [
    f('designDeliverables', 'Design deliverables', 'مخرجات التصميم', 'list')
  ],
  construction: [
    f('constructionCodes', 'Building codes followed', 'أكواد البناء المتبعة', 'list')
  ],
  'renewable-energy': [
    f('energySystems', 'Energy systems', 'أنظمة الطاقة', 'list')
  ],
  'packaging-and-printing': [
    f('packagingMaterials', 'Packaging materials', 'مواد التغليف', 'list')
  ]
};

export function asList(value: EcoValue | undefined): string[] {
  return Array.isArray(value) ? value : [];
}
export function asText(value: EcoValue | undefined): string {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) return value.join(', ');
  return String(value);
}
export function hasValue(value: EcoValue | undefined): boolean {
  if (value === null || value === undefined) return false;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'string') return value.trim().length > 0;
  return true;
}

export interface EcoContext {
  providerType?: string | null;
  secondaryTypes?: string[];
  categories?: string[];
}

export function familiesFor(context: EcoContext): ProviderFamily[] {
  const types = [context.providerType ?? '', ...(context.secondaryTypes ?? [])].filter(Boolean);
  const families = types.map((type) => providerFamilyByType[type] ?? 'services');
  return [...new Set<ProviderFamily>(families.length ? families : ['services'])];
}

export function capacityFieldsFor(context: EcoContext): EcoField[] {
  const fields = [
    ...familiesFor(context).flatMap((family) => familyCapacityFields[family]),
    ...(context.categories ?? []).flatMap((category) => categoryAttributeFields[category] ?? [])
  ];
  return [...new Map(fields.map((field) => [field.key, field])).values()];
}

export function offeringFieldsFor(context: EcoContext): EcoField[] {
  return (context.categories ?? []).flatMap((category) => categoryAttributeFields[category] ?? []);
}

const orgField = (field: EcoField): EcoField => ({ ...field, ...orgOnly });

export const ecoEntities = {
  identity: {
    key: 'identity', table: 'provider_business_identity', en: 'Business identity', ar: 'هوية النشاط', singleton: true,
    fields: [
      select('entityKind', 'Provider account', 'نوع حساب المورد', 'individual:Individual professional:محترف فردي|organization:Organization:مؤسسة', { default: 'organization', required: true }),
      f('displayName', 'Public display name', 'الاسم الظاهر', 'text', { required: true, max: 120 }),
      f('providerTypeSlug', 'Business / provider type', 'نوع النشاط', 'select', { required: true }),
      f('secondaryTypes', 'Additional provider types', 'أنواع إضافية للنشاط', 'list', { ...adv, hint: ['For businesses that combine several activities.', 'للأنشطة التي تجمع بين أكثر من مجال.'] }),
      f('customBusinessType', 'Describe your business type', 'صف نوع نشاطك', 'text', { when: { key: 'providerTypeSlug', in: ['other'] } }),
      orgField(f('legalName', 'Legal business name', 'الاسم القانوني للنشاط', 'text', { ...priv, max: 160 })),
      f('valueProposition', 'Short value proposition', 'القيمة المقدمة باختصار', 'text', { max: 240, hint: ['Example: Contract manufacturer of cotton knitwear for retail brands.', 'مثال: تصنيع الملابس القطنية لصالح علامات تجارة التجزئة.'] }),
      orgField(select('legalEntityType', 'Legal entity type', 'الشكل القانوني', 'llc:Limited liability company:شركة ذات مسؤولية محدودة|joint_stock:Joint-stock company:شركة مساهمة|sole_proprietorship:Sole proprietorship:منشأة فردية|partnership:Partnership:شركة تضامن|nonprofit:Nonprofit:منظمة غير ربحية|other:Other:أخرى', adv)),
      f('yearEstablished', 'Year established / started', 'سنة التأسيس / بدء النشاط', 'number'),
      f('yearsExperience', 'Years of experience', 'سنوات الخبرة', 'number'),
      orgField(select('registrationStatus', 'Business registration status', 'حالة تسجيل النشاط', 'registered:Registered:مسجل|in_progress:Registration in progress:قيد التسجيل|unregistered:Not registered:غير مسجل', priv)),
      orgField(f('registrationNumber', 'Registration number', 'رقم السجل التجاري', 'secret', { privacy: 'secret', max: 120 })),
      f('taxInformation', 'Tax information (only if legally necessary)', 'البيانات الضريبية (عند الضرورة القانونية فقط)', 'secret', { privacy: 'secret', advanced: true, max: 500 }),
      f('websiteUrl', 'Business website', 'الموقع الإلكتروني', 'url', { max: 300 }),
      f('businessEmail', 'Business email', 'البريد الإلكتروني للنشاط', 'email', priv),
      f('businessPhone', 'Business phone', 'هاتف النشاط', 'text', { ...priv, max: 40 }),
      f('socialLinks', 'Social and business links', 'روابط التواصل والأعمال', 'urls', adv),
      f('hqCountry', 'Headquarters country', 'دولة المقر الرئيسي', 'text', { max: 80 }),
      f('hqCity', 'Headquarters city', 'مدينة المقر الرئيسي', 'text', { max: 120 }),
      f('serviceArea', 'Service coverage', 'نطاق الخدمة', 'text', { max: 160, hint: ['Example: Cairo, Giza — or all of Egypt', 'مثال: القاهرة، الجيزة — أو جميع محافظات مصر'] }),
      f('operatingCountries', 'Operating countries and regions', 'الدول والمناطق التي تعمل بها', 'list', { hint: ['Entering a country here includes the entire country. Leave this empty if Service coverage already describes where you work.', 'كتابة اسم دولة هنا تعني تغطية الدولة بالكامل. اترك هذا الحقل فارغًا إذا كان نطاق الخدمة يوضح مناطق عملك بالفعل.'] }),
      f('languages', 'Languages', 'اللغات', 'list'),
      orgField(select('employeeBand', 'Team size', 'حجم الفريق', '1-5:1–5:1–5|6-20:6–20:6–20|21-50:21–50:21–50|51-200:51–200:51–200|201-1000:201–1000:201–1000|1000+:1000+:1000+')),
      f('contactRole', 'Your ownership / contact role', 'صفتك أو دورك في التواصل', 'text', priv)
    ]
  },
  overview: {
    key: 'overview', table: 'provider_professional_overview', en: 'Professional overview', ar: 'النبذة المهنية', singleton: true,
    fields: [
      f('summary', 'Business summary', 'ملخص النشاط', 'long', { max: 800, hint: ['What do you provide, and for whom? Use specific facts.', 'ما الذي تقدمه ولمن؟ اذكر حقائق محددة.'] }),
      f('description', 'Detailed business description', 'وصف تفصيلي للنشاط', 'long', adv),
      f('specializations', 'What do you specialize in?', 'ما تخصصاتك؟', 'list'),
      f('problemsSolved', 'Which problems do you solve?', 'ما المشكلات التي تحلها؟', 'long', { hint: ['Describe a typical business problem and how you address it.', 'صف مشكلة معتادة لدى العملاء وكيف تعالجها.'] }),
      f('industries', 'Industries served', 'القطاعات التي تخدمها', 'list'),
      f('customers', 'Customer types served', 'أنواع العملاء', 'list'),
      f('strengths', 'Competitive strengths', 'نقاط القوة التنافسية', 'long'),
      f('differentiators', 'What makes your business different?', 'ما الذي يميز نشاطك؟', 'long', adv),
      f('typicalProjectSize', 'Typical project size', 'الحجم المعتاد للمشروعات', 'text', { hint: ['Example: 1,000–5,000 units, or projects lasting 6–8 weeks.', 'مثال: من 1000 إلى 5000 وحدة، أو مشروعات مدتها من 6 إلى 8 أسابيع.'] }),
      f('idealCustomer', 'Ideal customer', 'العميل المثالي', 'text', adv),
      select('engagementModel', 'Preferred engagement model', 'نموذج التعاون المفضل', 'project:Project-based:حسب المشروع|recurring:Recurring supply or service:توريد أو خدمة متكررة|retainer:Retainer:عقد دوري|consulting:Consulting:استشارات|mixed:Mixed:متعدد')
    ]
  },
  specializations: {
    key: 'specializations', table: 'provider_specializations', en: 'Categories and specializations', ar: 'التصنيفات والتخصصات', singleton: true,
    fields: [
      f('primaryCategories', 'Primary categories', 'التصنيفات الرئيسية', 'categories'),
      f('secondaryCategories', 'Secondary categories', 'التصنيفات الثانوية', 'categories'),
      f('subcategories', 'Specialized subcategories', 'التصنيفات الفرعية المتخصصة', 'list'),
      f('industryExpertise', 'Industry expertise', 'الخبرة القطاعية', 'list')
    ]
  },
  locations: {
    key: 'locations', table: 'provider_locations', en: 'Branches and locations', ar: 'الفروع والمواقع', singleton: false,
    fields: [
      f('title', 'Location name', 'اسم الموقع', 'text', { ...req, max: 160 }),
      select('kind', 'Location type', 'نوع الموقع', 'branch:Branch:فرع|factory:Factory:مصنع|warehouse:Warehouse:مخزن|office:Office:مكتب|workshop:Workshop:ورشة', { default: 'branch' }),
      f('country', 'Country', 'الدولة', 'text', req),
      f('city', 'City', 'المدينة', 'text', req),
      f('region', 'Region', 'المنطقة', 'text'),
      f('address', 'Street address', 'العنوان التفصيلي', 'text', priv),
      visibility
    ]
  },
  offerings: {
    key: 'offerings', table: 'provider_offerings', en: 'Products and services', ar: 'المنتجات والخدمات', singleton: false,
    fields: [
      select('kind', 'Offering type', 'نوع العرض', 'product:Product:منتج|service:Service:خدمة', { required: true, default: 'product' }),
      f('title', 'Product / service name', 'اسم المنتج / الخدمة', 'text', { ...req, max: 160 }),
      f('category', 'Category', 'التصنيف', 'category', req),
      f('description', 'Description', 'الوصف', 'long', req),
      f('specifications', 'Specifications', 'المواصفات', 'long'),
      f('technicalAttributes', 'Technical attributes', 'الخصائص التقنية', 'list', adv),
      f('variants', 'Variants', 'الخيارات المتاحة', 'list', { ...product, ...adv }),
      f('customization', 'Customization options', 'خيارات التخصيص', 'long', adv),
      f('materials', 'Materials', 'المواد', 'list', product),
      f('qualityStandards', 'Quality standards', 'معايير الجودة', 'list', adv),
      f('models', 'Available models', 'الطرازات المتاحة', 'list', { ...product, ...adv }),
      select('pricingModel', 'Pricing model', 'نموذج التسعير', pricing),
      f('priceMin', 'Indicative minimum price', 'أقل سعر استرشادي', 'money', priv),
      f('priceMax', 'Indicative maximum price', 'أعلى سعر استرشادي', 'money', priv),
      f('currency', 'Currency', 'العملة', 'currency'),
      f('moq', 'Minimum order quantity', 'الحد الأدنى للطلب', 'number', product),
      f('unit', 'Unit', 'الوحدة', 'text', product),
      f('minimumEngagement', 'Minimum service engagement', 'الحد الأدنى للتعاقد على الخدمة', 'text', service),
      f('serviceDeliverables', 'Service deliverables', 'مخرجات الخدمة', 'list', service),
      f('leadTimeDays', 'Lead time (days)', 'مدة التجهيز (أيام)', 'number'),
      f('deliveryTimeDays', 'Production / delivery time (days)', 'مدة الإنتاج / التسليم (أيام)', 'number'),
      select('availability', 'Availability', 'التوفر', 'available:Available:متاح|limited:Limited:محدود|on_request:On request:عند الطلب|unavailable:Unavailable:غير متاح'),
      f('geographicAvailability', 'Geographic availability', 'التوفر الجغرافي', 'list'),
      f('warranty', 'Warranty', 'الضمان', 'text', adv),
      f('support', 'Maintenance / support', 'الصيانة / الدعم', 'long', adv),
      select('customOrders', 'Custom order support', 'دعم الطلبات المخصصة', yesNo, adv),
      f('relatedOfferings', 'Related offerings', 'المنتجات والخدمات المرتبطة', 'offerings', adv),
      f('videoLinks', 'Video links', 'روابط الفيديو', 'urls', adv),
      visibility
    ]
  },
  capabilities: {
    key: 'capabilities', table: 'provider_capability_details', en: 'Capabilities', ar: 'القدرات', singleton: false,
    fields: [
      f('title', 'Capability', 'القدرة', 'text', { ...req, max: 80 }),
      f('category', 'Category', 'التصنيف', 'category'),
      select('kind', 'Capability type', 'نوع القدرة', 'technical:Technical:تقنية|related:Related:مرتبطة|custom:Custom:مخصصة', { default: 'technical' }),
      f('description', 'Description', 'الوصف', 'long'),
      f('relatedCapabilities', 'Related capabilities', 'القدرات المرتبطة', 'list', adv),
      { ...visibility, default: 'public' }
    ]
  },
  capacity: {
    key: 'capacity', table: 'provider_capacity', en: 'Operational capacity', ar: 'الطاقة التشغيلية', singleton: true,
    fields: [
      f('capacityAmount', 'Capacity', 'الطاقة التشغيلية', 'number'),
      select('capacityPeriod', 'Capacity period', 'فترة قياس الطاقة', 'week:Per week:أسبوعيًا|month:Per month:شهريًا|project:Concurrent projects:مشروعات متزامنة|shipment:Per shipment:لكل شحنة', { default: 'month' }),
      f('capacityUnit', 'Capacity unit', 'وحدة قياس الطاقة', 'text', { hint: ['Example: units, meters, projects, tons.', 'مثال: وحدة، متر، مشروع، طن.'] }),
      f('utilization', 'Current utilization (%)', 'نسبة الاستخدام الحالية (%)', 'number', priv),
      f('moq', 'Minimum order / engagement quantity', 'الحد الأدنى لكمية الطلب', 'number'),
      f('maxOrder', 'Maximum order / engagement quantity', 'الحد الأقصى لكمية الطلب', 'number'),
      f('leadTimeDays', 'Typical lead time (days)', 'مدة التنفيذ المعتادة (أيام)', 'number'),
      f('deliveryTerms', 'Delivery methods supported', 'طرق التسليم المدعومة', 'list', adv)
    ]
  },
  availability: {
    key: 'availability', table: 'provider_availability', en: 'Availability', ar: 'التوفر', singleton: true,
    fields: [
      select('status', 'Current availability', 'التوفر الحالي', 'available:Available for new projects:متاح لمشروعات جديدة|limited:Limited availability:توفر محدود|fully_booked:Fully booked:محجوز بالكامل|unavailable:Temporarily unavailable:غير متاح مؤقتًا|quotations_only:Accepting quotations only:قبول طلبات عروض الأسعار فقط', { required: true }),
      f('urgent', 'Accepting urgent requests', 'قبول الطلبات العاجلة', 'bool'),
      f('nextAvailable', 'Expected next availability', 'موعد التوفر المتوقع', 'date'),
      f('productionSchedule', 'Production / work schedule', 'جدول الإنتاج / العمل', 'long', priv),
      f('currentCapacity', 'Current available capacity', 'الطاقة المتاحة حاليًا', 'number')
    ]
  },
  commercial: {
    key: 'commercial', table: 'provider_commercial_preferences', en: 'Commercial preferences', ar: 'التفضيلات التجارية', singleton: true,
    fields: [
      f('preferredProjectSize', 'Preferred project size', 'حجم المشروع المفضل', 'text', priv),
      f('minimumValue', 'Minimum engagement value', 'الحد الأدنى لقيمة التعاقد', 'money', priv),
      f('maximumValue', 'Maximum engagement value', 'الحد الأقصى لقيمة التعاقد', 'money', priv),
      f('indicativePrices', 'Indicative price ranges', 'نطاقات الأسعار الاسترشادية', 'long', priv),
      select('pricingMethod', 'Pricing method', 'طريقة التسعير', pricing, priv),
      f('currencies', 'Preferred currencies', 'العملات المفضلة', 'list', priv),
      f('paymentTerms', 'Accepted payment terms', 'شروط الدفع المقبولة', 'list', priv),
      f('advancePayment', 'Advance payment preference (%)', 'نسبة الدفعة المقدمة المفضلة (%)', 'number', priv),
      f('creditTerms', 'Credit terms', 'شروط الائتمان', 'text', { ...priv, ...adv }),
      f('moq', 'Minimum order quantity', 'الحد الأدنى للطلب', 'number', priv),
      f('deliveryTerms', 'Delivery terms', 'شروط التسليم', 'long', priv),
      f('warrantyTerms', 'Warranty terms', 'شروط الضمان', 'long', priv),
      f('contractPreferences', 'Contract preferences', 'تفضيلات العقود', 'long', { ...priv, ...adv }),
      f('geographicRestrictions', 'Geographic restrictions', 'القيود الجغرافية', 'list', priv),
      f('industries', 'Industries served', 'القطاعات المخدومة', 'list', priv),
      f('customerTypes', 'Preferred customer types', 'أنواع العملاء المفضلة', 'list', priv),
      f('leadTimeDays', 'Expected lead time (days)', 'مدة التنفيذ المتوقعة (أيام)', 'number', priv)
    ]
  },
  experience: {
    key: 'experience', table: 'provider_experience_details', en: 'Work history', ar: 'سجل الأعمال', singleton: false,
    fields: [
      f('title', 'Project title', 'عنوان المشروع', 'text', { ...req, max: 160 }),
      select('projectType', 'Project type', 'نوع المشروع', 'completed:Completed project:مشروع مكتمل|ongoing:Ongoing project:مشروع جارٍ|manufacturing:Manufacturing experience:خبرة تصنيع|supply_contract:Supply contract:عقد توريد|service:Service engagement:تقديم خدمة|consulting:Consulting assignment:مهمة استشارية|installation:Installation:تركيب|maintenance:Maintenance work:أعمال صيانة|technical:Technical implementation:تنفيذ تقني|long_term:Long-term business relationship:علاقة عمل طويلة الأمد', { required: true, default: 'completed' }),
      f('category', 'Category', 'التصنيف', 'category'),
      f('clientIndustry', 'Client industry', 'قطاع العميل', 'text'),
      f('description', 'Project description', 'وصف المشروع', 'long', req),
      f('scope', 'Work scope', 'نطاق العمل', 'long'),
      f('delivered', 'Products / services delivered', 'المنتجات / الخدمات المقدمة', 'list'),
      f('responsibilities', 'Responsibilities', 'المسؤوليات', 'long', adv),
      f('technologies', 'Technologies or materials used', 'التقنيات أو المواد المستخدمة', 'list'),
      f('scale', 'Quantity or scale', 'الكمية أو حجم العمل', 'text'),
      f('quantity', 'Numeric quantity', 'الكمية العددية', 'number', adv),
      f('budgetRange', 'Project budget range', 'نطاق ميزانية المشروع', 'text', { ...priv, ...adv }),
      f('location', 'Project location', 'موقع المشروع', 'text'),
      f('startDate', 'Start date', 'تاريخ البدء', 'date'),
      f('completionDate', 'Completion date', 'تاريخ الانتهاء', 'date'),
      f('teamSize', 'Team size', 'حجم الفريق', 'number', adv),
      f('challenges', 'Challenges solved', 'التحديات التي تم حلها', 'long', adv),
      f('outcomes', 'Outcomes', 'النتائج', 'long'),
      f('measurableResults', 'Measurable results', 'النتائج القابلة للقياس', 'long', adv),
      f('videoLinks', 'Video links', 'روابط الفيديو', 'urls', adv),
      f('relatedOfferings', 'Related products / services', 'المنتجات / الخدمات المرتبطة', 'offerings', adv),
      f('clientName', 'Client name', 'اسم العميل', 'secret', { privacy: 'secret' }),
      f('clientReference', 'Client reference', 'مرجع العميل', 'secret', { privacy: 'secret', advanced: true, max: 1000 }),
      select('confidentiality', 'Confidentiality', 'السرية', 'standard:Standard:عادي|confidential:Confidential — anonymized summary only:سري — ملخص مجهول الهوية فقط', { default: 'standard' }),
      f('publicSummary', 'Anonymized public summary', 'ملخص عام مجهول الهوية', 'long', { when: { key: 'confidentiality', in: ['confidential'] }, hint: ['Do not include client names or identifying details.', 'لا تذكر أسماء العملاء أو تفاصيل تكشف هويتهم.'] }),
      visibility
    ]
  },
  portfolio: {
    key: 'portfolio', table: 'provider_portfolio_details', en: 'Portfolio and case studies', ar: 'معرض الأعمال ودراسات الحالة', singleton: false,
    fields: [
      f('title', 'Title', 'العنوان', 'text', { ...req, max: 160 }),
      select('kind', 'Portfolio type', 'نوع العمل', 'product_sample:Product sample:عينة منتج|manufacturing_batch:Manufacturing batch:دفعة تصنيع|construction:Construction project:مشروع إنشائي|software:Software product:منتج برمجي|service:Service result:نتيجة خدمة|design:Design work:عمل تصميمي|installation:Equipment installation:تركيب معدات|logistics:Logistics operation:عملية لوجستية|consulting:Consulting outcome:نتيجة استشارية|before_after:Before / after:قبل / بعد|case_study:Case study:دراسة حالة|other:Other:أخرى', { default: 'case_study' }),
      f('category', 'Category', 'التصنيف', 'category'),
      f('industry', 'Industry', 'القطاع', 'text', { max: 120 }),
      f('description', 'Description', 'الوصف', 'long', req),
      f('caseStudy', 'Case study', 'دراسة الحالة', 'long', adv),
      f('outcomes', 'Outcomes', 'النتائج', 'long'),
      f('capabilities', 'Related capabilities', 'القدرات المرتبطة', 'list'),
      f('relatedOfferings', 'Related products / services', 'المنتجات / الخدمات المرتبطة', 'offerings', adv),
      f('videoLinks', 'Video links', 'روابط الفيديو', 'urls', adv),
      f('externalUrl', 'External link', 'رابط خارجي', 'url', { ...adv, max: 500 }),
      visibility
    ]
  },
  testimonials: {
    key: 'testimonials', table: 'provider_testimonials', en: 'Testimonials and achievements', ar: 'الشهادات والإنجازات', singleton: false,
    fields: [
      select('kind', 'Type', 'النوع', 'testimonial:Testimonial:شهادة عميل|achievement:Achievement:إنجاز', { required: true, default: 'achievement' }),
      f('title', 'Title', 'العنوان', 'text', { ...req, max: 160 }),
      f('description', 'Details', 'التفاصيل', 'long', req),
      f('attribution', 'Attribution (with permission)', 'نسبة الشهادة (بعد الحصول على إذن)', 'text'),
      visibility
    ]
  },
  documents: {
    key: 'documents', table: 'provider_document_details', en: 'Certifications and documents', ar: 'الشهادات والمستندات', singleton: false,
    fields: [
      f('title', 'Document / certification name', 'اسم المستند / الشهادة', 'text', { ...req, max: 160, privacy: 'private' }),
      select('documentKind', 'Document type', 'نوع المستند', 'business_registration:Business registration:السجل التجاري|tax_document:Tax registration:التسجيل الضريبي|industry_license:Industry license:ترخيص نشاط|quality_certificate:Quality certification:شهادة جودة|iso_certificate:ISO certificate:شهادة ISO|industry_certification:Industry certification:شهادة قطاعية|product_compliance:Product compliance:مطابقة المنتج|professional_license:Professional qualification:مؤهل مهني|insurance:Insurance:تأمين|safety:Safety certificate:شهادة سلامة|export_import:Export / import documentation:مستندات تصدير / استيراد|authorized_distributor:Authorized distributor:موزع معتمد|identity:Identity:إثبات هوية|other:Other:أخرى', { required: true, privacy: 'private' }),
      f('issuingAuthority', 'Issuing authority', 'جهة الإصدار', 'text', priv),
      f('documentNumber', 'Document number', 'رقم المستند', 'secret', { privacy: 'secret', max: 120 }),
      f('issueDate', 'Issue date', 'تاريخ الإصدار', 'date', priv),
      f('expirationDate', 'Expiration date', 'تاريخ الانتهاء', 'date', priv),
      f('notes', 'Notes for Operations', 'ملاحظات لفريق العمليات', 'long', { ...priv, max: 500 }),
      f('showCredential', 'Show verified credential name and issuer publicly', 'إظهار اسم الشهادة الموثقة وجهة إصدارها للعامة', 'bool', { default: true })
    ]
  }
} satisfies Record<string, EcoEntity>;

export type EcoEntityKey = keyof typeof ecoEntities;
export const ecoEntityKeys = Object.keys(ecoEntities) as EcoEntityKey[];
export function isEcoEntityKey(value: string): value is EcoEntityKey {
  return Object.prototype.hasOwnProperty.call(ecoEntities, value);
}
export function entityDef(key: EcoEntityKey): EcoEntity {
  return ecoEntities[key];
}

export function fieldVisible(field: EcoField, data: EcoData): boolean {
  if (!field.when) return true;
  const value = data[field.when.key];
  return typeof value === 'string' && field.when.in.includes(value);
}

export function safeHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === 'https:' || url.protocol === 'http:') && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export class EcoValidationError extends Error {
  constructor(public readonly field: string, message: string) {
    super(message);
    this.name = 'EcoValidationError';
  }
}

export function validateEcoFields(
  fields: EcoField[],
  input: unknown,
  options: { partial?: boolean; existing?: EcoData } = {}
): EcoData {
  const parsed = z.record(z.string(), z.unknown()).safeParse(input);
  if (!parsed.success) throw new EcoValidationError('', 'Invalid data.');
  const raw = parsed.data;
  const byKey = new Map(fields.map((field) => [field.key, field]));
  for (const key of Object.keys(raw)) {
    if (!byKey.has(key)) throw new EcoValidationError(key, `Unknown field: ${key}`);
  }
  const result: EcoData = options.partial ? { ...(options.existing ?? {}) } : {};
  for (const field of fields) {
    if (!(field.key in raw)) {
      if (!options.partial && field.default !== undefined) result[field.key] = field.default;
      continue;
    }
    const value = raw[field.key];
    const fail = (message: string): never => {
      throw new EcoValidationError(field.key, `${field.en}: ${message}`);
    };
    if (value === null || value === '' || (Array.isArray(value) && value.length === 0)) {
      result[field.key] = ['list', 'urls', 'categories', 'offerings'].includes(field.type) ? [] : null;
      continue;
    }
    if (field.type === 'bool') {
      if (typeof value !== 'boolean') fail('expected true or false.');
      result[field.key] = value as boolean;
      continue;
    }
    if (['list', 'urls', 'categories', 'offerings'].includes(field.type)) {
      if (!Array.isArray(value)) fail('expected a list.');
      const list = value as unknown[];
      if (list.length > 50) fail('maximum 50 entries.');
      const cleaned: string[] = [];
      for (const item of list) {
        if (typeof item !== 'string') fail('each entry must be text.');
        const text = (item as string).trim();
        if (!text) continue;
        if (text.length > 500) fail('entry is too long.');
        if (field.type === 'urls' && !safeHttpUrl(text)) fail('enter valid http or https links.');
        if (field.type === 'offerings' && !z.uuid().safeParse(text).success) fail('invalid related offering.');
        if (!cleaned.includes(text)) cleaned.push(text);
      }
      result[field.key] = cleaned;
      continue;
    }
    let text: string;
    if ((field.type === 'number' || field.type === 'money') && typeof value === 'number' && Number.isFinite(value)) {
      text = String(value);
    } else if (typeof value === 'string') {
      text = value.trim();
    } else {
      return fail('invalid value.');
    }
    const max = field.max ?? (field.type === 'long' ? 4000 : field.type === 'secret' ? 500 : 300);
    if (text.length > max) fail(`maximum ${max} characters.`);
    if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(text)) fail('contains invalid characters.');
    if (field.type === 'number' && !/^\d{1,12}(\.\d{1,3})?$/.test(text)) fail('enter a non-negative number.');
    if (field.type === 'money' && !/^\d{1,12}(\.\d{1,2})?$/.test(text)) fail('enter a valid amount with up to two decimals.');
    if (field.type === 'url' && !safeHttpUrl(text)) fail('enter a valid http or https link.');
    if (field.type === 'email' && !z.email().safeParse(text).success) fail('enter a valid email address.');
    if (field.type === 'date' && !validDate(text)) fail('enter a valid date.');
    if (field.type === 'currency') {
      text = text.toUpperCase();
      if (!/^[A-Z]{3}$/.test(text)) fail('enter a three-letter currency code.');
    }
    if (field.type === 'select' && field.options && !field.options.some((option) => option.value === text)) {
      fail('select a valid option.');
    }
    result[field.key] = text;
  }
  for (const field of fields) {
    if (field.required && fieldVisible(field, result) && !hasValue(result[field.key])) {
      throw new EcoValidationError(field.key, `${field.en} is required.`);
    }
  }
  return result;
}

function numeric(data: EcoData, key: string): number | null {
  const value = data[key];
  if (typeof value !== 'string' || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function validateEcoConsistency(entity: EcoEntityKey, data: EcoData, now = new Date()): void {
  const fail = (field: string, message: string): never => {
    throw new EcoValidationError(field, message);
  };
  const range = (min: string, max: string) => {
    const a = numeric(data, min);
    const b = numeric(data, max);
    if (a !== null && b !== null && a > b) fail(max, 'The maximum value must be greater than or equal to the minimum value.');
  };
  range('priceMin', 'priceMax');
  range('moq', 'maxOrder');
  range('minimumValue', 'maximumValue');
  for (const key of ['utilization', 'advancePayment']) {
    const value = numeric(data, key);
    if (value !== null && value > 100) fail(key, 'Percentage cannot exceed 100.');
  }
  if (entity === 'identity') {
    const year = numeric(data, 'yearEstablished');
    if (year !== null && (!Number.isInteger(year) || year < 1800 || year > now.getUTCFullYear())) {
      fail('yearEstablished', 'Enter a valid year.');
    }
    const years = numeric(data, 'yearsExperience');
    if (years !== null && years > 200) fail('yearsExperience', 'Enter a valid number of years.');
    const phone = asText(data.businessPhone);
    if (phone && !/^[+\d\s().-]{6,40}$/.test(phone)) fail('businessPhone', 'Enter a valid phone number.');
  }
  if (entity === 'offerings' && (hasValue(data.priceMin) || hasValue(data.priceMax)) && !hasValue(data.currency)) {
    fail('currency', 'Currency is required when a price is provided.');
  }
  if (entity === 'specializations') {
    const primary = asList(data.primaryCategories);
    if (asList(data.secondaryCategories).some((category) => primary.includes(category))) {
      fail('secondaryCategories', 'A category cannot be both primary and secondary.');
    }
  }
  if (entity === 'commercial') {
    for (const currency of asList(data.currencies)) {
      if (!/^[A-Z]{3}$/.test(currency)) fail('currencies', 'Use uppercase three-letter currency codes, such as EGP or USD.');
    }
  }
  const start = asText(data.startDate) || asText(data.issueDate);
  const end = asText(data.completionDate) || asText(data.expirationDate);
  if (start && end && end < start) fail('completionDate', 'The end date cannot precede the start date.');
  if (entity === 'experience') {
    const today = now.toISOString().slice(0, 10);
    if (start && start > today) fail('startDate', 'Work history cannot start in the future.');
    if (end && end > today) fail('completionDate', 'A completed project cannot have a future completion date.');
  }
  if (entity === 'documents') {
    const issued = asText(data.issueDate);
    if (issued && issued > now.toISOString().slice(0, 10)) fail('issueDate', 'Issue date cannot be in the future.');
  }
}

export const ecoOnboardingSteps = [
  { key: 'identity', en: 'Identity and business type', ar: 'الهوية ونوع النشاط', optional: false },
  { key: 'categories', en: 'Categories and overview', ar: 'التصنيفات والنبذة', optional: false },
  { key: 'offerings', en: 'Products and services', ar: 'المنتجات والخدمات', optional: true },
  { key: 'capabilities', en: 'Capabilities and capacity', ar: 'القدرات والطاقة', optional: true },
  { key: 'experience', en: 'Work history and portfolio', ar: 'سجل الأعمال والمعرض', optional: true },
  { key: 'commercial', en: 'Coverage and commercial terms', ar: 'نطاق العمل والشروط التجارية', optional: true },
  { key: 'documents', en: 'Supporting documents', ar: 'المستندات الداعمة', optional: true },
  { key: 'review', en: 'Review and preview', ar: 'المراجعة والمعاينة', optional: false }
] as const;

export type DocumentState = 'not_submitted' | 'submitted' | 'under_review' | 'verified' | 'rejected' | 'expired' | 'requires_renewal';

export function documentState(
  doc: { status: string; expirationDate?: string | null } | null,
  now = new Date()
): DocumentState {
  if (!doc) return 'not_submitted';
  if (doc.status === 'expired') return 'expired';
  if (doc.expirationDate) {
    const end = new Date(`${doc.expirationDate.slice(0, 10)}T23:59:59Z`).getTime();
    if (Number.isFinite(end)) {
      if (end < now.getTime()) return 'expired';
      if ((doc.status === 'accepted' || doc.status === 'verified') && end - now.getTime() <= 30 * 86400000) {
        return 'requires_renewal';
      }
    }
  }
  switch (doc.status) {
    case 'accepted':
    case 'verified':
      return 'verified';
    case 'submitted':
      return 'submitted';
    case 'under_review':
      return 'under_review';
    case 'rejected':
      return 'rejected';
    case 'requires_renewal':
      return 'requires_renewal';
    default:
      return 'not_submitted';
  }
}

export function freshness(updatedAt: string | Date | null | undefined, now = new Date()): 'fresh' | 'aging' | 'stale' | 'unknown' {
  if (!updatedAt) return 'unknown';
  const time = new Date(updatedAt).getTime();
  if (!Number.isFinite(time)) return 'unknown';
  const days = (now.getTime() - time) / 86400000;
  if (days <= 30) return 'fresh';
  if (days <= 90) return 'aging';
  return 'stale';
}

export function durationDays(start: EcoValue | undefined, end: EcoValue | undefined): number | null {
  const a = asText(start);
  const b = asText(end);
  if (!a || !b) return null;
  return Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / 86400000));
}
