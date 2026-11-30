import { describe, expect, it } from 'vitest';
import { buildRequirementDraft, industryCategories, requirementDraftSchema } from '../packages/domain/src/requirements';

const validInput = {
  category: 'Technology',
  customerObjective: 'Find a software partner to build a customer ordering portal.',
  businessContext: 'The portal must work for business customers across multiple industries.',
  budgetRange: '$15k-$30k',
  timeline: '10 weeks',
  requiredCapabilities: ['Product design', 'Integrations']
} as const;

describe('requirement draft', () => {
  it('accepts all supported multi-industry categories', () => {
    for (const category of industryCategories) {
      expect(requirementDraftSchema.safeParse({ ...validInput, category }).success).toBe(true);
    }
  });

  it('creates an unpublished draft and only reports genuinely missing information', () => {
    const draft = buildRequirementDraft({
      category: 'Technology',
      customerObjective: 'Find a software partner to build a customer ordering portal.'
    });

    expect(draft.status).toBe('draft');
    expect(draft.businessContext).toBe('');
    expect(draft.budgetRange).toBe('');
    expect(draft.timeline).toBe('');
    expect(draft.requiredCapabilities).toEqual([]);
    expect(draft.openQuestions).toHaveLength(4);
  });

  it('trims user-provided values without inventing requirements', () => {
    const draft = buildRequirementDraft({
      ...validInput,
      customerObjective: `  ${validInput.customerObjective}  `,
      requiredCapabilities: ['  Product design  ']
    });

    expect(draft.customerObjective).toBe(validInput.customerObjective);
    expect(draft.requiredCapabilities).toEqual(['Product design']);
    expect(draft.openQuestions).toEqual([]);
  });

  it('rejects invalid objectives and unsupported categories', () => {
    expect(requirementDraftSchema.safeParse({ ...validInput, customerObjective: 'help me' }).success).toBe(false);
    expect(requirementDraftSchema.safeParse({ ...validInput, category: 'Unsupported industry' }).success).toBe(false);
  });
});
