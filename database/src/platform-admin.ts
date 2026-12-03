import { and, count, desc, eq, sql } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { isPlatformOpsRole } from '@blinkera/domain/authorization';
import {
  canChangeOrganizationMemberRole,
  countOrganizationOwners,
  isOrganizationOwnerRole
} from '@blinkera/domain/membership';
import { authorizePlatformAction } from './access';
import { member, organization, user } from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

/**
 * Read-only platform directory for ops console.
 * Does not mutate users/roles; no invented metrics.
 */
export async function getPlatformAdminDirectory<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; organizationLimit?: number; userLimit?: number }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'opportunity:read'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const organizationLimit = Math.min(Math.max(input.organizationLimit ?? 40, 1), 100);
  const userLimit = Math.min(Math.max(input.userLimit ?? 40, 1), 100);

  const [kindCounts] = await db
    .select({
      customers: sql<number>`count(*) filter (where ${organization.kind} = 'customer')`,
      providers: sql<number>`count(*) filter (where ${organization.kind} = 'provider')`,
      platform: sql<number>`count(*) filter (where ${organization.kind} = 'platform')`
    })
    .from(organization);

  const [userTotal] = await db.select({ value: count() }).from(user);

  const organizations = await db
    .select({
      id: organization.id,
      name: organization.name,
      slug: organization.slug,
      kind: organization.kind,
      createdAt: organization.createdAt
    })
    .from(organization)
    .orderBy(desc(organization.createdAt))
    .limit(organizationLimit);

  const users = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerified: user.emailVerified,
      createdAt: user.createdAt
    })
    .from(user)
    .orderBy(desc(user.createdAt))
    .limit(userLimit);

  const platformMembers = await db
    .select({
      memberId: member.id,
      organizationId: member.organizationId,
      userId: member.userId,
      role: member.role,
      email: user.email,
      name: user.name
    })
    .from(member)
    .innerJoin(organization, eq(organization.id, member.organizationId))
    .innerJoin(user, eq(user.id, member.userId))
    .where(eq(organization.kind, 'platform'))
    .orderBy(desc(member.createdAt))
    .limit(40);

  return {
    status: 'ok' as const,
    honesty:
      'Directory lists live organizations, users, and platform memberships from the connected database. It does not invent seats, verification, or revenue.',
    staffRole: staff.role,
    canManagePlatformRoles: isOrganizationOwnerRole(staff.role),
    totals: {
      customers: Number(kindCounts?.customers ?? 0),
      providers: Number(kindCounts?.providers ?? 0),
      platform: Number(kindCounts?.platform ?? 0),
      users: Number(userTotal?.value ?? 0)
    },
    organizations,
    users,
    platformMembers
  };
}

/**
 * Platform owner can change staff seat roles. Last owner cannot be demoted (MDB-020 / MDB-025).
 * Categories remain seed/migration controlled — this does not invent taxonomy.
 */
export async function updatePlatformMemberRole<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    memberId: string;
    nextRole: string;
  }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'opportunity:prepare'
  });
  if (!staff || !isOrganizationOwnerRole(staff.role) || !isPlatformOpsRole(staff.role)) {
    return { status: 'forbidden' as const };
  }

  const [target] = await db
    .select({
      id: member.id,
      organizationId: member.organizationId,
      userId: member.userId,
      role: member.role,
      kind: organization.kind
    })
    .from(member)
    .innerJoin(organization, eq(organization.id, member.organizationId))
    .where(eq(member.id, input.memberId))
    .limit(1);

  if (!target || target.kind !== 'platform') {
    return { status: 'not_found' as const };
  }

  const peers = await db
    .select({ role: member.role })
    .from(member)
    .where(eq(member.organizationId, target.organizationId));

  const guard = canChangeOrganizationMemberRole({
    actorRoleList: staff.role,
    targetRoleList: target.role,
    nextRole: input.nextRole,
    ownerCount: countOrganizationOwners(peers.map((row) => row.role)),
    actorIsOwner: true
  });
  if (!guard.allowed) {
    return { status: guard.reason };
  }

  // Platform seats: owner/admin/member/finance/support — never invent other roles.
  const allowed = new Set(['owner', 'admin', 'member', 'finance', 'support']);
  if (!allowed.has(input.nextRole)) {
    return { status: 'invalid_role' as const };
  }

  await db
    .update(member)
    .set({ role: input.nextRole })
    .where(and(
      eq(member.id, target.id),
      eq(member.organizationId, target.organizationId)
    ));

  return {
    status: 'updated' as const,
    memberId: target.id,
    userId: target.userId,
    previousRole: target.role,
    nextRole: input.nextRole
  };
}
