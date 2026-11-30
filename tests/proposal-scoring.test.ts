import { describe, expect, it } from 'vitest';
import {
  defaultProposalScoreWeights,
  scoreProposalDeterministic
} from '../packages/domain/src/proposal-scoring';

describe('scoreProposalDeterministic', () => {
  it('returns a labeled deterministic adapter and weighted total', () => {
    const result = scoreProposalDeterministic({
      summary:
        'We can produce export cartons at the requested board grade with printing plates ready in two weeks and QA samples before bulk.',
      priceAmount: '38000.00',
      currency: 'EGP',
      deliveryTimeline: '6–8 weeks after deposit',
      commercialTerms: '40% deposit, 60% before shipment, MOQ 5000 units.',
      peerPriceAmounts: ['40000.00', '45000.00'],
      providerListed: true,
      providerCategoryMatch: true,
      opportunityCategorySlug: 'packaging-and-printing'
    });

    expect(result.adapter).toBe('deterministic_dev');
    expect(result.totalScore).toBeGreaterThan(50);
    expect(result.criteria).toHaveLength(6);
    expect(result.summary).toContain('not a live AI model');
    const weightSum = Object.values(defaultProposalScoreWeights).reduce((a, b) => a + b, 0);
    expect(weightSum).toBe(100);
  });

  it('flags risks when critical commercial fields are weak', () => {
    const result = scoreProposalDeterministic({
      summary: 'Short',
      priceAmount: 'bad',
      currency: 'EGP',
      deliveryTimeline: '',
      commercialTerms: '',
      providerListed: false,
      providerCategoryMatch: false,
      opportunityCategorySlug: null
    });

    expect(result.totalScore).toBeLessThan(40);
    expect(result.risks.length).toBeGreaterThan(2);
  });

  it('rejects weights that do not sum to 100', () => {
    expect(() =>
      scoreProposalDeterministic({
        summary: 'Enough text for a basic technical narrative about cartons and QA.',
        priceAmount: '100.00',
        currency: 'EGP',
        deliveryTimeline: 'two weeks',
        commercialTerms: 'net 30',
        providerListed: true,
        providerCategoryMatch: true,
        opportunityCategorySlug: 'packaging-and-printing',
        weights: { ...defaultProposalScoreWeights, technicalCompliance: 26 }
      })
    ).toThrow(/sum to 100/);
  });
});
