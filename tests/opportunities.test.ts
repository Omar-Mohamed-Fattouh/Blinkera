import { describe, expect, it } from 'vitest';
import {
  buildOpportunityPublicBrief,
  canPublishOpportunity,
  canTransitionOpportunity,
  evaluateProviderEligibility
} from '../shared/domain/src/opportunities';
import { platformRoleAllows, roleAllows } from '../shared/domain/src/authorization';

describe('opportunity rules', () => {
  it('publishes only from draft and keeps closed terminal', () => {
    expect(canPublishOpportunity('draft')).toBe(true);
    expect(canPublishOpportunity('published')).toBe(false);
    expect(canTransitionOpportunity('draft', 'published')).toBe(true);
    expect(canTransitionOpportunity('published', 'closed')).toBe(true);
    expect(canTransitionOpportunity('closed', 'published')).toBe(false);
  });

  it('matches listed providers by category and blocks the customer organization', () => {
    expect(evaluateProviderEligibility({
      providerOrganizationId: 'org-provider',
      customerOrganizationId: 'org-customer',
      profileStatus: 'listed',
      categorySlugs: ['packaging-and-printing'],
      opportunityCategorySlug: 'packaging-and-printing'
    })).toEqual({
      eligible: true,
      reason: 'Listed provider with matching category.'
    });
    expect(evaluateProviderEligibility({
      providerOrganizationId: 'org-customer',
      customerOrganizationId: 'org-customer',
      profileStatus: 'listed',
      categorySlugs: ['packaging-and-printing'],
      opportunityCategorySlug: 'packaging-and-printing'
    }).eligible).toBe(false);
    expect(evaluateProviderEligibility({
      providerOrganizationId: 'org-provider',
      customerOrganizationId: 'org-customer',
      profileStatus: 'draft',
      categorySlugs: ['packaging-and-printing'],
      opportunityCategorySlug: 'packaging-and-printing'
    }).eligible).toBe(false);
    expect(evaluateProviderEligibility({
      providerOrganizationId: 'org-provider',
      customerOrganizationId: 'org-customer',
      profileStatus: 'listed',
      categorySlugs: ['logistics-and-fulfillment'],
      opportunityCategorySlug: 'packaging-and-printing'
    }).eligible).toBe(false);
  });

  it('builds a public brief without claiming live AI and grants platform publish only on platform roles', () => {
    const brief = buildOpportunityPublicBrief({
      projectName: 'Export cartons',
      objective: 'Find a packaging partner.',
      budget: 'EGP 40k',
      deadline: 'June',
      analysisSummary: 'Deterministic development analysis only. This is not a live AI model result.'
    });
    expect(brief).toContain('Export cartons');
    expect(brief).not.toContain('not a live AI model');
    expect(brief).not.toContain('EGP 40k');
    expect(brief).toContain('June');
    expect(platformRoleAllows('owner', 'opportunity:publish')).toBe(true);
    expect(platformRoleAllows('member', 'opportunity:publish')).toBe(false);
    expect(roleAllows('member', 'opportunity:respond')).toBe(true);
  });
});
