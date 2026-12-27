import {
  asList, asText, categoryArabic, categoryAttributeFields, durationDays, entityDef,
  familyCapacityFields, hasValue, providerTypeArabic, safeHttpUrl,
  type EcoData, type EcoEntityKey, type EcoField, type EcoValue, type ProviderFamily
} from '@blinkera/domain/provider-ecosystem';
import { getProviderType } from '@blinkera/domain/provider-types';
import type { EcoLocale, EcoResult, Serialized } from './common';
import type { PublicProviderProfile } from '@blinkera/database/provider-ecosystem';

export type Workspace = EcoResult<'getProviderEcoWorkspace'>;
export type ProfileRecord = Workspace['bundle']['records'][EcoEntityKey][number];
export type ProfileFile = Workspace['bundle']['files'][number];
export type PublicProfile = Serialized<PublicProviderProfile>;
export type PublicFile = PublicProfile['records'][EcoEntityKey][number]['files'][number];
export type CategoryOption = { slug: string; label: string; parentSlug?: string | null };
export type TypeOption = { slug: string; label: string; description?: string };
export type Translate = (en: string, ar: string) => string;

export const listTypes = ['list', 'urls', 'categories', 'offerings'];
export const currencies = ['EGP', 'USD', 'EUR', 'SAR', 'AED', 'GBP', 'KWD', 'QAR', 'BHD', 'OMR', 'JOD', 'CNY', 'TRY'];

export const attributeDefinitions: EcoField[] = [
  ...new Map(
    [...Object.values(familyCapacityFields).flat(), ...Object.values(categoryAttributeFields).flat()]
      .map((field) => [field.key, field])
  ).values()
];

export function isSecret(field: EcoField) {
  return field.type === 'secret' || field.privacy === 'secret';
}

export function fieldLabel(field: EcoField, locale: EcoLocale) {
  return locale === 'ar' ? field.ar : field.en;
}

export function categoryLabel(slug: string, locale: EcoLocale, categories: CategoryOption[] = []) {
  if (locale === 'ar' && categoryArabic[slug]) return categoryArabic[slug]!;
  return categories.find((c) => c.slug === slug)?.label ?? humanize(slug);
}

export function typeLabel(slug: string, locale: EcoLocale, types: TypeOption[] = []) {
  if (locale === 'ar' && providerTypeArabic[slug]) return providerTypeArabic[slug]!;
  return types.find((t) => t.slug === slug)?.label ?? getProviderType(slug)?.label ?? humanize(slug);
}

export function humanize(value: string) {
  const text = value.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_]/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function day(value: string | Date | null | undefined, locale: EcoLocale) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const dateOnly = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
    year: 'numeric', month: 'short', day: 'numeric', ...(dateOnly ? { timeZone: 'UTC' } : {})
  }).format(date);
}

export function durationText(data: EcoData, locale: EcoLocale): string {
  const start = asText(data.startDate);
  const end = asText(data.completionDate);
  const ongoing = !end && (data.projectType === 'ongoing' || data.projectType === 'long_term');
  const until = end || (ongoing && start ? new Date().toISOString().slice(0, 10) : '');
  const days = durationDays(start, until);
  const ar = locale === 'ar';
  const parts: string[] = [];
  if (start || end) {
    parts.push(`${start ? day(start, locale) : '—'} – ${end ? day(end, locale) : ongoing ? (ar ? 'حتى الآن' : 'Present') : '—'}`);
  }
  if (days !== null) {
    let length: string;
    if (days >= 365) {
      const years = Math.floor(days / 365);
      const months = Math.floor((days % 365) / 30);
      length = ar
        ? `${years} سنة${months ? ` و${months} شهر` : ''}`
        : `${years} ${years === 1 ? 'year' : 'years'}${months ? `, ${months} ${months === 1 ? 'month' : 'months'}` : ''}`;
    } else if (days >= 30) {
      const months = Math.floor(days / 30);
      length = ar ? `${months} شهر` : `${months} ${months === 1 ? 'month' : 'months'}`;
    } else {
      length = ar ? `${days} يوم` : `${days} ${days === 1 ? 'day' : 'days'}`;
    }
    parts.push(ar ? `المدة: ${length}` : `Duration: ${length}`);
  }
  return parts.join(' · ');
}

