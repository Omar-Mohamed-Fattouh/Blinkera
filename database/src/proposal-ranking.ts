import { and, avg, count, desc, eq, ne } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { rankProposalsForOpportunity } from '@blinkera/domain/proposal-ranking';
import { scoreProposalDeterministic } from '@blinkera/domain/proposal-scoring';
import { authorizePlatformAction } from './access';
import {
  agreements,
  opportunities,
  organization,
  proposalEvaluations,
  proposals,
  proposalVersions,
  providerProfileCategories,
  providerProfiles,
  providerReviews
} from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

export async function rankOpportunityProposalsForOps<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; opportunityId: string }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'proposal:evaluate'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const [opportunity] = await db
    .select({
      id: opportunities.id,
      title: opportunities.title,
      categorySlug: opportunities.categorySlug,
      status: opportunities.status
    })
    .from(opportunities)
    .where(eq(opportunities.id, input.opportunityId))
    .limit(1);
  if (!opportunity) {
    return { status: 'not_found' as const };
  }

  const rows = await db
    .select({
      proposalId: proposals.id,
      providerName: organization.name,
      providerOrganizationId: proposals.providerOrganizationId,
      status: proposals.status,
      currentVersion: proposals.currentVersion,
      title: proposalVersions.title,
      summary: proposalVersions.summary,
      priceAmount: proposalVersions.priceAmount,
      currency: proposalVersions.currency,
      deliveryTimeline: proposalVersions.deliveryTimeline,
      commercialTerms: proposalVersions.commercialTerms
    })
    .from(proposals)
    .innerJoin(organization, eq(organization.id, proposals.providerOrganizationId))
    .innerJoin(proposalVersions, and(
      eq(proposalVersions.proposalId, proposals.id),
      eq(proposalVersions.versionNumber, proposals.currentVersion)
    ))
    .where(and(
      eq(proposals.opportunityId, input.opportunityId),
      ne(proposals.status, 'draft'),
      ne(proposals.status, 'withdrawn')
    ))
    .orderBy(desc(proposals.updatedAt));

  const peerPriceAmounts = rows.map((row) => row.priceAmount);
  const rankable = [];

  for (const row of rows) {
    const [profile] = await db
      .select({
        status: providerProfiles.status,
        verificationStatus: providerProfiles.verificationStatus
      })
      .from(providerProfiles)
      .where(eq(providerProfiles.organizationId, row.providerOrganizationId))
      .limit(1);
    const categoryRows = await db
      .select({ categorySlug: providerProfileCategories.categorySlug })
      .from(providerProfileCategories)
      .where(eq(providerProfileCategories.organizationId, row.providerOrganizationId));
    const providerCategoryMatch = Boolean(
      opportunity.categorySlug
      && categoryRows.some((entry) => entry.categorySlug === opportunity.categorySlug)
    );

    const [reviewStats] = await db
      .select({
        reviewCount: count(providerReviews.id),
        reviewAverage: avg(providerReviews.rating)
      })
      .from(providerReviews)
      .where(eq(providerReviews.providerOrganizationId, row.providerOrganizationId));

    const [agreementStats] = await db
      .select({ agreementCount: count(agreements.id) })
      .from(agreements)
      .innerJoin(proposals, eq(proposals.id, agreements.proposalId))
      .where(and(
        eq(proposals.providerOrganizationId, row.providerOrganizationId),
        eq(agreements.status, 'recorded')
      ));

    const providerReviewCount = Number(reviewStats?.reviewCount ?? 0);
    const providerReviewAverage = reviewStats?.reviewAverage != null
      ? Number(reviewStats.reviewAverage)
      : null;
    const providerCompletedAgreementCount = Number(agreementStats?.agreementCount ?? 0);
    const providerVerificationStatus = profile?.verificationStatus ?? null;

    const [stored] = await db
      .select()
      .from(proposalEvaluations)
      .where(eq(proposalEvaluations.proposalId, row.proposalId))
      .orderBy(desc(proposalEvaluations.createdAt))
      .limit(1);

    const score = stored
      ? {
          totalScore: stored.totalScore,
          criteria: JSON.parse(stored.criteriaJson) as ReturnType<typeof scoreProposalDeterministic>['criteria'],
          risks: JSON.parse(stored.risksJson) as string[]
        }
      : (() => {
          const computed = scoreProposalDeterministic({
            summary: row.summary,
            priceAmount: row.priceAmount,
            currency: row.currency,
            deliveryTimeline: row.deliveryTimeline,
            commercialTerms: row.commercialTerms,
            peerPriceAmounts: peerPriceAmounts.filter((amount) => amount !== row.priceAmount),
            providerListed: profile?.status === 'listed',
            providerCategoryMatch,
            opportunityCategorySlug: opportunity.categorySlug,
            providerVerificationStatus,
            providerReviewAverage,
            providerReviewCount,
            providerCompletedAgreementCount
          });
          return {
            totalScore: computed.totalScore,
            criteria: computed.criteria,
            risks: computed.risks
          };
        })();

    rankable.push({
      proposalId: row.proposalId,
      providerName: row.providerName,
      priceAmount: row.priceAmount,
      currency: row.currency,
      deliveryTimeline: row.deliveryTimeline,
      summary: row.summary,
      status: row.status,
      providerVerificationStatus,
      providerReviewAverage,
      providerReviewCount,
      providerCompletedAgreementCount,
      score
    });
  }

  const ranking = rankProposalsForOpportunity(rankable.map((row) => ({
    proposalId: row.proposalId,
    providerName: row.providerName,
    priceAmount: row.priceAmount,
    currency: row.currency,
    deliveryTimeline: row.deliveryTimeline,
    summary: row.summary,
    score: row.score,
    categorySlug: opportunity.categorySlug,
    providerVerificationStatus: row.providerVerificationStatus,
    providerReviewAverage: row.providerReviewAverage,
    providerReviewCount: row.providerReviewCount,
    providerCompletedAgreementCount: row.providerCompletedAgreementCount
  })));

  return {
    status: 'ok' as const,
    opportunity,
    proposals: rankable,
    ranking
  };
}
