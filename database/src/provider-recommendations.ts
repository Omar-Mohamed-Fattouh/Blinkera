import { and, count, desc, eq, ne } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { scoreProviderMatch } from '@blinkera/domain/provider-matching';
import { authorizeOrganizationAction } from './access';
import { getEmbeddingSimilarity, upsertAiEmbedding } from './ai-platform';
import { syncPublishedMatchesForProvider } from './opportunities';
import {
  opportunities,
  opportunityMatches,
  projects,
  providerPortfolioItems,
  providerProfileCapabilities,
  providerProfileCategories,
  providerProfiles,
  providerTypes
} from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

/**
 * Explainable opportunity recommendations for a provider.
 * Hard eligibility remains category listing; soft score + labeled embeddings rank among matches.
 */
export async function listAiOpportunityRecommendationsForProvider<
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
    permission: 'opportunity:respond',
    expectedKind: 'provider'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  await syncPublishedMatchesForProvider(db, {
    providerOrganizationId: input.organizationId,
    actorUserId: input.userId
  });

  const [profile] = await db
    .select({
      providerTypeSlug: providerProfiles.providerTypeSlug,
      serviceArea: providerProfiles.serviceArea,
      profileCompleteness: providerProfiles.profileCompleteness,
      verificationStatus: providerProfiles.verificationStatus,
      status: providerProfiles.status,
      typeLabel: providerTypes.label,
      summary: providerProfiles.summary,
      legalName: providerProfiles.legalName
    })
    .from(providerProfiles)
    .leftJoin(providerTypes, eq(providerTypes.slug, providerProfiles.providerTypeSlug))
    .where(eq(providerProfiles.organizationId, input.organizationId))
    .limit(1);

  const providerCategories = await db
    .select({ categorySlug: providerProfileCategories.categorySlug })
    .from(providerProfileCategories)
    .where(eq(providerProfileCategories.organizationId, input.organizationId));
  const categorySlugs = providerCategories.map((row) => row.categorySlug);

  const capabilities = await db
    .select({ capability: providerProfileCapabilities.capability })
    .from(providerProfileCapabilities)
    .where(eq(providerProfileCapabilities.organizationId, input.organizationId));

  const [portfolioCountRow] = await db
    .select({ value: count() })
    .from(providerPortfolioItems)
    .where(eq(providerPortfolioItems.organizationId, input.organizationId));
  const [capabilityCountRow] = await db
    .select({ value: count() })
    .from(providerProfileCapabilities)
    .where(eq(providerProfileCapabilities.organizationId, input.organizationId));

  const providerEmbedText = [
    profile?.legalName ?? '',
    profile?.typeLabel ?? '',
    profile?.serviceArea ?? '',
    profile?.summary ?? '',
    categorySlugs.join(' '),
    capabilities.map((row) => row.capability).join(' ')
  ].join('\n').trim();

  if (providerEmbedText.length >= 8) {
    await upsertAiEmbedding(db, {
      ownerKind: 'provider_profile',
      ownerId: input.organizationId,
      text: providerEmbedText,
      organizationId: input.organizationId
    });
  }

  const rows = await db
    .select({
      id: opportunities.id,
      title: opportunities.title,
      publicBrief: opportunities.publicBrief,
      categorySlug: opportunities.categorySlug,
      publishedAt: opportunities.publishedAt,
      matchStatus: opportunityMatches.status,
      eligibilityReason: opportunityMatches.eligibilityReason,
      customerOrganizationId: projects.organizationId,
      projectBudget: projects.budget,
      projectDeadline: projects.deadline
    })
    .from(opportunityMatches)
    .innerJoin(opportunities, eq(opportunities.id, opportunityMatches.opportunityId))
    .innerJoin(projects, eq(projects.id, opportunities.projectId))
    .where(and(
      eq(opportunityMatches.providerOrganizationId, input.organizationId),
      eq(opportunities.status, 'published'),
      ne(opportunityMatches.status, 'withdrawn')
    ))
    .orderBy(desc(opportunities.publishedAt))
    .limit(input.limit);

  const recommendations = [];
  for (const row of rows) {
    const opportunityText = `${row.title}\n${row.publicBrief}\n${row.categorySlug ?? ''}`.trim();
    if (opportunityText.length >= 8) {
      await upsertAiEmbedding(db, {
        ownerKind: 'opportunity',
        ownerId: row.id,
        text: opportunityText,
        organizationId: input.organizationId
      });
    }
    const embeddingSimilarity = await getEmbeddingSimilarity(
      db,
      { ownerKind: 'provider_profile', ownerId: input.organizationId },
      { ownerKind: 'opportunity', ownerId: row.id }
    );

    const scored = scoreProviderMatch({
      providerOrganizationId: input.organizationId,
      customerOrganizationId: row.customerOrganizationId,
      profileStatus: profile?.status ?? 'draft',
      categorySlugs,
      opportunityCategorySlug: row.categorySlug,
      providerTypeSlug: profile?.providerTypeSlug,
      serviceArea: profile?.serviceArea,
      opportunityServiceAreaHint: row.publicBrief.slice(0, 120),
      profileCompleteness: profile?.profileCompleteness ?? 0,
      verificationStatus: profile?.verificationStatus,
      portfolioCount: Number(portfolioCountRow?.value ?? 0),
      capabilityOverlapCount: Number(capabilityCountRow?.value ?? 0),
      embeddingSimilarity
    });

    recommendations.push({
      ...row,
      adapter: embeddingSimilarity == null ? 'deterministic_dev' as const : 'hybrid_embedding' as const,
      matchScore: scored.totalScore,
      embeddingSimilarity,
      reasons: [
        scored.hardReason,
        ...scored.breakdown
          .filter((part) => part.key !== 'categoryFit')
          .slice(0, 4)
          .map((part) => `${part.key}: ${part.evidence} (score ${part.score})`),
        profile?.typeLabel ? `Provider type on file: ${profile.typeLabel}.` : 'Add a business type to improve explanations.'
      ],
      missingQualifications: scored.missingMandatory.length > 0
        ? scored.missingMandatory
        : [
            ...(!profile?.providerTypeSlug ? ['Set business type'] : []),
            ...((profile?.profileCompleteness ?? 0) < 50 ? ['Improve profile completeness'] : [])
          ],
      scoreBreakdown: scored.breakdown,
      nextAction: scored.eligible
        ? 'Open the opportunity and draft a structured proposal.'
        : 'Fix mandatory match gaps before proposing.',
      honesty: scored.honesty
    });
  }

  recommendations.sort((a, b) => b.matchScore - a.matchScore);

  return {
    status: 'ok' as const,
    adapter: 'hybrid_embedding' as const,
    honesty:
      'Rankings combine hard category eligibility, explainable soft signals, and labeled embedding similarity — not predicted win rate or earnings.',
    recommendations
  };
}
