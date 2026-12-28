import { describe, expect, it } from 'vitest';
import { buildDeterministicProjectAnalysis } from '../shared/domain/src/project-analysis';
import {
  buyerMustUseChangeRequestFlow,
  canEditProjectBrief,
  canTransitionProject,
  nextProjectStatuses
} from '../shared/domain/src/projects';
import { canMutateRequirementWithOpportunity } from '../shared/domain/src/requirements';
import {
  canTransitionProviderProfile,
  isProviderDelisting,
  shouldWithdrawProposalOnProviderDelist,
  summarizeProviderDelistEffects
} from '../shared/domain/src/providers';
import { projectInputSchema, providerProfileInputSchema } from '../shared/contracts/src/projects';

describe('project and provider profile rules', () => {
  it('routes drafts through submission and keeps completed/cancelled terminal', () => {
    expect(nextProjectStatuses('draft')).toEqual(['submitted', 'cancelled']);
    expect(canTransitionProject('draft', 'submitted')).toBe(true);
    expect(canTransitionProject('draft', 'active')).toBe(false);
    expect(canTransitionProject('submitted', 'under_analysis')).toBe(true);
    expect(canTransitionProject('awaiting_review', 'approved')).toBe(true);
    expect(canTransitionProject('approved', 'active')).toBe(true);
    expect(canTransitionProject('active', 'completed')).toBe(true);
    expect(canTransitionProject('completed', 'active')).toBe(false);
    expect(canTransitionProject('cancelled', 'draft')).toBe(false);
  });

  it('blocks silent buyer brief edits after opportunities can go live (MDB-013)', () => {
    expect(canEditProjectBrief('approved')).toBe(false);
    expect(canEditProjectBrief('active')).toBe(false);
    expect(buyerMustUseChangeRequestFlow('approved')).toBe(true);
    expect(buyerMustUseChangeRequestFlow('active')).toBe(true);
    expect(buyerMustUseChangeRequestFlow('draft')).toBe(false);
    expect(canMutateRequirementWithOpportunity(null)).toBe(true);
    expect(canMutateRequirementWithOpportunity('opp-1')).toBe(false);
  });

  it('labels deterministic analysis as a development adapter and asks for missing budget', () => {
    const analysis = buildDeterministicProjectAnalysis({
      name: 'Export cartons',
      objective: 'Find a packaging partner for export cartons.',
      budget: '',
      deadline: 'June'
    });
    expect(analysis.adapter).toBe('deterministic_dev');
    expect(analysis.summary).toContain('not a live AI model');
    expect(analysis.items.some((item) => item.kind === 'missing' && item.content.includes('Budget'))).toBe(true);
    expect(analysis.suggestedCategorySlug).toBe('packaging-and-printing');
    const briefGuidance = analysis.items.find((item) =>
      item.content.includes('Ops public brief — ask matched providers for:')
    );
    expect(briefGuidance?.content).toContain('• Company profile');
    expect(briefGuidance?.content).toContain('• Timeline: June');
    expect(briefGuidance?.content).not.toMatch(/product=/);
  });

  it('reformats packed legacy ops public-brief guidance into readable lines', async () => {
    const { presentAnalysisItemContent } = await import('../shared/domain/src/project-analysis');
    const packed =
      'Ops public brief should ask matched providers for: company profile, service area or facility location, capacity/MOQ, pricing, lead time, and evidence they can fulfill (product=Woodworking machines; volume=1 starter setup; location=Ismailia; technical specs requested; quality/sample expectations stated; budget=Open for quotes; timeline=6 to 10 weeks).';
    const organized = presentAnalysisItemContent(packed);
    expect(organized).toContain('Ops public brief — ask matched providers for:');
    expect(organized).toContain('• Company profile');
    expect(organized).toContain('• Product: Woodworking machines');
    expect(organized).toContain('• Location: Ismailia');
    expect(organized).toContain('• Technical specs: Requested in the buyer brief');
    expect(organized).not.toMatch(/product=/);
  });

  it('emits Arabic deterministic templates when locale is ar (MDB-011)', () => {
    const analysis = buildDeterministicProjectAnalysis({
      name: 'كراتين تصدير',
      objective: 'أحتاج شريك تغليف لكراتين التصدير.',
      budget: '40000 جنيه',
      deadline: 'يونيو',
      locale: 'ar'
    });
    expect(analysis.summary).toMatch(/تحليل منظم/);
    expect(analysis.items[0]?.content).toMatch(/تم تأكيد عنوان المشروع/);
    const description = analysis.suggestedRequirements[0]?.description ?? '';
    expect(description).toMatch(/^احتياج لمشروع «/);
    expect(description).toMatch(/مزودون في مجال/);
    expect(description).not.toMatch(/providers who|Need for/);
  });

  it('extracts apparel needs and recommends manufacturing for provider matching', () => {
    const analysis = buildDeterministicProjectAnalysis({
      name: 'Private label tees',
      objective: [
        'Business idea: Launch a clothing brand in Egypt.',
        'Product or service: Cotton T-shirts with custom print',
        'Quantity / scope: 5,000 units first run',
        'Preferred location: Manufacture in Egypt, deliver to Cairo',
        'Materials / specifications: 180 GSM cotton, sizes S-XL',
        'Quality / certifications: Need samples before mass production',
        'Additional requirements: Private label packaging and hang tags'
      ].join('\n\n'),
      budget: 'EGP 500,000',
      deadline: '8 weeks'
    });
    expect(analysis.suggestedCategorySlug).toBe('apparel-manufacturing');
    expect(analysis.analysisComplete).toBe(true);
    const titles = analysis.suggestedRequirements.map((row) => row.title);
    expect(titles).toContain('Garment Manufacturing');
    expect(titles).toContain('Fabric & Raw Materials Sourcing');
    expect(titles).toContain('Clothing Design & Product Development');
    expect(titles).toContain('Branding & Visual Identity');
    expect(titles).toContain('Labels & Packaging');
    expect(analysis.suggestedRequirements.every((row) => row.categorySlug !== 'suppliers')).toBe(true);
    expect(analysis.items.some((item) => item.kind === 'confirmed' && item.content.includes('5,000'))).toBe(true);
    expect(analysis.items.every((item) => !item.content.includes('[ops-internal]') || item.decision === 'accepted')).toBe(true);
    expect(analysis.completenessScore).toBeLessThan(100);
    expect(analysis.completenessScore).toBeGreaterThanOrEqual(50);
  });

  it('keeps beginner clothing brand packaging optional and avoids fake 100% readiness', () => {
    const analysis = buildDeterministicProjectAnalysis({
      name: 'Starter clothing brand',
      objective: [
        'Business idea: I want to start a clothing brand.',
        'I am a beginner with about EGP 50,000.',
        'Product or service: casual wear for young adults in Cairo'
      ].join('\n'),
      budget: 'EGP 50,000',
      deadline: 'Flexible'
    });
    const slugs = analysis.suggestedRequirements.map((row) => row.categorySlug);
    expect(slugs).toContain('apparel-manufacturing');
    expect(slugs).toContain('raw-materials');
    expect(slugs).toContain('fashion-product-development');
    expect(slugs).toContain('digital-marketing');
    expect(slugs).not.toContain('suppliers');
    expect(slugs).not.toContain('professional-services');
    expect(slugs).not.toContain('packaging-and-printing');
    expect(analysis.completenessScore).toBeLessThan(100);
    expect(analysis.items.filter((item) => item.content.includes('[ops-internal]')).every((item) => item.decision === 'accepted')).toBe(true);
  });

  it('does not treat hotel uniform procurement as a clothing-brand apparel pack', () => {
    const analysis = buildDeterministicProjectAnalysis({
      name: 'Boutique hotel procurement',
      objective: [
        'Business idea: Boutique hotel needs furniture, staff uniforms, food suppliers, cleaning services, maintenance, and a booking system.',
        'Product or service: multi-vendor hotel opening package',
        'Preferred location: Hurghada'
      ].join('\n\n'),
      budget: 'EGP 6500000',
      deadline: '12 weeks'
    });
    const slugs = analysis.suggestedRequirements.map((row) => row.categorySlug);
    expect(slugs).not.toContain('apparel-manufacturing');
    expect(slugs).not.toContain('fashion-product-development');
    expect(analysis.suggestedCategorySlug).not.toBe('apparel-manufacturing');
    expect(slugs).toContain('hospitality-fit-out');
    expect(slugs).toContain('commercial-kitchen-equipment');
    expect(slugs).toContain('suppliers');
    expect(slugs).toContain('software-development');
    expect(slugs).toContain('maintenance');
  });

  it('does not invent manufacturing packs for a software marketplace company brief', () => {
    const analysis = buildDeterministicProjectAnalysis({
      name: 'Software marketplace company',
      objective: [
        'AI business discovery context (structured — not a supplier quote).',
        'Idea: I have 100000 EGP and want to start a software company building a B2B marketplace.',
        '[goal/goal_outcome] A: Build a B2B marketplace software company | source=customer_confirmed',
        '[scope/scope_offer] A: B2B marketplace software platform | source=customer_confirmed',
        '[scope/scope_make_or_buy] A: Hire builders/providers | source=customer_confirmed'
      ].join('\n'),
      budget: 'EGP 100000',
      deadline: 'Flexible'
    });
    expect(analysis.suggestedCategorySlug).toBe('software-development');
    const slugs = analysis.suggestedRequirements.map((row) => row.categorySlug);
    expect(slugs).toContain('software-development');
    expect(slugs).not.toContain('manufacturing');
    expect(slugs).not.toContain('suppliers');
    expect(slugs).not.toContain('raw-materials');
  });

  it('allows a listed profile to return to draft and nothing else', () => {
    expect(canTransitionProviderProfile('draft', 'listed')).toBe(true);
    expect(canTransitionProviderProfile('listed', 'draft')).toBe(true);
    expect(canTransitionProviderProfile('draft', 'draft')).toBe(false);
  });

  it('withdraws open proposals on provider delist but preserves accepted work (MDB-024)', () => {
    expect(isProviderDelisting('listed', 'draft')).toBe(true);
    expect(isProviderDelisting('draft', 'listed')).toBe(false);
    expect(shouldWithdrawProposalOnProviderDelist('submitted')).toBe(true);
    expect(shouldWithdrawProposalOnProviderDelist('shortlisted')).toBe(true);
    expect(shouldWithdrawProposalOnProviderDelist('accepted')).toBe(false);
    expect(shouldWithdrawProposalOnProviderDelist('rejected')).toBe(false);

    const effects = summarizeProviderDelistEffects([
      'submitted',
      'shortlisted',
      'accepted',
      'rejected'
    ]);
    expect(effects.removesDirectoryListing).toBe(true);
    expect(effects.withdrawnProposalCount).toBe(2);
    expect(effects.preservesAcceptedWork).toBe(true);
  });

  it('rejects an incomplete provider profile before it can be saved', () => {
    expect(projectInputSchema.safeParse({
      name: 'North warehouse',
      objective: 'Find a packaging partner for export cartons.',
      budget: '',
      deadline: ''
    }).success).toBe(true);
    expect(providerProfileInputSchema.safeParse({
      summary: 'Too short',
      serviceArea: 'Cairo',
      categorySlugs: ['packaging-and-printing'],
      capabilities: []
    }).success).toBe(false);
    expect(providerProfileInputSchema.safeParse({
      summary: 'We print export cartons for manufacturers.',
      serviceArea: 'Cairo',
      categorySlugs: ['not-a-category'],
      capabilities: ['Offset printing']
    }).success).toBe(false);
  });

  it('accepts a software provider pack with many capabilities', () => {
    const parsed = providerProfileInputSchema.safeParse({
      summary:
        'We are a software development company helping startups and businesses build digital products and custom software solutions. Our services include web development, mobile applications, UI/UX design, backend systems, APIs, and software consulting.',
      serviceArea: 'Cairo, Giza, Alexandria, Ismailia, and all Egypt. Remote services available worldwide.',
      categorySlugs: ['technology', 'software-development', 'ui-ux-design'],
      capabilities: [
        'Web Development',
        'Mobile App Development',
        'Custom Software',
        'SaaS Development',
        'Backend Development',
        'Frontend Development',
        'API Integration',
        'Database Design',
        'UI/UX Design',
        'MVP Development',
        'Software Architecture',
        'System Integration',
        'Maintenance and Technical Support'
      ]
    });
    expect(parsed.success).toBe(true);
  });
});
