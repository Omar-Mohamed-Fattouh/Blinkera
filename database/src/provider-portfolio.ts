import { and, asc, count, desc, eq } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { authorizeOrganizationAction } from './access';
import { providerPortfolioItems, providerProfiles } from './schema';
import { recomputeProviderCompleteness } from './provider-completeness';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

export async function listProviderPortfolio<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; organizationId: string; publishedOnly?: boolean }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'provider:read',
    expectedKind: 'provider'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const rows = await db
    .select()
    .from(providerPortfolioItems)
    .where(and(
      eq(providerPortfolioItems.organizationId, input.organizationId),
      input.publishedOnly ? eq(providerPortfolioItems.published, true) : undefined
    ))
    .orderBy(asc(providerPortfolioItems.sortOrder), desc(providerPortfolioItems.createdAt));

  return { status: 'ok' as const, rows, role: membership.role };
}

export async function createProviderPortfolioItem<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    organizationId: string;
    title: string;
    summary: string;
    industry: string;
    categorySlug: string | null;
    role: string;
    externalUrl: string;
    published: boolean;
  }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'provider:manage',
    expectedKind: 'provider'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const title = input.title.trim();
  if (title.length < 3 || title.length > 160) {
    return { status: 'invalid' as const };
  }

  const [profile] = await db
    .select({ organizationId: providerProfiles.organizationId })
    .from(providerProfiles)
    .where(eq(providerProfiles.organizationId, input.organizationId))
    .limit(1);
  if (!profile) {
    return { status: 'missing_profile' as const };
  }

  const [created] = await db.insert(providerPortfolioItems).values({
    organizationId: input.organizationId,
    title,
    summary: input.summary.trim().slice(0, 1000),
    industry: input.industry.trim().slice(0, 120),
    categorySlug: input.categorySlug,
    role: input.role.trim().slice(0, 160),
    externalUrl: input.externalUrl.trim().slice(0, 500),
    published: input.published,
    createdByUserId: input.userId
  }).returning();

  await recomputeProviderCompleteness(db, input.organizationId, input.userId);
  return { status: 'created' as const, item: created };
}

export async function deleteProviderPortfolioItem<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; organizationId: string; itemId: string }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'provider:manage',
    expectedKind: 'provider'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const deleted = await db
    .delete(providerPortfolioItems)
    .where(and(
      eq(providerPortfolioItems.id, input.itemId),
      eq(providerPortfolioItems.organizationId, input.organizationId)
    ))
    .returning({ id: providerPortfolioItems.id });

  if (deleted.length === 0) {
    return { status: 'not_found' as const };
  }

  await recomputeProviderCompleteness(db, input.organizationId, input.userId);
  return { status: 'deleted' as const };
}

export async function countProviderPortfolioItems<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  organizationId: string
) {
  const [row] = await db
    .select({ value: count() })
    .from(providerPortfolioItems)
    .where(eq(providerPortfolioItems.organizationId, organizationId));
  return Number(row?.value ?? 0);
}