export function normalized(value: EcoValue | undefined, field?: EcoField): EcoValue {
  if (field && listTypes.includes(field.type)) {
    return [...new Set(asList(value).map((v) => v.trim()).filter(Boolean))];
  }
  if (value === undefined || value === null) return field?.default ?? null;
  if (typeof value === 'string') {
    const text = value.trim();
    if (!text) return null;
    if (field?.type === 'currency') return text.toUpperCase();
    return text;
  }
  return value;
}

export function sameValue(a: EcoValue | undefined, b: EcoValue | undefined, field?: EcoField): boolean {
  const x = normalized(a, field);
  const y = normalized(b, field);
  if (field && (field.type === 'number' || field.type === 'money') && typeof x === 'string' && typeof y === 'string') {
    if (/^\d+(\.\d+)?$/.test(x) && /^\d+(\.\d+)?$/.test(y)) {
      const canonical = (v: string) => {
        const [whole = '', fraction = ''] = v.split('.');
        return `${whole.replace(/^0+(?=\d)/, '')}.${fraction.replace(/0+$/, '')}`;
      };
      return canonical(x) === canonical(y);
    }
  }
  return JSON.stringify(x) === JSON.stringify(y);
}

export function initialData(entity: EcoEntityKey, record?: { data: EcoData } | null, defaults?: EcoData): EcoData {
  const data: EcoData = {};
  for (const field of entityDef(entity).fields) {
    if (field.default !== undefined) data[field.key] = field.default;
  }
  if (!record && defaults) Object.assign(data, defaults);
  if (record) Object.assign(data, record.data);
  return data;
}

export function visibleField(record: { publicFields: string[] }, field: EcoField, attribute = false) {
  if (isSecret(field)) return false;
  const key = attribute ? `attributes.${field.key}` : field.key;
  if (record.publicFields.includes(`-${key}`)) return false;
  if (field.privacy === 'private') return record.publicFields.includes(key);
  return true;
}

export function setFieldVisibility(current: string[], field: EcoField, makePublic: boolean, attribute = false) {
  if (isSecret(field)) return current;
  const key = attribute ? `attributes.${field.key}` : field.key;
  const next = current.filter((item) => item !== key && item !== `-${key}`);
  if (field.privacy === 'private') {
    if (makePublic) next.push(key);
  } else if (!makePublic) {
    next.push(`-${key}`);
  }
  return next;
}

export const purposeLabels: Record<string, [string, string]> = {
  logo: ['Logo', 'الشعار'],
  cover: ['Cover image', 'صورة الغلاف'],
  image: ['Image', 'صورة'],
  before: ['Before image', 'صورة قبل'],
  after: ['After image', 'صورة بعد'],
  video: ['Video', 'فيديو'],
  document: ['Document', 'مستند'],
  catalog: ['Catalog', 'كتالوج'],
  datasheet: ['Datasheet', 'ورقة مواصفات'],
  certificate: ['Certificate', 'شهادة']
};

export function purposeLabel(purpose: string, locale: EcoLocale) {
  return purposeLabels[purpose]?.[locale === 'ar' ? 1 : 0] ?? purpose;
}

