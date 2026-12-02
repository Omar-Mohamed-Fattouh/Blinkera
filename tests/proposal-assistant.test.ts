import { describe, expect, it } from 'vitest';
import { buildProposalAssistantSignals } from '../packages/domain/src/proposals';

describe('proposal assistant signals', () => {
  it('labels gaps without claiming win probability', () => {
    const thin = buildProposalAssistantSignals({
      title: 'Offer',
      summary: 'Short',
      priceAmount: 'bad',
      currency: 'EG',
      deliveryTimeline: '',
      commercialTerms: '',
      providerHasType: false,
      categoryFit: false
    });
    expect(thin.adapter).toBe('deterministic_dev');
    expect(thin.gaps.length).toBeGreaterThan(2);
    expect(thin.nextActions[0]).toBeTruthy();
    expect(JSON.stringify(thin)).not.toMatch(/win rate|guaranteed/i);

    const strong = buildProposalAssistantSignals({
      title: 'Export carton manufacturing run',
      summary: 'We will produce and print food-grade export cartons with QC samples, packing list, and staged delivery for the first production lot.',
      priceAmount: '45000.00',
      currency: 'EGP',
      deliveryTimeline: '5–7 weeks after artwork lock',
      commercialTerms: '40% deposit, 60% before shipment. Two revision rounds included.',
      providerHasType: true,
      categoryFit: true
    });
    expect(strong.readinessScore).toBeGreaterThanOrEqual(80);
    expect(strong.gaps).toEqual([]);
  });
});
