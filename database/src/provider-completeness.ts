import { count, eq } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { computeProviderProfileCompleteness } from '@blinkera/domain/provider-types';
import {
  providerPortfolioItems,
  providerProfileCapabilities,
  providerProfileCategories,
  providerProfiles,
  providerVerificationDocuments
} from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

export async function recomputeProviderCompleteness<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  organizationId: string,
  actorUserId: string
) {
  const [profile] = await db
    .select()
    .from(providerProfiles)
    .where(eq(providerProfiles.organizationId, organizationId))
    .limit(1);
  if (!profile) {
    return null;
  }

  const categoryRows = await db
    .select({ categorySlug: providerProfileCategories.categorySlug })
    .from(providerProfileCategories)
    .where(eq(providerProfileCategories.organizationId, organizationId));
  const capabilityRows = await db
    .select({ capability: providerProfileCapabilities.capability })
    .from(providerProfileCapabilities)
    .where(eq(providerProfileCapabilities.organizationId, organizationId));

  const [portfolioRow] = await db
    .select({ value: count() })
    .from(providerPortfolioItems)
    .where(eq(providerPortfolioItems.organizationId, organizationId));
  const [documentRow] = await db
    .select({ value: count() })
    .from(providerVerificationDocuments)
    .where(eq(providerVerificationDocuments.organizationId, organizationId));

  const completeness = computeProviderProfileCompleteness({
    summary: profile.summary,
    serviceArea: profile.serviceArea,
    providerTypeSlug: profile.providerTypeSlug,
    categoryCount: categoryRows.length,
    capabilityCount: capabilityRows.length,
    websiteUrl: profile.websiteUrl,
    hqCity: profile.hqCity,
    yearEstablished: profile.yearEstablished,
    portfolioCount: Number(portfolioRow?.value ?? 0),
    documentCount: Number(documentRow?.value ?? 0)
  });

  await db
    .update(providerProfiles)
    .set({
      profileCompleteness: completeness,
      updatedByUserId: actorUserId,
      updatedAt: new Date()
    })
    .where(eq(providerProfiles.organizationId, organizationId));

  return completeness;
}
