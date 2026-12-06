import { describe, expect, it } from 'vitest';
import {
  attributeFieldsForType,
  computeProviderProfileCompleteness,
  isKnownProviderTypeSlug,
  providerTypeCatalog,
  sanitizeProviderTypeAttributes,
  verificationBadgeLabel
} from '../shared/domain/src/provider-types';
import { categoryTaxonomyCatalog, categoryCatalog } from '../shared/domain/src/categories';

describe('provider ecosystem domain foundations', () => {
  it('ships an extensible provider-type seed catalog', () => {
    expect(providerTypeCatalog.length).toBeGreaterThanOrEqual(10);
    expect(isKnownProviderTypeSlug('manufacturer')).toBe(true);
    expect(isKnownProviderTypeSlug('not-a-real-type')).toBe(false);
  });

  it('keeps leaf industry categories for matching while adding parent groups', () => {
    expect(categoryCatalog.length).toBeGreaterThanOrEqual(19);
    expect(categoryTaxonomyCatalog.length).toBe(categoryCatalog.length + 13);
    expect(categoryTaxonomyCatalog.every((row) => row.slug && row.label)).toBe(true);
    expect(categoryTaxonomyCatalog.filter((row) => row.parentSlug === null)).toHaveLength(13);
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

  it('exposes richer typed attribute fields and sanitizes unknown keys', () => {
    const software = attributeFieldsForType('software-company');
    expect(software.some((field) => field.key === 'stack')).toBe(true);
    expect(software.some((field) => field.key === 'security')).toBe(true);

    const logistics = attributeFieldsForType('logistics');
    expect(logistics.some((field) => field.key === 'vehicleTypes')).toBe(true);
    expect(logistics.some((field) => field.key === 'cargoTypes')).toBe(true);

    expect(sanitizeProviderTypeAttributes('manufacturer', {
      moq: ' 500 units ',
      inventPrice: 'EGP 999999',
      capacity: '10k/mo'
    })).toEqual({
      moq: '500 units',
      capacity: '10k/mo'
    });
  });
});
