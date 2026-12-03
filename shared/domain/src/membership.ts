import {
  isOrganizationRole,
  parseOrganizationRoles,
  type OrganizationRole
} from './authorization';

/** Roles that can keep an organization from being orphaned. */
export function isOrganizationOwnerRole(roleList: string): boolean {
  return parseOrganizationRoles(roleList).includes('owner');
}

export function isOrganizationAdminSeat(roleList: string): boolean {
  return parseOrganizationRoles(roleList).some((role) => role === 'owner' || role === 'admin');
}

export function countOrganizationOwners(roleLists: ReadonlyArray<string>): number {
  return roleLists.filter(isOrganizationOwnerRole).length;
}

export type MembershipGuardResult =
  | { allowed: true }
  | { allowed: false; reason: 'forbidden' | 'last_owner' | 'cannot_remove_owner' | 'not_found' | 'invalid_role' | 'already_owner' };

/**
 * Prevent orphan orgs: the last owner may not be removed or demoted.
 * Only owners may remove other owners. Admins may remove non-owners.
 */
export function canRemoveOrganizationMember(input: {
  actorRoleList: string;
  targetRoleList: string;
  ownerCount: number;
  actorHasRemovePermission: boolean;
}): MembershipGuardResult {
  if (!input.actorHasRemovePermission) {
    return { allowed: false, reason: 'forbidden' };
  }

  const targetIsOwner = isOrganizationOwnerRole(input.targetRoleList);
  const actorIsOwner = isOrganizationOwnerRole(input.actorRoleList);

  if (targetIsOwner && !actorIsOwner) {
    return { allowed: false, reason: 'cannot_remove_owner' };
  }

  if (targetIsOwner && input.ownerCount <= 1) {
    return { allowed: false, reason: 'last_owner' };
  }

  return { allowed: true };
}

/**
 * Ownership transfer requires a current owner promoting another existing member.
 * Does not demote the actor automatically — callers may demote after transfer.
 */
export function canTransferOrganizationOwnership(input: {
  actorRoleList: string;
  targetRoleList: string | null;
  targetAlreadyOwner: boolean;
}): MembershipGuardResult {
  if (!isOrganizationOwnerRole(input.actorRoleList)) {
    return { allowed: false, reason: 'forbidden' };
  }
  if (!input.targetRoleList) {
    return { allowed: false, reason: 'not_found' };
  }
  if (input.targetAlreadyOwner) {
    return { allowed: false, reason: 'already_owner' };
  }
  return { allowed: true };
}

/** Demoting/changing role must not leave zero owners. */
export function canChangeOrganizationMemberRole(input: {
  actorRoleList: string;
  targetRoleList: string;
  nextRole: string;
  ownerCount: number;
  actorIsOwner: boolean;
}): MembershipGuardResult {
  if (!input.actorIsOwner) {
    return { allowed: false, reason: 'forbidden' };
  }
  if (!isOrganizationRole(input.nextRole)) {
    return { allowed: false, reason: 'invalid_role' };
  }

  const targetIsOwner = isOrganizationOwnerRole(input.targetRoleList);
  const nextIsOwner = input.nextRole === 'owner';

  if (targetIsOwner && !nextIsOwner && input.ownerCount <= 1) {
    return { allowed: false, reason: 'last_owner' };
  }

  return { allowed: true };
}

export type { OrganizationRole };
