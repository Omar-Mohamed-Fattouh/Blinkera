import { and, asc, eq, inArray } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { canTransitionProviderProfile, isProviderProfileStatus } from '@blinkera/domain/providers';
import { authorizeOrganizationAction } from './access';
import {
  categories,
  organization,
  providerProfileCapabilities,
  providerProfileCategories,
  providerProfiles
} from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

async function profileDetails<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  organizationIds: string[]
) {
  if (organizationIds.length === 0) {
    return { categoriesByOrganization: new Map<string, string[]>(), capabilitiesByOrganization: new Map<string, string[]>() };
  }

  const categoryRows = await db
    .select({
      organizationId: providerProfileCategories.organizationId,
      label: categories.label
    })
    .from(providerProfileCategories)
    .innerJoin(categories, eq(categories.slug, providerProfileCategories.categorySlug))
    .where(inArray(providerProfileCategories.organizationId, organizationIds));
  const capabilityRows = await db
    .select({
      organizationId: providerProfileCapabilities.organizationId,
      capability: providerProfileCapabilities.capability
    })
    .from(providerProfileCapabilities)
    .where(inArray(providerProfileCapabilities.organizationId, organizationIds));
  const categoriesByOrganization = new Map<string, string[]>();
  const capabilitiesByOrganization = new Map<string, string[]>();

  for (const row of categoryRows) {
    const current = categoriesByOrganization.get(row.organizationId) ?? [];
    current.push(row.label);
    categoriesByOrganization.set(row.organizationId, current);
  }
  for (const row of capabilityRows) {
    const current = capabilitiesByOrganization.get(row.organizationId) ?? [];
    current.push(row.capability);
    capabilitiesByOrganization.set(row.organizationId, current);
  }

  return { categoriesByOrganization, capabilitiesByOrganization };
}

export async function getProviderProfile<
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
    permission: 'provider:read'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const [profile] = await db
    .select()
    .from(providerProfiles)
    .where(eq(providerProfiles.organizationId, input.organizationId))
    .limit(1);
  if (!profile) {
    return { status: 'missing' as const, role: membership.role };
  }

  const details = await profileDetails(db, [input.organizationId]);
  const categoryRows = await db
    .select({ categorySlug: providerProfileCategories.categorySlug })
    .from(providerProfileCategories)
    .where(eq(providerProfileCategories.organizationId, input.organizationId));

  return {
    status: 'ok' as const,
    role: membership.role,
    profile,
    categorySlugs: categoryRows.map((row) => row.categorySlug),
    categories: details.categoriesByOrganization.get(input.organizationId) ?? [],
    capabilities: details.capabilitiesByOrganization.get(input.organizationId) ?? []
  };
}

export async function saveProviderProfile<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    organizationId: string;
    summary: string;
    serviceArea: string;
    categorySlugs: string[];
    capabilities: string[];
  }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'provider:manage'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const knownCategories = await db
    .select({ slug: categories.slug })
    .from(categories)
    .where(and(
      eq(categories.active, true),
      inArray(categories.slug, input.categorySlugs)
    ));
  if (knownCategories.length !== new Set(input.categorySlugs).size) {
    return { status: 'invalid' as const };
  }

  await db.transaction(async (transaction) => {
    await transaction.insert(providerProfiles).values({
      organizationId: input.organizationId,
      summary: input.summary,
      serviceArea: input.serviceArea,
      updatedByUserId: input.userId
    }).onConflictDoUpdate({
      target: providerProfiles.organizationId,
      set: {
        summary: input.summary,
        serviceArea: input.serviceArea,
        updatedByUserId: input.userId,
        updatedAt: new Date()
      }
    });
    await transaction
      .delete(providerProfileCategories)
      .where(eq(providerProfileCategories.organizationId, input.organizationId));
    await transaction
      .delete(providerProfileCapabilities)
      .where(eq(providerProfileCapabilities.organizationId, input.organizationId));
    await transaction.insert(providerProfileCategories).values(input.categorySlugs.map((categorySlug) => ({
      organizationId: input.organizationId,
      categorySlug
    })));
    if (input.capabilities.length > 0) {
      await transaction.insert(providerProfileCapabilities).values(input.capabilities.map((capability) => ({
        organizationId: input.organizationId,
        capability
      })));
    }
  });

  return { status: 'saved' as const };
}

export async function transitionProviderProfile<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; organizationId: string; nextStatus: string }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'provider:manage'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }
  const nextStatus = input.nextStatus;
  if (!isProviderProfileStatus(nextStatus)) {
    return { status: 'invalid_transition' as const };
  }

  return db.transaction(async (transaction) => {
    const [profile] = await transaction
      .select()
      .from(providerProfiles)
      .where(eq(providerProfiles.organizationId, input.organizationId))
      .limit(1);
    const currentStatus = profile?.status;
    if (!profile || !currentStatus || !isProviderProfileStatus(currentStatus)) {
      return { status: 'missing' as const };
    }
    if (!canTransitionProviderProfile(currentStatus, nextStatus)) {
      return { status: 'invalid_transition' as const };
    }
    if (nextStatus === 'listed' && (!profile.summary || !profile.serviceArea)) {
      return { status: 'incomplete' as const };
    }

    await transaction
      .update(providerProfiles)
      .set({
        status: nextStatus,
        updatedByUserId: input.userId,
        updatedAt: new Date()
      })
      .where(and(
        eq(providerProfiles.organizationId, input.organizationId),
        eq(providerProfiles.status, currentStatus)
      ));
    return { status: 'updated' as const };
  });
}

export async function listListedProviderProfiles<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { limit: number }
) {
  const rows = await db
    .select({
      organizationId: providerProfiles.organizationId,
      name: organization.name,
      slug: organization.slug,
      summary: providerProfiles.summary,
      serviceArea: providerProfiles.serviceArea
    })
    .from(providerProfiles)
    .innerJoin(organization, eq(organization.id, providerProfiles.organizationId))
    .where(eq(providerProfiles.status, 'listed'))
    .orderBy(asc(organization.name))
    .limit(input.limit);
  const details = await profileDetails(db, rows.map((row) => row.organizationId));

  return rows.map((row) => ({
    ...row,
    categories: details.categoriesByOrganization.get(row.organizationId) ?? [],
    capabilities: details.capabilitiesByOrganization.get(row.organizationId) ?? []
  }));
}
