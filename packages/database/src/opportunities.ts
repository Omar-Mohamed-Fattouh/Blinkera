import { and, asc, desc, eq, ne } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import {
  buildOpportunityPublicBrief,
  canPublishOpportunity,
  evaluateProviderEligibility,
  isOpportunityStatus
} from '@blinkera/domain/opportunities';
import { authorizeOrganizationAction, authorizePlatformAction } from './access';
import { readLatestProjectAnalysis } from './analysis';
import {
  opportunities,
  opportunityEvents,
  opportunityMatches,
  organization,
  projects,
  providerProfileCategories,
  providerProfiles
} from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

export async function listApprovedProjectsForOps<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; limit: number }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'project:review'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const rows = await db
    .select({
      id: projects.id,
      name: projects.name,
      objective: projects.objective,
      budget: projects.budget,
      deadline: projects.deadline,
      status: projects.status,
      organizationId: projects.organizationId,
      organizationName: organization.name,
      updatedAt: projects.updatedAt,
      opportunityId: opportunities.id
    })
    .from(projects)
    .innerJoin(organization, eq(organization.id, projects.organizationId))
    .leftJoin(opportunities, eq(opportunities.projectId, projects.id))
    .where(eq(projects.status, 'approved'))
    .orderBy(desc(projects.updatedAt))
    .limit(input.limit);

  return { status: 'ok' as const, rows };
}

export async function prepareOpportunityFromProject<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    projectId: string;
    title?: string;
    publicBrief?: string;
    categorySlug?: string | null;
  }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'opportunity:prepare'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  return db.transaction(async (transaction) => {
    const [project] = await transaction
      .select()
      .from(projects)
      .where(eq(projects.id, input.projectId))
      .limit(1);
    if (!project || project.status !== 'approved') {
      return { status: 'invalid_project' as const };
    }

    const [existing] = await transaction
      .select({ id: opportunities.id })
      .from(opportunities)
      .where(eq(opportunities.projectId, project.id))
      .limit(1);
    if (existing) {
      return { status: 'conflict' as const };
    }

    const analysis = await readLatestProjectAnalysis(transaction, project.id);
    const categorySlug = input.categorySlug === undefined
      ? analysis?.analysis.suggestedCategorySlug ?? null
      : input.categorySlug;
    const title = (input.title?.trim() || project.name).slice(0, 160);
    const publicBrief = (input.publicBrief?.trim() || buildOpportunityPublicBrief({
      projectName: project.name,
      objective: project.objective,
      budget: project.budget,
      deadline: project.deadline,
      analysisSummary: analysis?.analysis.summary ?? null
    })).slice(0, 2000);

    const [created] = await transaction.insert(opportunities).values({
      projectId: project.id,
      title,
      publicBrief,
      categorySlug,
      status: 'draft',
      createdByUserId: input.userId
    }).returning();

    await transaction.insert(opportunityEvents).values({
      opportunityId: created.id,
      actorUserId: input.userId,
      eventType: 'created'
    });

    return { status: 'created' as const, opportunity: created };
  });
}

export async function publishOpportunity<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; opportunityId: string }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'opportunity:publish'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  return db.transaction(async (transaction) => {
    const [opportunity] = await transaction
      .select()
      .from(opportunities)
      .where(eq(opportunities.id, input.opportunityId))
      .limit(1);
    if (!opportunity || !isOpportunityStatus(opportunity.status)) {
      return { status: 'not_found' as const };
    }
    if (!canPublishOpportunity(opportunity.status)) {
      return { status: 'invalid_transition' as const };
    }
    if (!opportunity.categorySlug) {
      return { status: 'missing_category' as const };
    }

    const [project] = await transaction
      .select({
        id: projects.id,
        organizationId: projects.organizationId,
        status: projects.status
      })
      .from(projects)
      .where(eq(projects.id, opportunity.projectId))
      .limit(1);
    if (!project || project.status !== 'approved') {
      return { status: 'invalid_project' as const };
    }

    const publishedAt = new Date();
    const [published] = await transaction
      .update(opportunities)
      .set({
        status: 'published',
        publishedByUserId: input.userId,
        publishedAt,
        updatedAt: publishedAt
      })
      .where(and(eq(opportunities.id, opportunity.id), eq(opportunities.status, 'draft')))
      .returning();
    if (!published) {
      return { status: 'invalid_transition' as const };
    }

    await transaction.insert(opportunityEvents).values({
      opportunityId: opportunity.id,
      actorUserId: input.userId,
      eventType: 'published'
    });

    const candidates = await transaction
      .select({
        organizationId: providerProfiles.organizationId,
        status: providerProfiles.status
      })
      .from(providerProfiles)
      .where(and(
        eq(providerProfiles.status, 'listed'),
        ne(providerProfiles.organizationId, project.organizationId)
      ));

    const matches: Array<{ providerOrganizationId: string; eligibilityReason: string }> = [];
    for (const candidate of candidates) {
      const categoryRows = await transaction
        .select({ categorySlug: providerProfileCategories.categorySlug })
        .from(providerProfileCategories)
        .where(eq(providerProfileCategories.organizationId, candidate.organizationId));
      const eligibility = evaluateProviderEligibility({
        providerOrganizationId: candidate.organizationId,
        customerOrganizationId: project.organizationId,
        profileStatus: candidate.status,
        categorySlugs: categoryRows.map((row) => row.categorySlug),
        opportunityCategorySlug: opportunity.categorySlug
      });
      if (eligibility.eligible) {
        matches.push({
          providerOrganizationId: candidate.organizationId,
          eligibilityReason: eligibility.reason
        });
      }
    }

    if (matches.length > 0) {
      await transaction.insert(opportunityMatches).values(matches.map((match) => ({
        opportunityId: opportunity.id,
        providerOrganizationId: match.providerOrganizationId,
        eligibilityReason: match.eligibilityReason,
        status: 'eligible' as const
      })));
      await transaction.insert(opportunityEvents).values({
        opportunityId: opportunity.id,
        actorUserId: input.userId,
        eventType: 'matched'
      });
    }

    await transaction
      .update(projects)
      .set({ status: 'active', updatedAt: publishedAt })
      .where(and(eq(projects.id, project.id), eq(projects.status, 'approved')));

    return {
      status: 'published' as const,
      opportunity: published,
      matchCount: matches.length
    };
  });
}

