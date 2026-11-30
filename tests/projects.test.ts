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
});
