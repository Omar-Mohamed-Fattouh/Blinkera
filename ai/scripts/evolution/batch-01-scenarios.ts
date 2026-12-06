export type EvolutionScenario = {
  id: string;
  title: string;
  language: 'en' | 'ar' | 'mixed';
  complexity: 'simple' | 'intermediate' | 'complex' | 'multi-vendor' | 'regulated' | 'incomplete' | 'contradictory';
  industry: string;
  expectedCategoryHints: string[];
  name: string;
  objective: string;
  budget: string;
  deadline: string;
};

/** First 20 evidence-driven business scenarios for autonomous platform evolution. */
export const batch01Scenarios: EvolutionScenario[] = [
  {
    id: 'b01-01-clothing-beginner',
    title: 'Beginner clothing brand',
    language: 'en',
    complexity: 'incomplete',
    industry: 'fashion',
    expectedCategoryHints: ['apparel-manufacturing', 'fashion-product-development', 'raw-materials'],
    name: 'Cairo casual wear launch',
    objective: [
      'Business idea: I want to start a clothing brand but I do not understand GSM, MOQ, or sampling.',
      'Product or service: casual wear for young adults in Cairo',
      'Preferred location: Egypt',
      'Additional requirements: I need someone to guide product development and manufacturing'
    ].join('\n\n'),
    budget: 'EGP 80000',
    deadline: 'Flexible'
  },
  {
    id: 'b01-02-coffee-shop',
    title: 'Premium coffee shop launch',
    language: 'en',
    complexity: 'multi-vendor',
    industry: 'hospitality',
    expectedCategoryHints: ['hospitality-fit-out', 'commercial-kitchen-equipment', 'suppliers'],
    name: 'Zamalek specialty coffee',
    objective: [
      'Business idea: Open a premium specialty coffee shop in Zamalek.',
      'Product or service: espresso bar with pastries and retail beans',
      'Preferred location: Zamalek, Cairo ground-floor unit about 90 sqm',
      'Materials / specifications: need espresso machine, grinders, furniture, POS, branding, and fit-out',
      'Additional requirements: opening deadline before Ramadan; staff recruitment later'
    ].join('\n\n'),
    budget: 'Budget not finalized — investor reviewing',
    deadline: 'Open before Ramadan'
  },
  {
    id: 'b01-03-food-factory',
    title: 'Snack food factory',
    language: 'en',
    complexity: 'regulated',
    industry: 'food-processing',
    expectedCategoryHints: ['food-processing', 'equipment', 'packaging-and-printing', 'cold-chain-logistics'],
    name: '10th of Ramadan snack plant',
    objective: [
      'Business idea: Establish a food manufacturing facility for baked snacks.',
      'Product or service: packaged savory snacks for supermarket distribution',
      'Quantity / scope: first line targeting 8 tons/month',
      'Preferred location: 10th of Ramadan industrial zone',
      'Materials / specifications: need processing line, packaging, cold storage, food-safety docs',
      'Quality / certifications: HACCP / ISO food safety expected'
    ].join('\n\n'),
    budget: 'EGP 4200000 equipment and fit-out',
    deadline: 'Line commissioning in 5 months'
  },
  {
    id: 'b01-04-hotel-procurement',
    title: 'Hotel multi-category procurement',
    language: 'en',
    complexity: 'multi-vendor',
    industry: 'hospitality',
    expectedCategoryHints: ['hospitality-fit-out', 'suppliers', 'software-development', 'maintenance'],
    name: 'Red Sea boutique hotel procurement',
    objective: [
      'Business idea: Boutique hotel needs furniture, staff uniforms, food suppliers, cleaning services, maintenance, and a booking system.',
      'Product or service: multi-vendor hotel opening package',
      'Quantity / scope: 48 rooms + F&B outlet',
      'Preferred location: Hurghada',
      'Additional requirements: staggered delivery over 10 weeks'
    ].join('\n\n'),
    budget: 'EGP 6500000 split across vendors',
    deadline: 'Soft opening in 12 weeks'
  },
  {
    id: 'b01-05-industrial-packaging',
    title: 'FIBC industrial packaging',
    language: 'en',
    complexity: 'complex',
    industry: 'packaging',
    expectedCategoryHints: ['packaging-and-printing', 'manufacturing'],
    name: 'Heavy-duty jumbo bags',
    objective: [
      'Business idea: Manufacturer needs heavy-duty industrial packaging and jumbo bags.',
      'Product or service: FIBC / jumbo bags for fertilizer export',
      'Quantity / scope: 12,000 bags / quarter',
      'Materials / specifications: polypropylene, SWL 1000kg, UV treated, with printing',
      'Quality / certifications: need load testing and material certificates',
      'Preferred location: Egypt supply preferred; can accept Turkey'
    ].join('\n\n'),
    budget: 'EGP 1.8M / quarter',
    deadline: 'First shipment in 6 weeks'
  },
  {
    id: 'b01-06-ecommerce',
    title: 'E-commerce store build',
    language: 'en',
    complexity: 'multi-vendor',
    industry: 'technology',
    expectedCategoryHints: ['software-development', 'digital-marketing', 'logistics', 'packaging-and-printing'],
    name: 'Home goods D2C store',
    objective: [
      'Business idea: Establish an online store for home goods.',
      'Product or service: Shopify-like custom storefront with payments, warehousing, packaging, logistics, support, and ads',
      'Preferred location: Cairo fulfillment',
      'Additional requirements: Arabic/English storefront'
    ].join('\n\n'),
    budget: 'EGP 350000 phase 1',
    deadline: 'Launch in 10 weeks'
  },
  {
    id: 'b01-07-corporate-compliance',
    title: 'Corporate multi-vendor compliance',
    language: 'en',
    complexity: 'regulated',
    industry: 'professional',
    expectedCategoryHints: ['legal-services', 'accounting', 'consulting'],
    name: 'Corporate vendor onboarding pack',
    objective: [
      'Business idea: Mid-size company needs approved vendors for legal, tax, and compliance consulting under strict procurement policy.',
      'Product or service: retained legal counsel, tax advisor, and compliance auditor',
      'Quality / certifications: must accept corporate MSA and NDAs',
      'Preferred location: Cairo'
    ].join('\n\n'),
    budget: 'EGP 480000 / year',
    deadline: 'Contracts in 4 weeks'
  },
  {
    id: 'b01-08-construction',
    title: 'Commercial fit-out construction',
    language: 'en',
    complexity: 'multi-vendor',
    industry: 'construction',
    expectedCategoryHints: ['construction', 'engineering', 'equipment'],
    name: 'New Giza office fit-out',
    objective: [
      'Business idea: Fit out a 600 sqm office including MEP, HVAC, electrical, and finishing.',
      'Product or service: design-build office interior',
      'Preferred location: New Giza',
      'Materials / specifications: open plan + 8 meeting rooms + server closet',
      'Quality / certifications: as-built drawings and handover checklist required'
    ].join('\n\n'),
    budget: 'EGP 5200000',
    deadline: 'Handover in 16 weeks'
  },
  {
    id: 'b01-09-restaurant-chain',
    title: 'Restaurant chain standardized procurement',
    language: 'en',
    complexity: 'complex',
    industry: 'hospitality',
    expectedCategoryHints: ['commercial-kitchen-equipment', 'suppliers', 'hospitality-fit-out'],
    name: 'Three-branch burger concept',
    objective: [
      'Business idea: Open three standardized burger branches with shared suppliers and identical kitchen specs.',
      'Product or service: commercial kitchen equipment, fit-out, food distribution, packaging',
      'Quantity / scope: 3 branches, 90 seats each',
      'Preferred location: Cairo and Giza',
      'Additional requirements: identical SKUs across branches'
    ].join('\n\n'),
    budget: 'EGP 9000000 across three sites',
    deadline: 'First branch in 14 weeks'
  },
  {
    id: 'b01-10-healthcare-clinic',
    title: 'Healthcare clinic setup',
    language: 'en',
    complexity: 'regulated',
    industry: 'healthcare',
    expectedCategoryHints: ['medical-equipment', 'software-development', 'construction'],
    name: 'Nasr City polyclinic',
    objective: [
      'Business idea: Open a polyclinic needing medical equipment, clinic furniture, EMR software, and approved maintenance.',
      'Product or service: clinic setup package',
      'Preferred location: Nasr City',
      'Quality / certifications: Ministry-approved devices where required',
      'Additional requirements: radiology room fit-out later phase'
    ].join('\n\n'),
    budget: 'EGP 3100000',
    deadline: 'License inspection in 5 months'
  },
  {
    id: 'b01-11-solar-factory',
    title: 'Factory solar installation',
    language: 'en',
    complexity: 'intermediate',
    industry: 'energy',
    expectedCategoryHints: ['renewable-energy', 'engineering'],
    name: 'Sadat City rooftop solar',
    objective: [
      'Business idea: Install rooftop solar for a plastics factory to cut electricity cost.',
      'Product or service: 400 kWp PV system with monitoring',
      'Preferred location: Sadat City',
      'Materials / specifications: rooftop mounting, inverters, net metering support',
      'Quality / certifications: IEC equipment certificates'
    ].join('\n\n'),
    budget: 'EGP 7800000',
    deadline: 'Commission in 4 months'
  },
  {
    id: 'b01-12-ar-textile',
    title: 'Arabic textile dyeing brief',
    language: 'ar',
    complexity: 'intermediate',
    industry: 'textile',
    expectedCategoryHints: ['manufacturing', 'raw-materials'],
    name: 'صبغة وتشطيب أقمشة',
    objective: [
      'فكرة المشروع: محتاج مصنع صباغة وتشطيب لأقمشة قطنية للتصدير.',
      'المنتج: صباغة reactive لأقمشة محبوكة',
      'الكمية: 25 طن شهريًا',
      'الموقع: المحلة أو شبرا الخيمة',
      'الجودة: ثبات لون واختبارات معمل'
    ].join('\n\n'),
    budget: 'EGP 600000 / شهر تشغيل',
    deadline: 'بداية خلال شهرين'
  },
  {
    id: 'b01-13-mixed-logistics',
    title: 'Mixed AR/EN cold-chain need',
    language: 'mixed',
    complexity: 'intermediate',
    industry: 'logistics',
    expectedCategoryHints: ['cold-chain-logistics', 'logistics'],
    name: 'Dairy cold-chain 3PL',
    objective: [
      'Business idea: محتاج cold-chain logistics لمنتجات ألبان من المصنع للسوبرماركت.',
      'Product or service: refrigerated warehousing + last-mile',
      'Quantity / scope: 40 pallets/day',
      'Preferred location: Greater Cairo',
      'Quality / certifications: temperature logs required'
    ].join('\n\n'),
    budget: 'EGP 220000 / month',
    deadline: 'Start in 3 weeks'
  },
  {
    id: 'b01-14-impossible-budget',
    title: 'Unrealistic budget apparel',
    language: 'en',
    complexity: 'contradictory',
    industry: 'fashion',
    expectedCategoryHints: ['apparel-manufacturing', 'fashion-product-development'],
    name: 'Luxury streetwear for EGP 5000',
    objective: [
      'Business idea: Launch a luxury streetwear brand with custom fabrics, samples, manufacturing, photography, and ads.',
      'Product or service: premium hoodies and limited drops',
      'Quantity / scope: 2000 units first drop',
      'Preferred location: Italy or Egypt',
      'Additional requirements: want Hermes-level finishing'
    ].join('\n\n'),
    budget: 'EGP 5000 total',
    deadline: 'Next month'
  },
  {
    id: 'b01-15-agriculture',
    title: 'Greenhouse irrigation upgrade',
    language: 'en',
    complexity: 'simple',
    industry: 'agriculture',
    expectedCategoryHints: ['agriculture-supply'],
    name: 'Nubaria greenhouse irrigation',
    objective: [
      'Business idea: Upgrade irrigation systems for tomato greenhouses.',
      'Product or service: drip irrigation kits, pumps, and controllers',
      'Quantity / scope: 12 greenhouses',
      'Preferred location: Nubaria'
    ].join('\n\n'),
    budget: 'EGP 540000',
    deadline: 'Before next planting season'
  },
  {
    id: 'b01-16-events',
    title: 'Exhibition stand production',
    language: 'en',
    complexity: 'simple',
    industry: 'events',
    expectedCategoryHints: ['event-production'],
    name: 'Food expo booth',
    objective: [
      'Business idea: Need exhibition stand design and build for Food Africa.',
      'Product or service: 54 sqm booth with AV and branded graphics',
      'Preferred location: Egypt International Exhibition Center',
      'Deadline notes: install in 3 days before show'
    ].join('\n\n'),
    budget: 'EGP 380000',
    deadline: 'Show in 7 weeks'
  },
  {
    id: 'b01-17-recycling',
    title: 'Industrial waste recycling',
    language: 'en',
    complexity: 'intermediate',
    industry: 'environment',
    expectedCategoryHints: ['waste-and-recycling'],
    name: 'Plastic scrap recycling partner',
    objective: [
      'Business idea: Factory needs industrial plastic scrap collection and recycling partner.',
      'Product or service: waste pickup + recycling reports',
      'Quantity / scope: 15 tons/month HDPE scrap',
      'Preferred location: 6th of October'
    ].join('\n\n'),
    budget: 'EGP 90000 / month',
    deadline: 'Start ASAP'
  },
  {
    id: 'b01-18-no-budget',
    title: 'Incomplete SaaS idea',
    language: 'en',
    complexity: 'incomplete',
    industry: 'technology',
    expectedCategoryHints: ['software-development'],
    name: 'Clinic booking idea',
    objective: [
      'Business idea: I want an app for clinics but I am not technical.',
      'Product or service: maybe bookings and reminders',
      'Additional requirements: I do not know features, users, or platform yet'
    ].join('\n\n'),
    budget: '',
    deadline: ''
  },
  {
    id: 'b01-19-contradictory',
    title: 'Contradictory make-vs-buy',
    language: 'en',
    complexity: 'contradictory',
    industry: 'manufacturing',
    expectedCategoryHints: ['manufacturing', 'equipment', 'consulting'],
    name: 'Own factory vs contract manufacturing',
    objective: [
      'Business idea: We want to manufacture cosmetics ourselves AND only use contract manufacturers with no factory investment.',
      'Product or service: skincare private label',
      'Quantity / scope: 50,000 units / month',
      'Preferred location: Egypt',
      'Materials / specifications: GMP facility required',
      'Additional requirements: also buy full production line for our empty warehouse'
    ].join('\n\n'),
    budget: 'EGP 2000000 unclear split',
    deadline: 'Q3'
  },
  {
    id: 'b01-20-uniforms',
    title: 'Corporate uniform program',
    language: 'en',
    complexity: 'intermediate',
    industry: 'fashion',
    expectedCategoryHints: ['apparel-manufacturing', 'packaging-and-printing'],
    name: 'Bank staff uniforms',
    objective: [
      'Business idea: National bank needs annual staff uniform production with embroidery and packaging.',
      'Product or service: shirts, trousers, scarves with logo embroidery',
      'Quantity / scope: 18,000 sets / year',
      'Preferred location: Egypt',
      'Quality / certifications: fabric durability and colorfastness tests'
    ].join('\n\n'),
    budget: 'EGP 4100000 / year',
    deadline: 'First delivery in 9 weeks'
  }
];