export async function listOpportunitiesForOps<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; limit: number }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'opportunity:read'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const rows = await db
    .select({
      id: opportunities.id,
      title: opportunities.title,
      status: opportunities.status,
      categorySlug: opportunities.categorySlug,
      projectId: opportunities.projectId,
      projectName: projects.name,
      customerOrganizationName: organization.name,
      publishedAt: opportunities.publishedAt,
      createdAt: opportunities.createdAt
    })
    .from(opportunities)
    .innerJoin(projects, eq(projects.id, opportunities.projectId))
    .innerJoin(organization, eq(organization.id, projects.organizationId))
    .orderBy(desc(opportunities.createdAt))
    .limit(input.limit);

  return { status: 'ok' as const, rows };
}

export async function getOpportunityForOps<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; opportunityId: string }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'opportunity:read'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const [row] = await db
    .select({
      opportunity: opportunities,
      projectName: projects.name,
      projectStatus: projects.status,
      customerOrganizationId: projects.organizationId,
      customerOrganizationName: organization.name
    })
    .from(opportunities)
    .innerJoin(projects, eq(projects.id, opportunities.projectId))
    .innerJoin(organization, eq(organization.id, projects.organizationId))
    .where(eq(opportunities.id, input.opportunityId))
    .limit(1);
  if (!row) {
    return { status: 'not_found' as const };
  }

  const matches = await db
    .select({
      id: opportunityMatches.id,
      providerOrganizationId: opportunityMatches.providerOrganizationId,
      providerName: organization.name,
      eligibilityReason: opportunityMatches.eligibilityReason,
      status: opportunityMatches.status,
      createdAt: opportunityMatches.createdAt
    })
    .from(opportunityMatches)
    .innerJoin(organization, eq(organization.id, opportunityMatches.providerOrganizationId))
    .where(eq(opportunityMatches.opportunityId, row.opportunity.id))
    .orderBy(asc(organization.name));

  return { status: 'ok' as const, ...row, matches };
}

export async function listMatchedOpportunitiesForProvider<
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
    permission: 'opportunity:respond'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const rows = await db
    .select({
      id: opportunities.id,
      title: opportunities.title,
      publicBrief: opportunities.publicBrief,
      categorySlug: opportunities.categorySlug,
      status: opportunities.status,
      publishedAt: opportunities.publishedAt,
      matchStatus: opportunityMatches.status,
      eligibilityReason: opportunityMatches.eligibilityReason
    })
    .from(opportunityMatches)
    .innerJoin(opportunities, eq(opportunities.id, opportunityMatches.opportunityId))
    .where(and(
      eq(opportunityMatches.providerOrganizationId, input.organizationId),
      eq(opportunities.status, 'published')
    ))
    .orderBy(desc(opportunities.publishedAt))
    .limit(input.limit);

  return { status: 'ok' as const, rows };
}

export async function getMatchedOpportunityForProvider<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; organizationId: string; opportunityId: string }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'opportunity:respond'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const [row] = await db
    .select({
      id: opportunities.id,
      title: opportunities.title,
      publicBrief: opportunities.publicBrief,
      categorySlug: opportunities.categorySlug,
      status: opportunities.status,
      publishedAt: opportunities.publishedAt,
      matchStatus: opportunityMatches.status,
      eligibilityReason: opportunityMatches.eligibilityReason
    })
    .from(opportunityMatches)
    .innerJoin(opportunities, eq(opportunities.id, opportunityMatches.opportunityId))
    .where(and(
      eq(opportunityMatches.providerOrganizationId, input.organizationId),
      eq(opportunityMatches.opportunityId, input.opportunityId),
      eq(opportunities.status, 'published')
    ))
    .limit(1);

  if (!row) {
    return { status: 'not_found' as const };
  }

  return { status: 'ok' as const, opportunity: row };
}

export async function listProjectsWithoutOpportunity<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; limit: number }
) {
  const result = await listApprovedProjectsForOps(db, input);
  if (result.status !== 'ok') {
    return result;
  }
  return {
    status: 'ok' as const,
    rows: result.rows.filter((row) => row.opportunityId === null)
  };
}
