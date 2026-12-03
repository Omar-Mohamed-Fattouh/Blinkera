import { and, asc, eq } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import {
  getPublishedProviderReputation,
  listPublishedProviderReviews
} from './provider-reviews';
import {
  categories,
  organization,
  providerPortfolioItems,
  providerProfileCapabilities,
  providerProfileCategories,
  providerProfiles,
  providerTypes,
  providerWorkHistory
} from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

/**
 * Public/signed-in directory detail for a listed provider.
 * Never claims verified ratings; work history only when verified_completion is true.
 */
export async function getListedProviderBySlug<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { slug: string }
) {
  const [row] = await db
    .select({
      organizationId: organization.id,
      name: organization.name,
      slug: organization.slug,
      profile: providerProfiles,
      typeLabel: providerTypes.label
    })
    .from(organization)
    .innerJoin(providerProfiles, eq(providerProfiles.organizationId, organization.id))
    .leftJoin(providerTypes, eq(providerTypes.slug, providerProfiles.providerTypeSlug))
    .where(and(
      eq(organization.slug, input.slug),
      eq(organization.kind, 'provider'),
      eq(providerProfiles.status, 'listed')
    ))
    .limit(1);

  if (!row) {
    return { status: 'not_found' as const };
  }

  const categoryRows = await db
    .select({ label: categories.label, slug: categories.slug })
    .from(providerProfileCategories)
    .innerJoin(categories, eq(categories.slug, providerProfileCategories.categorySlug))
    .where(eq(providerProfileCategories.organizationId, row.organizationId));

  const capabilityRows = await db
    .select({ capability: providerProfileCapabilities.capability })
    .from(providerProfileCapabilities)
    .where(eq(providerProfileCapabilities.organizationId, row.organizationId));

  const portfolio = await db
    .select()
    .from(providerPortfolioItems)
    .where(and(
      eq(providerPortfolioItems.organizationId, row.organizationId),
      eq(providerPortfolioItems.published, true)
    ))
    .orderBy(asc(providerPortfolioItems.sortOrder));

  const workHistory = await db
    .select()
    .from(providerWorkHistory)
    .where(and(
      eq(providerWorkHistory.organizationId, row.organizationId),
      eq(providerWorkHistory.verifiedCompletion, true)
    ))
    .orderBy(asc(providerWorkHistory.completedAt));

  const [reputation, reviews] = await Promise.all([
    getPublishedProviderReputation(db, row.organizationId),
    listPublishedProviderReviews(db, {
      providerOrganizationId: row.organizationId,
      limit: 8
    })
  ]);

  return {
    status: 'ok' as const,
    organizationId: row.organizationId,
    name: row.name,
    slug: row.slug,
    typeLabel: row.typeLabel,
    profile: row.profile,
    categories: categoryRows,
    capabilities: capabilityRows.map((entry) => entry.capability),
    portfolio,
    workHistory,
    reputation,
    reviews
  };
}
