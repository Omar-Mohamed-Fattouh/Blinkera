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
    expect(thin.dimensions.some((row) => !row.passed)).toBe(true);
    expect(thin.nextActions[0]).toBeTruthy();
    expect(thin.honesty).toMatch(/not predicted win rate/i);
    expect(JSON.stringify({ ...thin, honesty: undefined })).not.toMatch(/guaranteed|predicted win/i);

    const strong = buildProposalAssistantSignals({
      title: 'Export carton manufacturing run',
      summary: 'We will produce and print food-grade export cartons with QC samples, packing list, and staged delivery for the first production lot.',
      priceAmount: '45000.00',
      currency: 'EGP',
      deliveryTimeline: '5–7 weeks after artwork lock',
      commercialTerms: '40% deposit, 60% before shipment. Two revision rounds included.',
      providerHasType: true,
      categoryFit: true,
      opportunityPublicBrief: 'Need food-grade export cartons with QC samples and packing list for production lot.'
    });
    expect(strong.readinessScore).toBeGreaterThanOrEqual(80);
    expect(strong.gaps).toEqual([]);
    expect(strong.dimensions.find((row) => row.key === 'briefAlignment')?.passed).toBe(true);
    expect(strong.dimensions.find((row) => row.key === 'paymentSchedule')?.passed).toBe(true);
  });

  it('flags weak brief alignment without inventing content', () => {
    const misaligned = buildProposalAssistantSignals({
      title: 'General services proposal',
      summary: 'Our team delivers excellent outcomes with flexible staffing and competitive commercial packages for enterprise clients worldwide.',
      priceAmount: '12000.00',
      currency: 'EGP',
      deliveryTimeline: '4 weeks',
      commercialTerms: 'Net 30 invoicing after acceptance. Warranty on deliverables for 30 days.',
      providerHasType: true,
      categoryFit: true,
      opportunityPublicBrief: 'Need cold-chain logistics for dairy shipments between Cairo and Alexandria with reefer capacity.'
    });
    expect(misaligned.dimensions.find((row) => row.key === 'briefAlignment')?.passed).toBe(false);
    expect(misaligned.gaps.some((gap) => /public brief/i.test(gap))).toBe(true);
  });
});
