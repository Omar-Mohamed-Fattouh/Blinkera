import { describe, expect, it } from 'vitest';
import {
  canAnswerRequirementClarification,
  canEditProjectRequirement,
  canPrepareFromRequirement,
  canRejectProjectRequirement,
  canRequestRequirementClarification,
  isRequirementClarificationAuthorKind,
  opsRequirementWriteSchema,
  requirementClarificationAnswerSchema,
  requirementClarificationQuestionSchema
} from '../shared/domain/src/requirements';
import { getCategorySourcingRole } from '../shared/domain/src/categories';
import { buildDeterministicProjectAnalysis } from '../shared/domain/src/project-analysis';

describe('ops requirement guards', () => {
  it('recognizes clarification thread author kinds', () => {
    expect(isRequirementClarificationAuthorKind('ops')).toBe(true);
    expect(isRequirementClarificationAuthorKind('customer')).toBe(true);
    expect(isRequirementClarificationAuthorKind('provider')).toBe(false);
  });

  it('blocks prepare while clarification is open and allows after suggested/approved', () => {
    expect(canPrepareFromRequirement('needs_clarification')).toBe(false);
    expect(canPrepareFromRequirement('suggested')).toBe(true);
    expect(canPrepareFromRequirement('approved')).toBe(true);
    expect(canPrepareFromRequirement('rejected')).toBe(false);
  });

  it('allows edit/reject/clarify on pre-publish statuses', () => {
    expect(canEditProjectRequirement('suggested')).toBe(true);
    expect(canRejectProjectRequirement('approved')).toBe(true);
    expect(canRequestRequirementClarification('suggested')).toBe(true);
    expect(canAnswerRequirementClarification('needs_clarification')).toBe(true);
    expect(canAnswerRequirementClarification('suggested')).toBe(false);
  });

  it('validates ops write and clarification payloads', () => {
    expect(opsRequirementWriteSchema.safeParse({
      title: 'Cafe fit-out',
      description: 'Interior and MEP for a 120sqm cafe',
      categorySlug: 'construction',
      priority: 'high',
      reason: 'Buyer needs a separate contractor opportunity for the space.'
    }).success).toBe(true);

    expect(requirementClarificationQuestionSchema.safeParse({
      question: 'What seating capacity and kitchen line length should providers quote?'
    }).success).toBe(true);

    expect(requirementClarificationAnswerSchema.safeParse({
      answer: '60 seats indoor and a 4m hot line.'
    }).success).toBe(true);
  });
});

describe('multi-category AI sourcing roles', () => {
  it('labels who supplies materials vs who manufactures vs who builds software', () => {
    expect(getCategorySourcingRole('raw-materials')).toMatch(/materials/i);
    expect(getCategorySourcingRole('manufacturing')).toMatch(/manufactur/i);
    expect(getCategorySourcingRole('software-development')).toMatch(/software/i);
  });

  it('suggests separate role-aware requirements for a hotel launch brief', () => {
    const analysis = buildDeterministicProjectAnalysis({
      name: 'Boutique hotel launch',
      objective: [
        'Business idea: open a boutique hotel with cafe and booking app software',
        'Product or service: hotel rooms, cafe, guest membership app, and hotel PMS',
        'Preferred location: Cairo',
        'Materials / specifications: linen supplier and commercial kitchen equipment',
        'Additional requirements: digital marketing for brand launch and construction fit-out'
      ].join('\n'),
      budget: 'EGP 8m-12m',
      deadline: '9 months'
    });

    const slugs = analysis.suggestedRequirements.map((row) => row.categorySlug);
    expect(analysis.suggestedRequirements.length).toBeGreaterThan(1);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(slugs.some((slug) => slug === 'construction' || slug === 'digital-marketing' || slug === 'software-development')).toBe(true);
    expect(analysis.suggestedRequirements.every((row) => row.title.trim().length >= 4)).toBe(true);
    expect(analysis.suggestedRequirements.every((row) => !row.title.toLowerCase().startsWith('suppliers'))).toBe(true);
    expect(analysis.suggestedRequirements.every((row) => row.reason.length >= 8)).toBe(true);
  });
});
