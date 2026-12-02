import { describe, expect, it } from 'vitest';
import {
  computeProviderProfileCompleteness,
  isKnownProviderTypeSlug,
  providerTypeCatalog,
  verificationBadgeLabel
} from '../packages/domain/src/provider-types';
import { categoryTaxonomyCatalog, categoryCatalog } from '../packages/domain/src/categories';

describe('provider ecosystem domain foundations', () => {
  it('ships an extensible provider-type seed catalog', () => {
    expect(providerTypeCatalog.length).toBeGreaterThanOrEqual(10);
    expect(isKnownProviderTypeSlug('manufacturer')).toBe(true);
    expect(isKnownProviderTypeSlug('not-a-real-type')).toBe(false);
  });

  it('keeps leaf industry categories for matching while adding parent groups', () => {
    expect(categoryCatalog).toHaveLength(19);
    expect(categoryTaxonomyCatalog.length).toBe(19 + 8);
    expect(categoryTaxonomyCatalog.every((row) => row.slug && row.label)).toBe(true);
    expect(categoryTaxonomyCatalog.filter((row) => row.parentSlug === null)).toHaveLength(8);
  });

  it('computes completeness without inventing reputation', () => {
    expect(computeProviderProfileCompleteness({
      summary: 'short',
      serviceArea: '',
      providerTypeSlug: null,
      categoryCount: 0,
      capabilityCount: 0
    })).toBe(0);

    expect(computeProviderProfileCompleteness({
      summary: 'A professional manufacturing company specializing in custom industrial production for export buyers.',
      serviceArea: 'Cairo',
      providerTypeSlug: 'manufacturer',
      categoryCount: 2,
      capabilityCount: 3,
      websiteUrl: 'https://example.test',
      hqCity: 'Cairo',
      yearEstablished: 2012,
      portfolioCount: 1,
      documentCount: 1
    })).toBe(100);

    expect(computeProviderProfileCompleteness({
      summary: 'A professional manufacturing company specializing in custom industrial production for export buyers.',
      serviceArea: 'Cairo',
      providerTypeSlug: 'manufacturer',
      categoryCount: 2,
      capabilityCount: 3,
      websiteUrl: 'https://example.test',
      hqCity: 'Cairo',
      yearEstablished: 2012
    })).toBe(80);

    expect(verificationBadgeLabel('verified')).toContain('Verified');
    expect(verificationBadgeLabel('unverified')).toBe('Unverified');
  });
});
