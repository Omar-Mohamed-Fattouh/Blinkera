export type FocusedCategory = {
  slug: string;
  en: string;
  ar: string;
};

export const categoryLabels: Record<string, { en: string; ar: string }> = {
  manufacturing: { en: 'Manufacturing', ar: 'التصنيع' },
  'apparel-manufacturing': { en: 'Garment manufacturing', ar: 'تصنيع الملابس' },
  'food-processing': { en: 'Food processing', ar: 'التصنيع الغذائي' },
  'raw-materials': { en: 'Materials sourcing', ar: 'توريد المواد' },
  suppliers: { en: 'Supplies', ar: 'توريد المستلزمات' },
  logistics: { en: 'Logistics', ar: 'النقل واللوجستيات' },
  'cold-chain-logistics': { en: 'Cold-chain logistics', ar: 'النقل والتخزين المبرد' },
  technology: { en: 'Technology', ar: 'التكنولوجيا' },
  'software-development': { en: 'Software development', ar: 'تطوير البرمجيات' },
  'ui-ux-design': { en: 'Design', ar: 'التصميم' },
  'digital-marketing': { en: 'Marketing', ar: 'التسويق' },
  'packaging-and-printing': { en: 'Packaging and printing', ar: 'التغليف والطباعة' },
  construction: { en: 'Construction', ar: 'الإنشاءات والتشطيبات' },
  'hospitality-fit-out': { en: 'Hospitality fit-out', ar: 'تجهيز المنشآت الفندقية والضيافة' },
  engineering: { en: 'Engineering', ar: 'الخدمات الهندسية' },
  accounting: { en: 'Accounting', ar: 'المحاسبة' },
  'legal-services': { en: 'Legal services', ar: 'الخدمات القانونية' },
  consulting: { en: 'Consulting', ar: 'الاستشارات' },
  recruitment: { en: 'Recruitment', ar: 'التوظيف' },
  equipment: { en: 'Equipment', ar: 'المعدات' },
  'commercial-kitchen-equipment': { en: 'Commercial kitchen equipment', ar: 'معدات المطابخ التجارية' },
  'medical-equipment': { en: 'Medical equipment', ar: 'المعدات الطبية' },
  maintenance: { en: 'Maintenance', ar: 'الصيانة' },
  'professional-services': { en: 'Professional services', ar: 'الخدمات المهنية' },
  'agriculture-supply': { en: 'Agricultural supplies', ar: 'المستلزمات الزراعية' },
  'renewable-energy': { en: 'Renewable energy', ar: 'الطاقة المتجددة' },
  'waste-and-recycling': { en: 'Waste and recycling', ar: 'إدارة المخلفات وإعادة التدوير' },
  'event-production': { en: 'Events and media', ar: 'الفعاليات والإنتاج الإعلامي' },
  'fashion-product-development': { en: 'Fashion product development', ar: 'تصميم الملابس وتطوير المنتج' },
  other: { en: 'Other services', ar: 'خدمات أخرى' }
};

