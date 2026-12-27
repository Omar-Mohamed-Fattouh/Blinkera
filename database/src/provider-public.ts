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
  const { loadProviderBundle, projectPublicProvider, isFieldPublic } = await import('./provider-eco-core');
  const bundle = await loadProviderBundle(db as unknown as import('./provider-eco-core').EcoDb, row.organizationId);
  if (bundle.state.accountStatus !== 'active') {
    return { status: 'not_found' as const };
  }
  const projected = projectPublicProvider(bundle);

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

  const identity = bundle.records.identity[0]!;
  const visible = (field: string) => isFieldPublic('identity', identity, field);
  const publicPortfolio = new Set(projected.records.portfolio.map((p) => p.id));
  const publicCapabilities = new Set(projected.records.capabilities.map((c) => String(c.data.title ?? '')));
  const publicExperience = new Map(projected.records.experience.map((e) => [e.id, e]));

  return {
    status: 'ok' as const,
    organizationId: row.organizationId,
    name: projected.name,
    slug: row.slug,
    typeLabel: visible('providerTypeSlug') ? row.typeLabel : null,
    profile: {
      ...row.profile,
      legalName: visible('legalName') ? row.profile.legalName : '',
      websiteUrl: visible('websiteUrl') ? row.profile.websiteUrl : '',
      hqCountry: visible('hqCountry') ? row.profile.hqCountry : '',
      hqCity: visible('hqCity') ? row.profile.hqCity : '',
      yearEstablished: visible('yearEstablished') ? row.profile.yearEstablished : null,
      employeeBand: visible('employeeBand') ? row.profile.employeeBand : '',
      serviceArea: visible('serviceArea') ? row.profile.serviceArea : '',
      summary: projected.records.overview[0]?.data.summary
        ? String(projected.records.overview[0].data.summary) : '',
      attributesJson: '{}',
      updatedByUserId: '',
      verificationStatus: projected.verified ? 'verified' : 'unverified'
    },
    categories: categoryRows,
    capabilities: capabilityRows.map((entry) => entry.capability).filter((c) => publicCapabilities.has(c)),
    portfolio: portfolio.filter((p) => publicPortfolio.has(p.id)),
    workHistory: workHistory.filter((w) => publicExperience.has(w.id)).map((w) => {
      const experience = publicExperience.get(w.id)!;
      return {
        ...w,
        title: String(experience.data.title ?? ''),
        customerVisibleSummary: String(experience.data.description ?? '')
      };
    }),
    reputation,
    reviews
  };
}
