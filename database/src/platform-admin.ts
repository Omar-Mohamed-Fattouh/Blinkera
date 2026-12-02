import { count, desc, eq, sql } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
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
