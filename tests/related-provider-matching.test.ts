import { describe, expect, it } from 'vitest';
import { ecoEntityKeys, type EcoData } from '../shared/domain/src/provider-ecosystem';
import {
  matchProviderIntelligence,
  type IntelligenceProfile,
  type IntelligenceRecord,
  type MatchOpportunity
} from '../shared/domain/src/provider-intelligence';

const record = (id: string, data: EcoData): IntelligenceRecord => ({
  id, data, attributes: {}, verificationStatus: 'provider_reported', flagged: false, updatedAt: null
});

function provider(categories: string[], offering: string): IntelligenceProfile {
  const records = Object.fromEntries(ecoEntityKeys.map((key) => [key, []])) as unknown as IntelligenceProfile['records'];
  records.specializations = [record('spec', { primaryCategories: categories })];
  records.offerings = [record('offering', { title: offering, category: categories[0]!, availability: 'available' })];
  return { organizationId: 'provider', name: 'Provider', listingStatus: 'listed', accountStatus: 'active', verificationStatus: 'not_submitted', records, files: [], reviews: [] };
}

function opportunity(category: string, title: string, brief = ''): MatchOpportunity {
  return { id: 'opportunity', title, brief, category, customerOrganizationId: 'buyer', criteria: {} };
}

describe('related provider matching', () => {
  const cotton = provider(['raw-materials', 'suppliers'], 'Egyptian cotton knit fabric');

  it('recommends a fabric supplier for cotton clothing production as a potential match', () => {
    const match = matchProviderIntelligence(cotton, opportunity('manufacturing', 'Knit polo production', 'Manufacture polo shirts from Egyptian cotton.'));
    expect(match.eligibility).toBe('potential');
    expect(match.constraints.find((c) => c.key === 'category')?.status).toBe('unknown');
    expect(match.explanation.en).toContain('Egyptian cotton knit fabric');
    expect(match.evidence.some((e) => e.id === 'offering')).toBe(true);
  });

  it('supports Arabic clothing projects and unspecified textile materials', () => {
    expect(matchProviderIntelligence(cotton, opportunity('manufacturing', 'إنشاء براند هدوم')).eligibility).toBe('potential');
    expect(matchProviderIntelligence(cotton, opportunity('apparel-manufacturing', 'تصنيع ملابس قطنية')).eligibility).toBe('potential');
    expect(matchProviderIntelligence(provider(['apparel-manufacturing'], 'Apparel manufacturing'),
      opportunity('manufacturing', 'Clothing production')).eligibility).toBe('potential');
  });

  it('excludes unrelated categories, incompatible materials, and unavailable offerings', () => {
    for (const category of ['logistics', 'packaging-and-printing', 'digital-marketing', 'software-development']) {
      expect(matchProviderIntelligence(cotton, opportunity(category, 'Cotton clothing brand', 'Cotton shirts')).eligibility).toBe('ineligible');
    }
    expect(matchProviderIntelligence(provider(['raw-materials'], 'Steel sheets'),
      opportunity('manufacturing', 'Cotton clothing production')).eligibility).toBe('ineligible');
    expect(matchProviderIntelligence(cotton, opportunity('manufacturing', 'Steel furniture production')).eligibility).toBe('ineligible');
    expect(matchProviderIntelligence(cotton, opportunity('manufacturing', 'Polyester clothing production')).eligibility).toBe('ineligible');
    expect(matchProviderIntelligence(cotton, opportunity('manufacturing', 'Cotton shirts', 'Fabric is supplied by the buyer.')).eligibility).toBe('ineligible');

    const unavailable = provider(['raw-materials'], 'Cotton fabric');
    unavailable.records.offerings[0]!.data.availability = 'unavailable';
    expect(matchProviderIntelligence(unavailable, opportunity('manufacturing', 'Cotton shirts')).eligibility).toBe('ineligible');
  });

  it('preserves mandatory constraints and exact category matching', () => {
    const certified = opportunity('manufacturing', 'Cotton shirts');
    certified.criteria.requiredCertifications = ['ISO 9001'];
    const match = matchProviderIntelligence(cotton, certified);
    expect(match.constraints.find((c) => c.key === 'certification:ISO 9001')?.status).toBe('unknown');

    const suspended = { ...cotton, accountStatus: 'suspended' };
    expect(matchProviderIntelligence(suspended, opportunity('manufacturing', 'Cotton shirts')).eligibility).toBe('ineligible');
    const own = { ...opportunity('manufacturing', 'Cotton shirts'), customerOrganizationId: 'provider' };
    expect(matchProviderIntelligence(cotton, own).eligibility).toBe('ineligible');
    expect(matchProviderIntelligence(cotton, opportunity('raw-materials', 'Cotton fabric')).eligibility).toBe('eligible');
  });
});
