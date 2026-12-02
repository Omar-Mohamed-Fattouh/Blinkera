import { describe, expect, it } from 'vitest';
import { buildDeterministicProjectAnalysis } from '../packages/domain/src/project-analysis';
import { canTransitionProject, nextProjectStatuses } from '../packages/domain/src/projects';
import { canTransitionProviderProfile } from '../packages/domain/src/providers';
import { projectInputSchema, providerProfileInputSchema } from '../packages/contracts/src/projects';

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
    expect(analysis.suggestedCategorySlug).toBe('manufacturing');
    expect(analysis.items.some((item) => item.kind === 'suggested' && item.content.includes('provider matching'))).toBe(true);
    expect(analysis.items.some((item) => item.kind === 'confirmed' && item.content.includes('5,000'))).toBe(true);
    expect(analysis.completenessScore).toBeGreaterThanOrEqual(80);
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
