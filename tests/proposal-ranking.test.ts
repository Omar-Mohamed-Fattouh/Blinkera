import { describe, expect, it } from 'vitest';
import { estimateDeliveryDays, rankProposalsForOpportunity } from '../packages/domain/src/proposal-ranking';

describe('rankProposalsForOpportunity', () => {
  it('ranks within one category and keeps price/technical/delivery dimensions separate', () => {
    const ranking = rankProposalsForOpportunity([
      {
        proposalId: 'a',
        providerName: 'Alpha Soft',
        priceAmount: '80000.00',
        currency: 'EGP',
        deliveryTimeline: '12 weeks',
        summary: 'Deep technical plan for the booking platform with integrations and QA.',
        score: {
          totalScore: 72,
          criteria: [
            { key: 'technicalCompliance', weight: 25, score: 90, explanation: 'strong' },
            { key: 'priceCompetitiveness', weight: 20, score: 40, explanation: 'pricey' },
            { key: 'providerReliability', weight: 20, score: 80, explanation: 'ok' },
            { key: 'deliveryTimeline', weight: 15, score: 50, explanation: 'slow' },
            { key: 'experienceCertifications', weight: 10, score: 70, explanation: 'ok' },
            { key: 'commercialTerms', weight: 10, score: 70, explanation: 'ok' }
          ],
          risks: []
        }
      },
      {
        proposalId: 'b',
        providerName: 'Budget Builders',
        priceAmount: '55000.00',
        currency: 'EGP',
        deliveryTimeline: '6 weeks',
        summary: 'Cheaper and faster option with thinner technical detail.',
        score: {
          totalScore: 68,
          criteria: [
            { key: 'technicalCompliance', weight: 25, score: 55, explanation: 'thin' },
            { key: 'priceCompetitiveness', weight: 20, score: 95, explanation: 'cheap' },
            { key: 'providerReliability', weight: 20, score: 70, explanation: 'ok' },
            { key: 'deliveryTimeline', weight: 15, score: 90, explanation: 'fast' },
            { key: 'experienceCertifications', weight: 10, score: 50, explanation: 'ok' },
            { key: 'commercialTerms', weight: 10, score: 40, explanation: 'thin' }
          ],
          risks: ['Commercial terms are incomplete.']
        }
      }
    ]);

    expect(ranking.adapter).toBe('deterministic_dev');
    expect(ranking.picks.find((pick) => pick.dimension === 'best_overall')?.proposalId).toBe('a');
    expect(ranking.picks.find((pick) => pick.dimension === 'best_price')?.proposalId).toBe('b');
    expect(ranking.picks.find((pick) => pick.dimension === 'best_technical')?.proposalId).toBe('a');
    expect(ranking.picks.find((pick) => pick.dimension === 'fastest_delivery')?.proposalId).toBe('b');
  });

  it('picks most_trusted from verification, reviews, and recorded agreements', () => {
    const ranking = rankProposalsForOpportunity([
      {
        proposalId: 'newcomer',
        providerName: 'New Co',
        priceAmount: '40000.00',
        currency: 'EGP',
        deliveryTimeline: '4 weeks',
        summary: 'Competitive first offer without platform history.',
        providerVerificationStatus: 'unverified',
        providerReviewAverage: null,
        providerReviewCount: 0,
        providerCompletedAgreementCount: 0,
        score: {
          totalScore: 70,
          criteria: [
            { key: 'technicalCompliance', weight: 25, score: 70, explanation: 'ok' },
            { key: 'priceCompetitiveness', weight: 20, score: 80, explanation: 'ok' },
            { key: 'providerReliability', weight: 20, score: 40, explanation: 'new' },
            { key: 'deliveryTimeline', weight: 15, score: 80, explanation: 'ok' },
            { key: 'experienceCertifications', weight: 10, score: 30, explanation: 'none' },
            { key: 'commercialTerms', weight: 10, score: 70, explanation: 'ok' }
          ],
          risks: []
        }
      },
      {
        proposalId: 'veteran',
        providerName: 'Trusted Co',
        priceAmount: '52000.00',
        currency: 'EGP',
        deliveryTimeline: '5 weeks',
        summary: 'Slightly higher price with verified track record on Blinkera.',
        providerVerificationStatus: 'verified',
        providerReviewAverage: 4.6,
        providerReviewCount: 8,
        providerCompletedAgreementCount: 3,
        score: {
          totalScore: 74,
          criteria: [
            { key: 'technicalCompliance', weight: 25, score: 75, explanation: 'ok' },
            { key: 'priceCompetitiveness', weight: 20, score: 60, explanation: 'ok' },
            { key: 'providerReliability', weight: 20, score: 90, explanation: 'trusted' },
            { key: 'deliveryTimeline', weight: 15, score: 75, explanation: 'ok' },
            { key: 'experienceCertifications', weight: 10, score: 85, explanation: 'reviews' },
            { key: 'commercialTerms', weight: 10, score: 80, explanation: 'ok' }
          ],
          risks: []
        }
      }
    ]);

    expect(ranking.picks.find((pick) => pick.dimension === 'most_trusted')?.proposalId).toBe('veteran');
  });

  it('parses delivery days from week-based timelines', () => {
    expect(estimateDeliveryDays('8 weeks to handover')).toBe(56);
  });
});
