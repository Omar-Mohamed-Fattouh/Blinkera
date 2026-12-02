import { describe, expect, it } from 'vitest';
import {
  invitationFormSchema,
  inviteRolesForOrganizationKind,
  isInviteRoleAllowedForOrganizationKind
} from '../packages/contracts/src/auth';
import { blinkeraOrgRoles } from '../packages/auth/src/organization-access';

describe('organization invitation roles', () => {
  it('limits tenant invites to admin and member', () => {
    expect(inviteRolesForOrganizationKind('customer')).toEqual(['admin', 'member']);
    expect(inviteRolesForOrganizationKind('provider')).toEqual(['admin', 'member']);
    expect(isInviteRoleAllowedForOrganizationKind('customer', 'finance')).toBe(false);
    expect(isInviteRoleAllowedForOrganizationKind('provider', 'support')).toBe(false);
  });

  it('allows finance and support seats on the platform organization', () => {
    expect(inviteRolesForOrganizationKind('platform')).toEqual([
      'admin',
      'member',
      'finance',
      'support'
    ]);
    expect(isInviteRoleAllowedForOrganizationKind('platform', 'finance')).toBe(true);
    expect(isInviteRoleAllowedForOrganizationKind('platform', 'support')).toBe(true);
  });

  it('accepts finance and support in the invitation form schema', () => {
    expect(invitationFormSchema.safeParse({
      email: 'finance@blinkera.local',
      role: 'finance'
    }).success).toBe(true);
    expect(invitationFormSchema.safeParse({
      email: 'support@blinkera.local',
      role: 'support'
    }).success).toBe(true);
    expect(invitationFormSchema.safeParse({
      email: 'ops@blinkera.local',
      role: 'owner'
    }).success).toBe(false);
  });

  it('registers finance and support roles in Better Auth access control', () => {
    expect(Object.keys(blinkeraOrgRoles).sort()).toEqual([
      'admin',
      'finance',
      'member',
      'owner',
      'support'
    ]);
  });
});
