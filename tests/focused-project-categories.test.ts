import { describe, expect, it } from 'vitest';
import { buildDeterministicProjectAnalysis } from '../shared/domain/src/project-analysis';

const cases: Array<[string, string, string]> = [
  ['School uniform manufacturing', 'تصنيع الزي المدرسي', 'apparel-manufacturing'],
  ['Cotton yarn supply', 'توريد خيوط القطن والغزل', 'raw-materials'],
  ['Beech wood furniture manufacturing', 'تصنيع أثاث خشب زان', 'manufacturing'],
  ['Dairy product processing', 'تصنيع الجبن ومنتجات الألبان', 'food-processing'],
  ['Printed paper bags', 'تصنيع أكياس ورقية مطبوعة', 'packaging-and-printing'],
  ['Customs clearance and sea freight', 'التخليص الجمركي والشحن البحري', 'logistics'],
  ['Refrigerated food transport', 'النقل المبرد للأغذية', 'cold-chain-logistics'],
  ['Building electrical and plumbing works', 'أعمال الكهرباء والسباكة للمباني', 'construction'],
  ['Structural design and supervision', 'تصميم إنشائي وإشراف هندسي', 'engineering'],
  ['Inventory and sales systems', 'أنظمة إدارة المخزون والمبيعات', 'software-development'],
  ['Network and security camera installation', 'تركيب شبكات وكاميرات مراقبة', 'technology'],
  ['Bookkeeping and tax returns', 'مسك الدفاتر والإقرارات الضريبية', 'accounting'],
  ['Trademark registration', 'تسجيل العلامات التجارية', 'legal-services'],
  ['Feasibility studies and market research', 'دراسات الجدوى وأبحاث السوق', 'consulting'],
  ['Sales recruitment', 'توظيف المبيعات وخدمة العملاء', 'recruitment'],
  ['Solar power installation', 'تركيب محطات الطاقة الشمسية', 'renewable-energy'],
  ['Plastic recycling', 'إعادة تدوير البلاستيك', 'waste-and-recycling'],
  ['Central air conditioning maintenance', 'صيانة أجهزة التكييف المركزي', 'maintenance'],
  ['Packaging machinery', 'ماكينات التعبئة والتغليف', 'equipment']
];

describe('focused project category suggestions', () => {
  it.each(cases)('classifies %s in English and Arabic', (en, ar, category) => {
    for (const locale of ['en', 'ar'] as const) {
      const product = locale === 'ar' ? ar : en;
      const analysis = buildDeterministicProjectAnalysis({
        name: locale === 'ar' ? 'مشروع لفندق في القاهرة' : 'Project for Ataa Hotel',
        objective: [
          `Business idea: ${locale === 'ar' ? 'فندق مصري محتاج تنفيذ العمل.' : 'A hotel needs this work completed.'}`,
          `Product or service: ${product}`,
          'Quantity / scope: 400 units',
          'Preferred location: Cairo, Egypt'
        ].join('\n\n'),
        budget: 'EGP 100,000',
        deadline: '2027-03-01',
        locale
      });
      expect(analysis.suggestedCategorySlug).toBe(category);
      expect(analysis.suggestedRequirements.map((r) => r.categorySlug)).toEqual([category]);
      expect(analysis.suggestedRequirements[0]?.title).toBe(product);
    }
  });

  it('does not infer agriculture from Arabic words containing the letters of irrigation', () => {
    const analysis = buildDeterministicProjectAnalysis({
      name: 'مشروع مصري',
      objective: 'نحتاج فريقًا لتطوير تطبيق للمشتريات.',
      budget: '',
      deadline: '',
      locale: 'ar'
    });
    expect(analysis.suggestedRequirements.map((r) => r.categorySlug)).not.toContain('agriculture-supply');
    expect(analysis.suggestedCategorySlug).toBe('software-development');
  });
});
