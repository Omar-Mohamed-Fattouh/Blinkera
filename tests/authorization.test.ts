import { describe, expect, it } from 'vitest';
import { permissionsForRoles, roleAllows } from '../packages/domain/src/authorization';
import { safeInvitationPath } from '../packages/contracts/src/auth';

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

  it('accepts only same-application invitation paths', () => {
    expect(safeInvitationPath('/organizations/invitations/abcDEF_12-34')).toBe(
      '/organizations/invitations/abcDEF_12-34'
    );
    expect(safeInvitationPath('/organizations/invitations/abcDEF_12-34/../../account')).toBeNull();
    expect(safeInvitationPath('https://example.test/organizations/invitations/abcDEF_12-34')).toBeNull();
    expect(safeInvitationPath('/account')).toBeNull();
  });
});
