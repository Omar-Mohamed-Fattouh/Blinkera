import { and, desc, eq } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import {
  platformRoleAllows,
  roleAllows,
  type OrganizationPermission,
  type PlatformPermission
} from '@blinkera/domain/authorization';
import { isOrganizationKind, type OrganizationKind } from '@blinkera/domain/organizations';
import {
  categories,
  member,
  organization,
  requestDraftCapabilities,
  requestDraftEvents,
  requestDrafts,
  user
} from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

export async function listUserOrganizations<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string }
) {
  if (!input.userId) {
    return [];
  }

  return db
    .select({
      id: organization.id,
      name: organization.name,
      slug: organization.slug,
      kind: organization.kind,
      role: member.role
    })
    .from(member)
    .innerJoin(organization, eq(organization.id, member.organizationId))
    .where(eq(member.userId, input.userId))
    .orderBy(desc(organization.createdAt));
}

export async function authorizeOrganizationAction<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    organizationId: string;
    permission: OrganizationPermission;
    /** When set, membership must belong to this organization kind. */
    expectedKind?: OrganizationKind | OrganizationKind[];
  }
) {
  if (!input.userId || !input.organizationId) {
    return null;
  }

  const [membership] = await db
    .select({
      role: member.role,
      kind: organization.kind
    })
    .from(member)
    .innerJoin(organization, eq(organization.id, member.organizationId))
    .where(and(
      eq(member.userId, input.userId),
      eq(member.organizationId, input.organizationId)
    ))
    .limit(1);

  if (!membership || !roleAllows(membership.role, input.permission)) {
    return null;
  }

  if (input.expectedKind) {
    const allowed = Array.isArray(input.expectedKind) ? input.expectedKind : [input.expectedKind];
    if (!isOrganizationKind(membership.kind) || !allowed.includes(membership.kind)) {
      return null;
    }
  }

  return { role: membership.role, kind: membership.kind };
}

export async function authorizePlatformAction<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; permission: PlatformPermission }
) {
  if (!input.userId) {
    return null;
  }

  const memberships = await db
    .select({
      organizationId: member.organizationId,
      role: member.role,
      kind: organization.kind
    })
    .from(member)
    .innerJoin(organization, eq(organization.id, member.organizationId))
    .where(and(
      eq(member.userId, input.userId),
      eq(organization.kind, 'platform')
    ));

  for (const membership of memberships) {
    if (platformRoleAllows(membership.role, input.permission)) {
      return {
        organizationId: membership.organizationId,
        role: membership.role
      };
    }
  }

  return null;
}

export async function listOrganizationDrafts<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; organizationId: string; limit: number }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'request:read'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const rows = await db
    .select({
      id: requestDrafts.id,
      category: categories.label,
      customerObjective: requestDrafts.customerObjective,
      businessContext: requestDrafts.businessContext,
      budgetRange: requestDrafts.budgetRange,
      timeline: requestDrafts.timeline,
      status: requestDrafts.status,
      createdAt: requestDrafts.createdAt,
      updatedAt: requestDrafts.updatedAt
    })
    .from(requestDrafts)
    .innerJoin(categories, eq(categories.slug, requestDrafts.categorySlug))
    .where(eq(requestDrafts.organizationId, input.organizationId))
    .orderBy(desc(requestDrafts.createdAt))
    .limit(input.limit);

  return { status: 'ok' as const, rows };
}

export async function createOrganizationDraft<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    organizationId: string;
    categorySlug: string;
    customerObjective: string;
    businessContext: string;
    budgetRange: string;
    timeline: string;
    capabilities: string[];
  }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'request:create'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const saved = await db.transaction(async (transaction) => {
    const [created] = await transaction
      .insert(requestDrafts)
      .values({
        organizationId: input.organizationId,
        createdByUserId: input.userId,
        categorySlug: input.categorySlug,
        customerObjective: input.customerObjective,
        businessContext: input.businessContext,
        budgetRange: input.budgetRange,
        timeline: input.timeline
      })
      .returning();

    if (input.capabilities.length > 0) {
      await transaction.insert(requestDraftCapabilities).values(input.capabilities.map((capability) => ({
        requestDraftId: created.id,
        capability
      })));
    }

    await transaction.insert(requestDraftEvents).values({
      requestDraftId: created.id,
      actorUserId: input.userId,
      eventType: 'created'
    });

    return created;
  });

  return { status: 'created' as const, draft: saved };
}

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
    return { status: 'forbidden' as const };
  }

  const rows = await db
    .select({
      userId: user.id,
      name: user.name,
      email: user.email,
      role: member.role
    })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(eq(member.organizationId, input.organizationId))
    .orderBy(user.name);

  return { status: 'ok' as const, rows };
}