export const familyInfo: Record<ProviderFamily, { en: string; ar: string; offering: string; offeringAr: string; portfolio: string; experience: string }> = {
  manufacturing: {
    en: 'Describe your production lines, materials, quality control, and monthly output.',
    ar: 'صف خطوط الإنتاج والمواد ومراقبة الجودة والطاقة الإنتاجية الشهرية.',
    offering: 'Add the products you manufacture, including materials, minimum orders, and lead times.',
    offeringAr: 'أضف المنتجات التي تصنعها، مع المواد والحد الأدنى للطلبات ومدد التنفيذ.',
    portfolio: 'product_sample', experience: 'manufacturing'
  },
  supply: {
    en: 'Describe the products and brands you supply, your inventory, and distribution coverage.',
    ar: 'صف المنتجات والعلامات التجارية التي توردها ومخزونك ونطاق التوزيع.',
    offering: 'Add supplied products with their units, minimum orders, and availability.',
    offeringAr: 'أضف المنتجات الموردة مع الوحدات والحد الأدنى للطلبات وحالة التوفر.',
    portfolio: 'product_sample', experience: 'supply_contract'
  },
  services: {
    en: 'Describe your professional expertise, available specialists, tools, and typical engagements.',
    ar: 'صف خبرتك المهنية والمتخصصين المتاحين والأدوات وطبيعة الأعمال المعتادة.',
    offering: 'Add your services, deliverables, and minimum engagement.',
    offeringAr: 'أضف خدماتك ومخرجاتها والحد الأدنى للتعاقد.',
    portfolio: 'service', experience: 'service'
  },
  logistics: {
    en: 'Describe your transport modes, fleet, warehouses, and delivery coverage.',
    ar: 'صف وسائل النقل والأسطول والمخازن ونطاق التوصيل.',
    offering: 'Add transport, warehousing, or customs services and the areas they cover.',
    offeringAr: 'أضف خدمات النقل أو التخزين أو التخليص والمناطق التي تغطيها.',
    portfolio: 'logistics', experience: 'service'
  },
  software: {
    en: 'Describe your technology stack, supported platforms, integrations, and technical team.',
    ar: 'صف التقنيات المستخدمة والمنصات المدعومة والتكاملات والفريق التقني.',
    offering: 'Add software products or services with technical specifications and deliverables.',
    offeringAr: 'أضف منتجات أو خدمات البرمجيات مع المواصفات التقنية والمخرجات.',
    portfolio: 'software', experience: 'technical'
  },
  construction: {
    en: 'Describe your construction specialties, workforce, equipment, and safety procedures.',
    ar: 'صف تخصصات الإنشاءات والعمالة والمعدات وإجراءات السلامة.',
    offering: 'Add construction services or supplied materials and your service areas.',
    offeringAr: 'أضف خدمات الإنشاءات أو المواد الموردة ومناطق الخدمة.',
    portfolio: 'construction', experience: 'installation'
  }
};

export const entitySection: Record<string, string> = {
  identity: 'profile', overview: 'profile', specializations: 'profile', locations: 'profile',
  offerings: 'catalog', capabilities: 'capabilities', capacity: 'capabilities', availability: 'capabilities',
  commercial: 'commercial', experience: 'experience', portfolio: 'portfolio', testimonials: 'portfolio',
  documents: 'verification', quality: 'verification'
};

export const entityStep: Record<string, string> = {
  identity: 'identity', overview: 'categories', specializations: 'categories', locations: 'commercial',
  offerings: 'offerings', capabilities: 'capabilities', capacity: 'capabilities', availability: 'capabilities',
  commercial: 'commercial', experience: 'experience', portfolio: 'experience', testimonials: 'experience',
  documents: 'documents', quality: 'review'
};

export function displayText(
  field: EcoField,
  value: EcoValue | undefined,
  locale: EcoLocale,
  lookup: { categories?: CategoryOption[]; types?: TypeOption[]; offerings?: Array<{ id: string; data: EcoData }> } = {}
): string {
  if (!hasValue(value)) return '—';
  if (typeof value === 'boolean') return value ? (locale === 'ar' ? 'نعم' : 'لا') : (locale === 'ar' ? 'لا' : 'نعم');
  const one = (item: string) => {
    if (field.key === 'providerTypeSlug' || field.key === 'secondaryTypes') return typeLabel(item, locale, lookup.types);
    if (field.type === 'category' || field.type === 'categories') return categoryLabel(item, locale, lookup.categories);
    if (field.type === 'offerings') {
      const offering = lookup.offerings?.find((o) => o.id === item);
      return offering ? asText(offering.data.title) : '';
    }
    if (field.type === 'date') return day(item, locale);
    if (field.type === 'select') {
      const option = field.options?.find((o) => o.value === item);
      if (option) return locale === 'ar' ? option.ar : option.en;
    }
    return item;
  };
  if (Array.isArray(value)) return value.map(one).filter(Boolean).join(locale === 'ar' ? '، ' : ', ');
  return one(String(value));
}

export { safeHttpUrl };
