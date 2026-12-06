import { describe, expect, it } from 'vitest';
import {
  isPlatformCeoRole,
  isPlatformFinanceRole,
  isPlatformOpsRole,
  isPlatformSupportRole,
  permissionsForRoles,
  platformRoleAllows,
  roleAllows
} from '../shared/domain/src/authorization';
import { safeInvitationPath, safePostAuthPath } from '../shared/contracts/src/auth';

describe('organization authorization', () => {
  it('grants request access to members and keeps destructive organization access with the owner', () => {
    expect(roleAllows('member', 'request:create')).toBe(true);
    expect(roleAllows('member', 'project:create')).toBe(true);
    expect(roleAllows('member', 'provider:read')).toBe(true);
    expect(roleAllows('member', 'provider:manage')).toBe(false);
    expect(roleAllows('admin', 'provider:manage')).toBe(true);
    expect(roleAllows('member', 'member:invite')).toBe(false);
    expect(roleAllows('admin', 'member:invite')).toBe(true);
    expect(roleAllows('admin', 'organization:delete')).toBe(false);
    expect(roleAllows('owner', 'organization:delete')).toBe(true);
    expect(roleAllows('member,admin', 'member:invite')).toBe(true);
  });

  it('does not grant permissions for unknown or blank roles', () => {
    expect(permissionsForRoles('platform-admin').size).toBe(0);
    expect(roleAllows(' owner ', 'organization:read')).toBe(true);
    expect(roleAllows('', 'request:read')).toBe(false);
    expect(roleAllows('member,not-a-role', 'request:read')).toBe(true);
    expect(roleAllows('member,not-a-role', 'organization:delete')).toBe(false);
  });

  it('splits Ops Admin writes from CEO intelligence reads', () => {
    expect(isPlatformOpsRole('admin')).toBe(true);
    expect(isPlatformOpsRole('owner')).toBe(true);
    expect(isPlatformOpsRole('member')).toBe(false);
    expect(isPlatformCeoRole('member')).toBe(true);
    expect(isPlatformCeoRole('admin')).toBe(false);

    expect(platformRoleAllows('member', 'commerce:read')).toBe(true);
    expect(platformRoleAllows('member', 'opportunity:read')).toBe(true);
    expect(platformRoleAllows('member', 'project:review')).toBe(true);
    expect(platformRoleAllows('member', 'opportunity:publish')).toBe(false);
    expect(platformRoleAllows('member', 'proposal:evaluate')).toBe(false);
    expect(platformRoleAllows('member', 'proposal:shortlist')).toBe(false);
    expect(platformRoleAllows('member', 'provider:verify')).toBe(false);
    expect(platformRoleAllows('member', 'negotiation:moderate')).toBe(false);
    expect(platformRoleAllows('admin', 'opportunity:publish')).toBe(true);
    expect(platformRoleAllows('admin', 'proposal:shortlist')).toBe(true);

    expect(safePostAuthPath('/blinkera-ceo')).toBe('/blinkera-ceo');
    expect(safePostAuthPath('/platform')).toBe('/platform');

    expect(isPlatformSupportRole('support')).toBe(true);
    expect(isPlatformFinanceRole('finance')).toBe(true);
    expect(isPlatformCeoRole('support')).toBe(false);
    expect(isPlatformCeoRole('finance')).toBe(false);
    expect(platformRoleAllows('support', 'opportunity:publish')).toBe(false);
    expect(platformRoleAllows('finance', 'proposal:shortlist')).toBe(false);
    expect(roleAllows('member', 'support:ticket:create')).toBe(true);
  });

  it('accepts only same-application invitation paths', () => {
    expect(safeInvitationPath('/organizations/invitations/abcDEF_12-34')).toBe(
      '/organizations/invitations/abcDEF_12-34'
    );
    expect(safeInvitationPath('/organizations/invitations/abcDEF_12-34/../../account')).toBeNull();
    expect(safeInvitationPath('https://example.test/organizations/invitations/abcDEF_12-34')).toBeNull();
    expect(safeInvitationPath('/account')).toBeNull();
  });
});
