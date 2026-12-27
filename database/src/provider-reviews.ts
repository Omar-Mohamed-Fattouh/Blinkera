import { and, avg, count, desc, eq } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { authorizeOrganizationAction } from './access';
import {
  agreements,
  opportunities,
  projects,
  proposals,
  providerReviews,
  providerAgreementLifecycle,
  member
} from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

/**
 * Customer review for a provider after a recorded agreement.
 * One review per agreement. Never invents ratings when none exist.
 */
export async function submitProviderReviewForAgreement<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    organizationId: string;
    agreementId: string;
    rating: number;
    body: string;
    qualityRating?: number;
    communicationRating?: number;
    professionalismRating?: number;
    timelinessRating?: number;
    valueRating?: number;
  }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'agreement:read',
    expectedKind: 'customer'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const dims = [
    input.rating,
    input.qualityRating,
    input.communicationRating,
    input.professionalismRating,
    input.timelinessRating,
    input.valueRating
  ].filter((value): value is number => value !== undefined);
  if (dims.some((value) => !Number.isInteger(value) || value < 1 || value > 5)) {
    return { status: 'invalid' as const };
  }

  const [row] = await db
    .select({
      agreementId: agreements.id,
      agreementStatus: agreements.status,
      providerOrganizationId: proposals.providerOrganizationId,
      customerOrganizationId: projects.organizationId,
      title: agreements.title
    })
    .from(agreements)
    .innerJoin(proposals, eq(proposals.id, agreements.proposalId))
    .innerJoin(opportunities, eq(opportunities.id, proposals.opportunityId))
    .innerJoin(projects, eq(projects.id, opportunities.projectId))
    .where(and(
      eq(agreements.id, input.agreementId),
      eq(projects.organizationId, input.organizationId)
    ))
    .limit(1);

  if (!row) {
    return { status: 'not_found' as const };
  }
  if (row.agreementStatus !== 'recorded') {
    return { status: 'not_eligible' as const };
  }
  const [lifecycle] = await db.select().from(providerAgreementLifecycle)
    .where(eq(providerAgreementLifecycle.agreementId, input.agreementId)).limit(1);
  if (!lifecycle?.completedAt) {
    return { status: 'not_eligible' as const };
  }
  const [self] = await db.select({ id: member.id }).from(member)
    .where(and(eq(member.userId, input.userId), eq(member.organizationId, row.providerOrganizationId)))
    .limit(1);
  if (self) {
    return { status: 'forbidden' as const };
  }

  const [existing] = await db
    .select({ id: providerReviews.id })
    .from(providerReviews)
    .where(eq(providerReviews.agreementId, input.agreementId))
    .limit(1);
  if (existing) {
    return { status: 'conflict' as const };
  }

  const [created] = await db.insert(providerReviews).values({
    providerOrganizationId: row.providerOrganizationId,
    customerOrganizationId: input.organizationId,
    agreementId: input.agreementId,
    rating: input.rating,
    qualityRating: input.qualityRating ?? null,
    communicationRating: input.communicationRating ?? null,
    professionalismRating: input.professionalismRating ?? null,
    timelinessRating: input.timelinessRating ?? null,
    valueRating: input.valueRating ?? null,
    body: input.body.trim().slice(0, 1000),
    published: true,
    createdByUserId: input.userId
  }).returning();

  return { status: 'created' as const, review: created };
}

export async function getPublishedProviderReputation<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  providerOrganizationId: string
) {
  const [aggregate] = await db
    .select({
      reviewCount: count(),
      averageRating: avg(providerReviews.rating),
      averageQuality: avg(providerReviews.qualityRating),
      averageCommunication: avg(providerReviews.communicationRating),
      averageProfessionalism: avg(providerReviews.professionalismRating),
      averageTimeliness: avg(providerReviews.timelinessRating),
      averageValue: avg(providerReviews.valueRating)
    })
    .from(providerReviews)
    .where(and(
      eq(providerReviews.providerOrganizationId, providerOrganizationId),
      eq(providerReviews.published, true)
    ));

  const reviewCount = Number(aggregate?.reviewCount ?? 0);
  const roundOrNull = (value: string | null | undefined) => (
    reviewCount > 0 && value != null ? Number(Number(value).toFixed(2)) : null
  );

  const averageRating = roundOrNull(aggregate?.averageRating);
  const dimensions = {
    quality: roundOrNull(aggregate?.averageQuality),
    communication: roundOrNull(aggregate?.averageCommunication),
    professionalism: roundOrNull(aggregate?.averageProfessionalism),
    timeliness: roundOrNull(aggregate?.averageTimeliness),
    value: roundOrNull(aggregate?.averageValue)
  };

  return {
    averageRating,
    reviewCount,
    dimensions,
    note: reviewCount > 0
      ? 'Averages from published buyer reviews on recorded agreements only — not platform endorsement.'
      : 'Verified reviews appear only after eligible completed transactions.'
  };
}

export async function listPublishedProviderReviews<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { providerOrganizationId: string; limit: number }
) {
  return db
    .select({
      id: providerReviews.id,
      rating: providerReviews.rating,
      qualityRating: providerReviews.qualityRating,
      communicationRating: providerReviews.communicationRating,
      professionalismRating: providerReviews.professionalismRating,
      timelinessRating: providerReviews.timelinessRating,
      valueRating: providerReviews.valueRating,
      body: providerReviews.body,
      createdAt: providerReviews.createdAt
    })
    .from(providerReviews)
    .where(and(
      eq(providerReviews.providerOrganizationId, input.providerOrganizationId),
      eq(providerReviews.published, true)
    ))
    .orderBy(desc(providerReviews.createdAt))
    .limit(input.limit);
}
