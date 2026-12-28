import { and, asc, eq } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { roleAllows } from '@blinkera/domain/authorization';
import {
  canRemoveOrganizationMember,
  canTransferOrganizationOwnership,
  countOrganizationOwners,
  isOrganizationOwnerRole
} from '@blinkera/domain/membership';
import { authorizeOrganizationAction } from './access';
import { member, session, user } from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

export async function listOrganizationMembers<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; organizationId: string }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'organization:read'
  });
  if (!membership) {
    return { status: 'forbidden' as const, members: [] };
  }

  const rows = await db
    .select({
      memberId: member.id,
      userId: member.userId,
      role: member.role,
      name: user.name,
      email: user.email,
      createdAt: member.createdAt
    })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(eq(member.organizationId, input.organizationId))
    .orderBy(asc(user.name));

  return {
    status: 'ok' as const,
    members: rows,
    ownerCount: countOrganizationOwners(rows.map((row) => row.role)),
    canManageMembers: roleAllows(membership.role, 'member:remove')
  };
}

export async function removeOrganizationMember<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; organizationId: string; memberId: string }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'member:remove'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const members = await db
    .select({
      id: member.id,
      userId: member.userId,
      role: member.role
    })
    .from(member)
    .where(eq(member.organizationId, input.organizationId));

  const target = members.find((row) => row.id === input.memberId);
  if (!target) {
    return { status: 'not_found' as const };
  }

  const guard = canRemoveOrganizationMember({
    actorRoleList: membership.role,
    targetRoleList: target.role,
    ownerCount: countOrganizationOwners(members.map((row) => row.role)),
    actorHasRemovePermission: true
  });
  if (!guard.allowed) {
    return { status: guard.reason };
  }

  await db.transaction(async (transaction) => {
    await transaction
      .delete(member)
      .where(and(
        eq(member.id, target.id),
        eq(member.organizationId, input.organizationId)
      ));
    await transaction
      .update(session)
      .set({ activeOrganizationId: null, updatedAt: new Date() })
      .where(and(
        eq(session.userId, target.userId),
        eq(session.activeOrganizationId, input.organizationId)
      ));
  });

  return { status: 'removed' as const, removedUserId: target.userId };
}

/**
 * Promotes target member to owner. Optionally demotes the acting owner to admin
 * so a single clear “hand off” path exists without orphaning the org mid-flight.
 */
export async function transferOrganizationOwnership<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    organizationId: string;
    targetMemberId: string;
    demoteActorToAdmin?: boolean;
  }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'organization:update'
  });
  if (!membership || !isOrganizationOwnerRole(membership.role)) {
    return { status: 'forbidden' as const };
  }

  return db.transaction(async (transaction) => {
    const members = await transaction
      .select({
        id: member.id,
        userId: member.userId,
        role: member.role
      })
      .from(member)
      .where(eq(member.organizationId, input.organizationId));

    const target = members.find((row) => row.id === input.targetMemberId);
    const guard = canTransferOrganizationOwnership({
      actorRoleList: membership.role,
      targetRoleList: target?.role ?? null,
      targetAlreadyOwner: target ? isOrganizationOwnerRole(target.role) : false
    });
    if (!guard.allowed) {
      return { status: guard.reason };
    }
    if (!target) {
      return { status: 'not_found' as const };
    }

    await transaction
      .update(member)
      .set({ role: 'owner' })
      .where(and(
        eq(member.id, target.id),
        eq(member.organizationId, input.organizationId)
      ));

    if (input.demoteActorToAdmin !== false) {
      const actorRow = members.find((row) => row.userId === input.userId);
      if (actorRow && actorRow.id !== target.id) {
        await transaction
          .update(member)
          .set({ role: 'admin' })
          .where(and(
            eq(member.id, actorRow.id),
            eq(member.organizationId, input.organizationId)
          ));
      }
    }

    return { status: 'transferred' as const, newOwnerUserId: target.userId };
  });
}
