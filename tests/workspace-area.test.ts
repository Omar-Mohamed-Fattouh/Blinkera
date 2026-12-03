import { describe, expect, it } from 'vitest';
import { dashboardAreaForOrganizationKind } from '../frontend/src/lib/server/workspace-area';

describe('dashboardAreaForOrganizationKind', () => {
  it('maps customer/provider/platform kinds', () => {
    expect(dashboardAreaForOrganizationKind('customer')).toBe('customer');
    expect(dashboardAreaForOrganizationKind('provider')).toBe('provider');
    expect(dashboardAreaForOrganizationKind('platform')).toBe('ops');
  });

  it('falls back to hub when kind is missing', () => {
    expect(dashboardAreaForOrganizationKind(undefined)).toBe('hub');
    expect(dashboardAreaForOrganizationKind(null)).toBe('hub');
  });
});
