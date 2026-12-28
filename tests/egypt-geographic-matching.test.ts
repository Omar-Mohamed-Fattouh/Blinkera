import { describe, expect, it } from 'vitest';
import { ecoEntityKeys, type EcoData } from '../shared/domain/src/provider-ecosystem';
import { matchProviderIntelligence, type IntelligenceProfile, type IntelligenceRecord } from '../shared/domain/src/provider-intelligence';

const now = new Date('2026-12-26T12:00:00Z');
const record = (data: EcoData): IntelligenceRecord => ({
  id: 'record', data, attributes: {}, verificationStatus: 'provider_reported', flagged: false, updatedAt: now.toISOString()
});

function match(serviceArea: string, location: string, extra: Partial<Record<string, EcoData>> = {}, criteria: Record<string, unknown> = {}) {
  const records = Object.fromEntries(ecoEntityKeys.map((key) => [key, []])) as unknown as IntelligenceProfile['records'];
  records.specializations = [record({ primaryCategories: ['consulting'] })];
  records.identity = [record({ serviceArea })];
  for (const [key, data] of Object.entries(extra)) {
    if (data !== undefined) {
      records[key as keyof typeof records] = [record(data)];
    }
  }
  const profile: IntelligenceProfile = {
    organizationId: 'provider', name: 'Provider', listingStatus: 'listed', accountStatus: 'active',
    verificationStatus: 'not_submitted', records, files: [], reviews: []
  };
  return matchProviderIntelligence(profile, {
    id: 'opportunity', title: 'Feasibility study', brief: '', category: 'consulting',
    customerOrganizationId: 'buyer', criteria: { location, country: 'Egypt', ...criteria }
  }, now);
}

const status = (result: ReturnType<typeof match>, key: string) => result.constraints.find((c) => c.key === key)?.status;

describe('Egyptian geographic matching and delivery periods', () => {
  it('matches cities across Arabic and English and recognizes regional coverage', () => {
    expect(status(match('El Mahalla El Kubra', 'المحلة الكبرى'), 'location')).toBe('satisfied');
    expect(status(match('محافظات الدلتا', 'Tanta'), 'location')).toBe('satisfied');
    expect(status(match('Nile Delta', 'المنصورة'), 'location')).toBe('satisfied');
    expect(status(match('Upper Egypt', 'أسوان'), 'location')).toBe('satisfied');
    expect(status(match('القاهرة والجيزة والإسكندرية', 'Giza'), 'location')).toBe('satisfied');
    expect(status(match('جميع محافظات مصر', 'العريش'), 'location')).toBe('satisfied');
  });

  it('does not expand local coverage to the whole country', () => {
    expect(status(match('Upper Egypt', 'Cairo'), 'location')).toBe('failed');
    expect(status(match('Cairo, Egypt', 'Aswan'), 'location')).toBe('failed');
    expect(status(match('Marsa Matrouh', 'Marsa Alam'), 'location')).toBe('failed');
    expect(status(match('Cairo', 'Aswan', { locations: { city: 'Cairo', country: 'Egypt' } }), 'location')).toBe('failed');
    expect(status(match('Cairo', 'Aswan', { identity: { serviceArea: 'Cairo', operatingCountries: ['مصر'] } }), 'location')).toBe('satisfied');
    expect(status(match('Riyadh', 'Riyadh'), 'location')).toBe('satisfied');
  });

  it('counts recurring capacity over the time available before the deadline', () => {
    const capacity = { capacity: { capacityAmount: '500', capacityUnit: 'unit', capacityPeriod: 'month' } };
    const base = { quantity: '1000', quantityUnit: 'unit' };
    expect(status(match('Egypt', 'Cairo', capacity, { ...base, timeline: '2027-03-26' }), 'capacity')).toBe('satisfied');
    expect(status(match('Egypt', 'Cairo', capacity, { ...base, timeline: '2027-01-05' }), 'capacity')).toBe('failed');
    expect(status(match('Egypt', 'Cairo', capacity, base), 'capacity')).toBe('failed');
  });

  it('uses readable Arabic category names in matching explanations', () => {
    const constraint = match('Egypt', 'Cairo').constraints.find((c) => c.key === 'category');
    expect(constraint?.ar).toContain('الاستشارات');
    expect(constraint?.ar).not.toContain('consulting');
  });
});
