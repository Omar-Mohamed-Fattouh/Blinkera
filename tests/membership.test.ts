import { describe, expect, it } from 'vitest';
import {
  canChangeOrganizationMemberRole,
  canRemoveOrganizationMember,
  canTransferOrganizationOwnership,
  countOrganizationOwners,
  isOrganizationOwnerRole
} from '../packages/domain/src/membership';

describe('organization membership guards (MDB-025)', () => {
  it('counts owners and identifies owner role lists', () => {
    expect(isOrganizationOwnerRole('owner')).toBe(true);
    expect(isOrganizationOwnerRole('admin')).toBe(false);
    expect(countOrganizationOwners(['owner', 'admin', 'member', 'owner'])).toBe(2);
  });

  it('blocks removing the last owner and non-owners removing owners', () => {
    expect(canRemoveOrganizationMember({
      actorRoleList: 'owner',
      targetRoleList: 'owner',
      ownerCount: 1,
      actorHasRemovePermission: true
    })).toEqual({ allowed: false, reason: 'last_owner' });

    expect(canRemoveOrganizationMember({
      actorRoleList: 'admin',
      targetRoleList: 'owner',
      ownerCount: 2,
      actorHasRemovePermission: true
    })).toEqual({ allowed: false, reason: 'cannot_remove_owner' });

    expect(canRemoveOrganizationMember({
      actorRoleList: 'owner',
      targetRoleList: 'admin',
      ownerCount: 1,
      actorHasRemovePermission: true
    }).allowed).toBe(true);
  });

  it('allows ownership transfer only from an owner to a non-owner member', () => {
    expect(canTransferOrganizationOwnership({
      actorRoleList: 'admin',
      targetRoleList: 'member',
      targetAlreadyOwner: false
    })).toEqual({ allowed: false, reason: 'forbidden' });

    expect(canTransferOrganizationOwnership({
      actorRoleList: 'owner',
      targetRoleList: null,
      targetAlreadyOwner: false
    })).toEqual({ allowed: false, reason: 'not_found' });

    expect(canTransferOrganizationOwnership({
      actorRoleList: 'owner',
      targetRoleList: 'member',
      targetAlreadyOwner: false
    }).allowed).toBe(true);
  });

  it('blocks demoting the last owner', () => {
    expect(canChangeOrganizationMemberRole({
      actorRoleList: 'owner',
      targetRoleList: 'owner',
      nextRole: 'admin',
      ownerCount: 1,
      actorIsOwner: true
    })).toEqual({ allowed: false, reason: 'last_owner' });
  });
});
