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
import {
  member,
  opportunities,
  organization,
  projectRequirements,
  projects,
  providerProfiles,
  user
} from './schema';
import { isSyntheticOrganizationSql, isSyntheticUserEmailSql } from './synthetic';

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
  input: {
    userId: string;
    organizationLimit?: number;
    userLimit?: number;
    search?: string;
    kind?: 'customer' | 'provider' | 'platform';
    page?: number;
  }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'opportunity:read'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const organizationLimit = Math.min(Math.max(input.organizationLimit ?? 60, 1), 200);
  const userLimit = Math.min(Math.max(input.userLimit ?? 60, 1), 200);

  const [kindCounts] = await db
    .select({
      customers: sql<number>`count(*) filter (where ${organization.kind} = 'customer')`,
      providers: sql<number>`count(*) filter (where ${organization.kind} = 'provider')`,
      platform: sql<number>`count(*) filter (where ${organization.kind} = 'platform')`,
      synthCustomers: sql<number>`count(*) filter (where ${organization.kind} = 'customer' and ${isSyntheticOrganizationSql()})`,
      synthProviders: sql<number>`count(*) filter (where ${organization.kind} = 'provider' and ${isSyntheticOrganizationSql()})`
    })
    .from(organization);

  const [userTotal] = await db.select({ value: count() }).from(user);
  const [importedSimulation] = await db.select({ value: count() }).from(user)
    .where(sql`lower(${user.email}) like '%@example.com' or lower(${user.email}) like '%@%.example.com'`);
  const [synthUsers] = await db
    .select({ value: count() })
    .from(user)
    .where(isSyntheticUserEmailSql());

  const [projectStatus] = await db
    .select({
      total: count(),
      awaitingReview: sql<number>`count(*) filter (where ${projects.status} = 'awaiting_review')`,
      approved: sql<number>`count(*) filter (where ${projects.status} = 'approved')`,
      draft: sql<number>`count(*) filter (where ${projects.status} = 'draft')`,
      active: sql<number>`count(*) filter (where ${projects.status} = 'active')`,
      submitted: sql<number>`count(*) filter (where ${projects.status} = 'submitted')`,
      underAnalysis: sql<number>`count(*) filter (where ${projects.status} = 'under_analysis')`,
      needsClarification: sql<number>`count(*) filter (where ${projects.status} = 'needs_clarification')`,
      completed: sql<number>`count(*) filter (where ${projects.status} = 'completed')`,
      cancelled: sql<number>`count(*) filter (where ${projects.status} = 'cancelled')`
    })
    .from(projects);

  const [requirementTotal] = await db.select({ value: count() }).from(projectRequirements);
  const [opportunityTotal] = await db.select({ value: count() }).from(opportunities);
  const [listedProviders] = await db
    .select({ value: count() })
    .from(providerProfiles)
    .where(eq(providerProfiles.status, 'listed'));

  const search = input.search?.trim().slice(0, 200) ?? '';
  const pattern = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
  const page = Math.max(1, Math.floor(Number.isFinite(input.page) ? input.page! : 1));
  const organizationFilter = and(
    input.kind ? eq(organization.kind, input.kind) : undefined,
    search ? sql`(${organization.name} ilike ${pattern} or ${organization.slug} ilike ${pattern})` : undefined
  );
  const userFilter = and(
    search ? sql`(${user.name} ilike ${pattern} or ${user.email} ilike ${pattern})` : undefined,
    input.kind ? sql`exists (
      select 1 from ${member}
      inner join ${organization} on ${organization.id} = ${member.organizationId}
      where ${member.userId} = ${user.id} and ${organization.kind} = ${input.kind}
    )` : undefined
  );
  const [matchingOrganizations] = await db.select({ value: count() }).from(organization).where(organizationFilter);
  const [matchingUsers] = await db.select({ value: count() }).from(user).where(userFilter);

  const organizations = await db
    .select({
      id: organization.id,
      name: organization.name,
      slug: organization.slug,
      kind: organization.kind,
      createdAt: organization.createdAt
    })
    .from(organization)
    .where(organizationFilter)
    .orderBy(desc(organization.createdAt), organization.id)
    .limit(organizationLimit)
    .offset((page - 1) * organizationLimit);

  const users = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      emailVerified: user.emailVerified,
      createdAt: user.createdAt
    })
    .from(user)
    .where(userFilter)
    .orderBy(desc(user.createdAt), user.id)
    .limit(userLimit)
    .offset((page - 1) * userLimit);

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

  const awaitingReviewSample = await db
    .select({
      id: projects.id,
      name: projects.name,
      status: projects.status,
      budget: projects.budget,
      organizationName: organization.name,
      organizationSlug: organization.slug,
      updatedAt: projects.updatedAt
    })
    .from(projects)
    .innerJoin(organization, eq(organization.id, projects.organizationId))
    .where(eq(projects.status, 'awaiting_review'))
    .orderBy(desc(projects.updatedAt))
    .limit(40);

  return {
    status: 'ok' as const,
    honesty:
      'Live directory from the platform database. Only approved projects enter the Operations sourcing queue; projects awaiting review require buyer handoff first.',
    staffRole: staff.role,
    canManagePlatformRoles: isOrganizationOwnerRole(staff.role),
    totals: {
      customers: Math.max(0, Number(kindCounts?.customers ?? 0) - Number(kindCounts?.synthCustomers ?? 0)),
      providers: Math.max(0, Number(kindCounts?.providers ?? 0) - Number(kindCounts?.synthProviders ?? 0)),
      platform: Number(kindCounts?.platform ?? 0),
      users: Math.max(0, Number(userTotal?.value ?? 0) - Number(synthUsers?.value ?? 0)),
      syntheticUsers: Number(synthUsers?.value ?? 0),
      syntheticCustomers: Number(kindCounts?.synthCustomers ?? 0),
      syntheticProviders: Number(kindCounts?.synthProviders ?? 0),
      projects: Number(projectStatus?.total ?? 0),
      requirements: Number(requirementTotal?.value ?? 0),
      opportunities: Number(opportunityTotal?.value ?? 0),
      listedProviders: Number(listedProviders?.value ?? 0)
    },
    honestyNote:
      'Customer/provider/user totals exclude labeled synthetic/demo rows (demo-*, synth-*, ws-*, @demo.blinkera.local, @example.invalid). Project/opportunity counts still include all connected DB rows until those entities are tagged.',
    projectsByStatus: {
      awaitingReview: Number(projectStatus?.awaitingReview ?? 0),
      approved: Number(projectStatus?.approved ?? 0),
      draft: Number(projectStatus?.draft ?? 0),
      submitted: Number(projectStatus?.submitted ?? 0),
      underAnalysis: Number(projectStatus?.underAnalysis ?? 0),
      needsClarification: Number(projectStatus?.needsClarification ?? 0),
      active: Number(projectStatus?.active ?? 0),
      completed: Number(projectStatus?.completed ?? 0),
      cancelled: Number(projectStatus?.cancelled ?? 0)
    },
    awaitingReviewSample,
    organizations,
    users,
    platformMembers,
    simulatedAccountCount: Number(importedSimulation?.value ?? 0),
    directoryPagination: {
      page,
      organizations: Number(matchingOrganizations?.value ?? 0),
      users: Number(matchingUsers?.value ?? 0),
      pages: Math.max(1, Math.ceil(Number(matchingOrganizations?.value ?? 0) / organizationLimit),
        Math.ceil(Number(matchingUsers?.value ?? 0) / userLimit))
    }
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
