export const providerSections = [
  { key: 'overview', en: 'Overview', ar: 'نظرة عامة', group: 'business' },
  { key: 'onboarding', en: 'Guided setup', ar: 'الإعداد الموجّه', group: 'business' },
  { key: 'profile', en: 'Business profile', ar: 'ملف النشاط', group: 'business' },
  { key: 'catalog', en: 'Products and services', ar: 'المنتجات والخدمات', group: 'business' },
  { key: 'capabilities', en: 'Capabilities and capacity', ar: 'القدرات والطاقة التشغيلية', group: 'business' },
  { key: 'experience', en: 'Work history', ar: 'سجل الأعمال', group: 'business' },
  { key: 'portfolio', en: 'Portfolio', ar: 'معرض الأعمال', group: 'business' },
  { key: 'verification', en: 'Verification', ar: 'التحقق والتوثيق', group: 'business' },
  { key: 'commercial', en: 'Commercial preferences', ar: 'التفضيلات التجارية', group: 'business' },
  { key: 'opportunities', en: 'Opportunities', ar: 'الفرص', group: 'work' },
  { key: 'deals', en: 'Proposals and agreements', ar: 'العروض والاتفاقيات', group: 'work' },
  { key: 'assistant', en: 'AI assistant', ar: 'المساعد الذكي', group: 'work' },
  { key: 'reputation', en: 'Reputation', ar: 'التقييمات والسمعة', group: 'work' },
  { key: 'billing', en: 'Provider billing', ar: 'فواتير المورد', group: 'settings' },
  { key: 'settings', en: 'Team and settings', ar: 'الفريق والإعدادات', group: 'settings' }
] as const;

export type ProviderSection = (typeof providerSections)[number]['key'];