export function normalizeCategoryText(value: string): string {
  return value.toLowerCase()
    .replace(/[\u064b-\u0652\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي');
}

// Ordered from specific services to broader product categories.
const focusedRules: Array<[string, RegExp]> = [
  ['maintenance', /صيان|اصلاح|\bmaintenance\b|\brepair/],
  ['recruitment', /توظيف|استقطاب|\brecruit|\bhiring\b|\bstaffing\b/],
  ['consulting', /دراس(?:ه|ات) (?:ال)?جدوي|ابحاث (?:ال)?سوق|استشار|الاستعداد للتصدير|\bfeasibility\b|\bmarket research\b|\bconsult/],
  ['waste-and-recycling', /اعاده (?:ال)?تدوير|مخلفات|معالجه (?:ال)?مياه|\brecycl|\bwaste management\b|\bwaste collection\b/],
  ['renewable-energy', /طاق(?:ه|ات) (?:ال)?شمسي|الواح (?:ال)?شمسي|طاقه متجدده|\bsolar\b|\bphotovoltaic\b|\brenewable\b/],
  ['commercial-kitchen-equipment', /معدات (?:ال)?مطبخ|معدات (?:ال)?مطابخ|ماكينات (?:ال)?قهوه|ماكينه (?:ال)?قهوه|\bcommercial kitchen\b|\bkitchen equipment\b|\bcoffee machines?\b|\bespresso machines?\b/],
  ['medical-equipment', /اجهزه (?:ال)?(?:عيادات|طبيه)|معدات (?:ال)?طبيه|اسره (?:ال)?.*مستشفيات|اسره ومستلزمات|مستلزمات (?:ال)?طبيه|\bmedical equipment\b|\bmedical supplies\b|\bdental\b.*\bequipment\b|\bhospital beds\b|\blab equipment\b/],
  ['equipment', /ماكينات|ماكينه|مولدات|مولد كهرباء|\bmachinery\b|\bmachines?\b|\bgenerators?\b/],
  ['ui-ux-design', /تجربه (?:ال)?مستخدم|واجهات (?:ال)?مستخدم|تصميم (?:ال)?هويه|هويه (?:ال)?بصريه|\buser experience\b|\bux\b|\bui\/ux\b|\bbrand identity\b|\bwireframes?\b/],
  ['fashion-product-development', /باترون|تصميم (?:ال)?ملابس|تصميم (?:ال)?ازياء|\bfashion (?:design|patterns?)|\bpattern making\b|\btech packs?\b/],
  ['software-development', /برمج|تطبيقات|تطبيق|مواقع|موقع (?:ال)?الكتروني|متاجر (?:ال)?الكترونيه|متجر (?:ال)?الكتروني|انظمه اداره|نظام اداره|نظام (?:ال)?مخزون|نظام (?:ال)?حجز|\bsoftware\b|\bwebsites?\b|\bmobile app|\bweb app|\bsaas\b|\berp\b|\be-?commerce\b|\binventory and sales systems?\b|\bmanagement systems?\b|\bbooking system\b/],
  ['technology', /كاميرات|شبكات (?:ال)?(?:كمبيوتر|اتصال)|تركيب شبكات|انترنت الاشياء|حساسات|مراقبه الري|\bsecurity cameras?\b|\bcctv\b|\biot\b|\bsensors?\b|\bnetwork.*installation\b|\bhardware\b/],
  ['cold-chain-logistics', /نقل (?:ال)?مبرد|النقل المبرد|تخزين (?:ال)?مبرد|ثلاجات|سلسله (?:ال)?تبريد|\brefrigerated\b|\bcold[- ](?:chain|storage)\b|\bfrozen (?:food )?(?:transport|logistics)\b/],
  ['logistics', /نقل (?:ال)?بضائع|توصيل|تخليص (?:ال)?جمركي|شحن|تخزين (?:ال)?بضائع|اداره (?:ال)?مخازن|لوجست|\bfreight\b|\blogistics\b|\bcustoms clearance\b|\bwarehousing\b|\blast[- ]mile\b|\bcourier\b|\bshipping\b/],
  ['accounting', /محاسب|مسك (?:ال)?دفاتر|اقرارات (?:ال)?ضريبي|اداره (?:ال)?مرتبات|ضرائب|\baccounting\b|\bbookkeeping\b|\bpayroll\b|\btax (?:returns?|filing)\b/],
  ['legal-services', /قانون|محام|تاسيس (?:ال)?شركات|تاسيس شركه|صياغه (?:ال)?عقود|تسجيل (?:ال)?علامات|\blegal\b|\blawyer\b|\btrademark\b|\bcompany formation\b/],
  ['professional-services', /تدريب|ترجم|ادخال (?:ال)?بيانات|\btraining\b|\btranslation\b|\bdata entry\b/],
  ['event-production', /مؤتمرات|تنظيم (?:ال)?(?:معارض|فعاليات|حفلات)|فعاليات|فيديوهات (?:ال)?تعريفيه|\bconferences?\b|\bexhibitions?\b|\bevents?\b|\bcorporate video/],
  ['digital-marketing', /تسويق|حملات (?:ال)?اعلاني|تصوير (?:ال)?منتجات|صناعه (?:ال)?محتوي|سوشيال|\bdigital marketing\b|\badvertising\b|\bsocial media\b|\bproduct photography\b|\bseo\b/],
  ['suppliers', /ادوات (?:ال)?نظافه|مستلزمات (?:ال)?(?:مكاتب|مدارس|ملابس)|ادوات (?:ال)?مكتبيه|\bcleaning supplies\b|\boffice (?:and school )?supplies\b|\bschool supplies\b|\bgarment accessories\b/],
  ['other', /خدمات (?:ال)?تنظيف|تنظيف (?:ال)?منشات|تنسيق (?:ال)?حدائق|\bcleaning services?\b|\bfacility cleaning\b|\blandscaping\b|\bgardening\b/],
  ['food-processing', /تمور|منتجات (?:ال)?مجففه|جبن|البان|تحميص|مخبوزات|توابل|اعشاب|تصنيع (?:ال)?غذائي|عصير|\bdried fruit|\bdairy\b|\bcoffee roasting\b|\bbakery\b|\bspices\b|\bfood processing\b|\bfood manufacturing\b|\bjuice\b/],
  ['agriculture-supply', /اسمده|بذور|شتلات|شبكات (?:ال)?ري|ري بالتنقيط|اعلاف|صوبات|\bfertili[sz]ers?\b|\bseeds\b|\bseedlings\b|\birrigation\b|\bgreenhouses?\b|\banimal feed\b/],
  ['raw-materials', /توريد (?:ال)?اقمشه|اقمشه|خيوط|غزل|حبيبات (?:ال)?بلاستيك|مواد (?:ال)?خام|\bfabrics?\b|\byarn\b|\bresin\b|\braw materials?\b/],
  ['packaging-and-printing', /تغليف|طباعه|كرتون|اكياس|عبوات|ملصقات|\bpackaging\b|\bprinting\b|\bprinted\b|\bcartons?\b|\bpaper bags?\b|\blabels?\b/],
  ['hospitality-fit-out', /تجهيز (?:ال)?(?:مقاهي|مطاعم|فنادق)|تجديد (?:ال)?(?:غرف|فنادق)|تشطيب (?:ال)?(?:كافيه|مطعم)|\b(?:cafe|restaurant|hotel|hospitality|kitchen) (?:room )?(?:fit[- ]?out|renovation|interior)\b/],
  ['engineering', /تصميم (?:ال)?انشائي|اشراف (?:ال)?هندسي|هندسه|هندسي|\bengineering\b|\bstructural design\b/],
  ['construction', /تشطيب|كهرباء|سباكه|انشاء|بناء|مقاولات|ترميم|\bconstruction\b|\bplumbing\b|\brenovation\b|\bfinishing\b|\bcivil works\b/],
  ['apparel-manufacturing', /ملابس|تيشرت|تيشيرت|يونيفورم|زي (?:ال)?مدرسي|خياطه|احذيه|\bclothing\b|\bapparel\b|\bgarments?\b|\bt-?shirts?\b|\buniforms?\b|\bworkwear\b|\bfootwear\b/],
  ['manufacturing', /تصنيع|اثاث|سيراميك|فخار|هياكل (?:ال)?معدنيه|\bmanufactur|\bfabrication\b|\bfurniture\b|\bceramics?\b|\bpottery\b/]
];

/**
 * Classify the buyer's explicit "Product or service" field.
 * Secondary details such as location, company name, or materials do not override it.
 */
export function classifyFocusedProduct(product: string): FocusedCategory | null {
  const text = normalizeCategoryText(product);
  if (!text.trim()) return null;
  for (const [slug, pattern] of focusedRules) {
    if (pattern.test(text)) {
      const labels = categoryLabels[slug]!;
      return { slug, ...labels };
    }
  }
  return null;
}
