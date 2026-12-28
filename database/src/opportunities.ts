import { and, asc, count, desc, eq, ne } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import {
  buildOpportunityPublicBrief,
  canPublishOpportunity,
  evaluateProviderEligibility,
  isOpportunityStatus,
  mayHaveRelatedCategory,
  type OpportunityStatus
} from '@blinkera/domain/opportunities';
import {
  canPrepareFromRequirement,
  type ProjectRequirementStatus
} from '@blinkera/domain/requirements';
import { authorizeOrganizationAction, authorizePlatformAction } from './access';
import { readLatestProjectAnalysis } from './analysis';
import { projectHasVerifiedBuyerServiceFee } from './platform-billing';
import { listClarificationMessagesForRequirement } from './requirements';
import {
  aiBlueprintVersions,
  member,
  notifications,
  opportunities,
  opportunityEvents,
  opportunityMatches,
  organization,
  projectRequirementDependencies,
  projectRequirements,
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

  const enriched = [];
  for (const row of rows) {
    const analysis = await readLatestProjectAnalysis(db, row.id);
    const [blueprintLink] = await db
      .select({
        discoverySessionId: aiBlueprintVersions.discoverySessionId
      })
      .from(aiBlueprintVersions)
      .where(eq(aiBlueprintVersions.projectId, row.id))
      .orderBy(desc(aiBlueprintVersions.createdAt))
      .limit(1);

    const requirements = await db
      .select({
        id: projectRequirements.id,
        title: projectRequirements.title,
        description: projectRequirements.description,
        categorySlug: projectRequirements.categorySlug,
        priority: projectRequirements.priority,
        origin: projectRequirements.origin,
        confidence: projectRequirements.confidence,
        reason: projectRequirements.reason,
        status: projectRequirements.status,
        clarificationQuestion: projectRequirements.clarificationQuestion,
        clarificationAnswer: projectRequirements.clarificationAnswer,
        clarificationAskedAt: projectRequirements.clarificationAskedAt,
        clarificationAnsweredAt: projectRequirements.clarificationAnsweredAt,
        opportunityId: opportunities.id
      })
      .from(projectRequirements)
      .leftJoin(opportunities, eq(opportunities.requirementId, projectRequirements.id))
      .where(eq(projectRequirements.projectId, row.id))
      .orderBy(asc(projectRequirements.sortOrder));

    const requirementsWithMessages = [];
    for (const requirement of requirements) {
      const messages = await listClarificationMessagesForRequirement(db, {
        requirementId: requirement.id,
        limit: 100
      });
      const dependencyRows = await db
        .select({
          id: projectRequirements.id,
          title: projectRequirements.title,
          status: projectRequirements.status
        })
        .from(projectRequirementDependencies)
        .innerJoin(
          projectRequirements,
          eq(projectRequirements.id, projectRequirementDependencies.dependsOnRequirementId)
        )
        .where(eq(projectRequirementDependencies.requirementId, requirement.id));
      requirementsWithMessages.push({
        ...requirement,
        clarificationMessages: messages,
        dependsOn: dependencyRows
      });
    }

    enriched.push({
      ...row,
      discoverySessionId: blueprintLink?.discoverySessionId ?? null,
      analysisSummary: analysis?.analysis.summary ?? null,
      completenessScore: analysis?.analysis.completenessScore ?? null,
      suggestedCategorySlug: analysis?.analysis.suggestedCategorySlug ?? null,
      analysisAdapter: analysis?.analysis.adapter ?? null,
      requirements: requirementsWithMessages
    });
  }

  return { status: 'ok' as const, rows: enriched };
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
    requirementId?: string;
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

    let requirement: typeof projectRequirements.$inferSelect | null = null;
    if (input.requirementId) {
      const [matched] = await transaction
        .select()
        .from(projectRequirements)
        .where(and(
          eq(projectRequirements.id, input.requirementId),
          eq(projectRequirements.projectId, project.id)
        ))
        .limit(1);
      if (!matched) {
        return { status: 'invalid_project' as const };
      }
      if (!canPrepareFromRequirement(matched.status as ProjectRequirementStatus)) {
        return { status: 'invalid_project' as const };
      }
      requirement = matched;
      const [existingForRequirement] = await transaction
        .select({ id: opportunities.id })
        .from(opportunities)
        .where(eq(opportunities.requirementId, matched.id))
        .limit(1);
      if (existingForRequirement) {
        return { status: 'conflict' as const };
      }
    } else {
      const [existingLegacy] = await transaction
        .select({ id: opportunities.id })
        .from(opportunities)
        .where(and(
          eq(opportunities.projectId, project.id)
        ))
        .limit(1);
      // Legacy path: only block when the project has no requirements and already has an opportunity.
      const [anyRequirement] = await transaction
        .select({ id: projectRequirements.id })
        .from(projectRequirements)
        .where(eq(projectRequirements.projectId, project.id))
        .limit(1);
      if (existingLegacy && !anyRequirement) {
        return { status: 'conflict' as const };
      }
      if (anyRequirement) {
        return { status: 'invalid_project' as const };
      }
    }

    const analysis = await readLatestProjectAnalysis(transaction, project.id);
    const categorySlug = input.categorySlug === undefined
      ? requirement?.categorySlug ?? analysis?.analysis.suggestedCategorySlug ?? null
      : input.categorySlug;
    const requirementTitle = requirement?.title?.trim() || '';
    // Prefer short category-led titles; strip legacy "Label: English role" prose if still present.
    const cleanedRequirementTitle = requirementTitle.includes(': ')
      ? requirementTitle.slice(0, requirementTitle.indexOf(': ')).trim()
      : requirementTitle;
    const title = (
      input.title?.trim()
      || (cleanedRequirementTitle
        ? `${cleanedRequirementTitle} — ${project.name}`
        : project.name)
    ).slice(0, 160);
    const publicBrief = (input.publicBrief?.trim() || buildOpportunityPublicBrief({
      projectName: title,
      objective: requirement?.description || project.objective,
      deadline: project.deadline
    })).slice(0, 2000);

    const [created] = await transaction.insert(opportunities).values({
      projectId: project.id,
      requirementId: requirement?.id ?? null,
      title,
      publicBrief,
      categorySlug,
      status: 'draft',
      createdByUserId: input.userId
    }).returning();

    if (requirement) {
      await transaction
        .update(projectRequirements)
        .set({ status: 'approved', updatedAt: new Date() })
        .where(eq(projectRequirements.id, requirement.id));
    }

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
    const fee = await projectHasVerifiedBuyerServiceFee(transaction, project.id);
    if (!fee.paid) {
      return { status: 'invalid_project' as const, reason: 'payment_required' as const };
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

    if (opportunity.requirementId) {
      await transaction
        .update(projectRequirements)
        .set({ status: 'published', updatedAt: publishedAt })
        .where(eq(projectRequirements.id, opportunity.requirementId));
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
    const categoriesByProvider = new Map<string, string[]>();
    const allCategories = await transaction
      .select({
        organizationId: providerProfileCategories.organizationId,
        categorySlug: providerProfileCategories.categorySlug
      })
      .from(providerProfileCategories)
      .innerJoin(providerProfiles, eq(providerProfiles.organizationId, providerProfileCategories.organizationId))
      .where(eq(providerProfiles.status, 'listed'));
    for (const row of allCategories) {
      const list = categoriesByProvider.get(row.organizationId) ?? [];
      list.push(row.categorySlug);
      categoriesByProvider.set(row.organizationId, list);
    }
    const { createProviderBundleLoader } = await import('./provider-eco-core');
    const loadBundle = createProviderBundleLoader(
      transaction as unknown as import('./provider-eco-core').EcoDb,
      candidates.filter((candidate) => {
        const categories = categoriesByProvider.get(candidate.organizationId) ?? [];
        return evaluateProviderEligibility({
          providerOrganizationId: candidate.organizationId,
          customerOrganizationId: project.organizationId,
          profileStatus: candidate.status,
          categorySlugs: categories,
          opportunityCategorySlug: opportunity.categorySlug
        }).eligible || mayHaveRelatedCategory(categories, opportunity.categorySlug);
      }).map((candidate) => candidate.organizationId)
    );
    let matchingOpportunity: Awaited<ReturnType<typeof import('./provider-eco-commercial').loadOpportunity>> | undefined;
    let matchHistory: Awaited<ReturnType<typeof import('./provider-eco-commercial').createMatchHistoryWriter>> | undefined;
    for (const candidate of candidates) {
      const categoryRows = (categoriesByProvider.get(candidate.organizationId) ?? []).map((categorySlug) => ({ categorySlug }));
      const eligibility = evaluateProviderEligibility({
        providerOrganizationId: candidate.organizationId,
        customerOrganizationId: project.organizationId,
        profileStatus: candidate.status,
        categorySlugs: categoryRows.map((row) => row.categorySlug),
        opportunityCategorySlug: opportunity.categorySlug
      });
      const relatedCandidate = !eligibility.eligible && candidate.status === 'listed' &&
        candidate.organizationId !== project.organizationId &&
        mayHaveRelatedCategory(categoryRows.map((row) => row.categorySlug), opportunity.categorySlug);
      if (eligibility.eligible || relatedCandidate) {
        const commercial = await import('./provider-eco-commercial');
        const ecoTx = transaction as unknown as import('./provider-eco-core').EcoDb;
        const bundle = await loadBundle(candidate.organizationId);
        matchingOpportunity ??= await commercial.loadOpportunity(ecoTx, opportunity.id);
        const row = matchingOpportunity;
        const matchOpportunity = commercial.toMatchOpportunity(row);
        if (relatedCandidate) {
          const { relatedCategoryMatch } = await import('@blinkera/domain/provider-intelligence');
          const { toIntelligence } = await import('./provider-eco-profile');
          if (!relatedCategoryMatch(toIntelligence(bundle), matchOpportunity)) continue;
        }
        matchHistory ??= await commercial.createMatchHistoryWriter(ecoTx, matchOpportunity);
        const result = matchHistory.record(bundle);
        if (result.eligibility !== 'ineligible') {
          matches.push({
            providerOrganizationId: candidate.organizationId,
            eligibilityReason: relatedCandidate ? result.explanation.en.slice(0, 240) : eligibility.reason
          });
        }
      }
    }

    await matchHistory?.flush();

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

      const { notifyMatchedProviders } = await import('./provider-eco-core');
      await notifyMatchedProviders(
        transaction as unknown as import('./provider-eco-core').EcoDb,
        matches.map((match) => match.providerOrganizationId),
        {
          title: published.title,
          href: `/provider/workspace/opportunities?id=${published.id}`,
          actorUserId: input.userId
        }
      );
    }

    const buyerRecipients = await transaction
      .select({ userId: member.userId })
      .from(member)
      .where(eq(member.organizationId, project.organizationId));
    if (buyerRecipients.length > 0) {
      await transaction.insert(notifications).values(buyerRecipients.map((recipient) => ({
        recipientUserId: recipient.userId,
        organizationId: project.organizationId,
        kind: 'opportunity_published' as const,
        title: 'Opportunity published',
        // Body stores the subject only; UI localizes the sentence via notification kind.
        body: published.title,
        href: `/projects/${project.id}`
      })));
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
  input: {
    userId: string;
    limit: number;
    offset?: number;
    status?: OpportunityStatus;
  }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'opportunity:read'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const limit = Math.min(Math.max(input.limit, 1), 200);
  const offset = Math.max(input.offset ?? 0, 0);
  const statusFilter = input.status && isOpportunityStatus(input.status) ? input.status : null;
  const whereClause = statusFilter ? eq(opportunities.status, statusFilter) : undefined;

  const [totalRow] = await db
    .select({ total: count() })
    .from(opportunities)
    .where(whereClause);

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
    .where(whereClause)
    .orderBy(desc(opportunities.createdAt))
    .limit(limit)
    .offset(offset);

  return {
    status: 'ok' as const,
    rows,
    total: Number(totalRow?.total ?? 0),
    limit,
    offset
  };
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

  const analysis = await readLatestProjectAnalysis(db, row.opportunity.projectId);

  return {
    status: 'ok' as const,
    ...row,
    matches,
    analysis: analysis
      ? {
          summary: analysis.analysis.summary,
          adapter: analysis.analysis.adapter,
          completenessScore: analysis.analysis.completenessScore,
          suggestedCategorySlug: analysis.analysis.suggestedCategorySlug,
          items: analysis.items.map((item) => ({
            id: item.id,
            kind: item.kind,
            content: item.content,
            decision: item.decision
          }))
        }
      : null
  };
}

/**
 * When a provider lists (or re-lists), attach them to already-published opportunities
 * in their categories. Publish-time matching alone misses providers who list later.
 */
export async function syncPublishedMatchesForProvider<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { providerOrganizationId: string; actorUserId: string }
) {
  const [profile] = await db
    .select({
      status: providerProfiles.status
    })
    .from(providerProfiles)
    .where(eq(providerProfiles.organizationId, input.providerOrganizationId))
    .limit(1);
  if (!profile || profile.status !== 'listed') {
    return { status: 'skipped' as const, matchCount: 0 };
  }

  const categoryRows = await db
    .select({ categorySlug: providerProfileCategories.categorySlug })
    .from(providerProfileCategories)
    .where(eq(providerProfileCategories.organizationId, input.providerOrganizationId));
  const categorySlugs = categoryRows.map((row) => row.categorySlug);
  if (categorySlugs.length === 0) {
    return { status: 'skipped' as const, matchCount: 0 };
  }

  const published = await db
    .select({
      id: opportunities.id,
      title: opportunities.title,
      categorySlug: opportunities.categorySlug,
      publishedByUserId: opportunities.publishedByUserId,
      customerOrganizationId: projects.organizationId
    })
    .from(opportunities)
    .innerJoin(projects, eq(projects.id, opportunities.projectId))
    .where(and(
      eq(opportunities.status, 'published'),
      ne(projects.organizationId, input.providerOrganizationId)
    ));

  const created: Array<{ opportunityId: string; title: string; publishedByUserId: string | null }> = [];
  const core = await import('./provider-eco-core');
  const ecoDb = db as unknown as import('./provider-eco-core').EcoDb;
  let bundle: import('./provider-eco-core').ProviderBundle | null = null;
  const existingMatches = await db.select({ opportunityId: opportunityMatches.opportunityId })
    .from(opportunityMatches)
    .where(eq(opportunityMatches.providerOrganizationId, input.providerOrganizationId));
  const existingIds = new Set(existingMatches.map((m) => m.opportunityId));

  const candidateIds = published.filter((opportunity) =>
    !existingIds.has(opportunity.id) && (
      evaluateProviderEligibility({
        providerOrganizationId: input.providerOrganizationId,
        customerOrganizationId: opportunity.customerOrganizationId,
        profileStatus: profile.status,
        categorySlugs,
        opportunityCategorySlug: opportunity.categorySlug
      }).eligible || mayHaveRelatedCategory(categorySlugs, opportunity.categorySlug)
    )
  ).map((opportunity) => opportunity.id);
  const commercialModule = candidateIds.length ? await import('./provider-eco-commercial') : null;
  const opportunityRows = commercialModule ? await commercialModule.loadOpportunities(ecoDb, candidateIds) : null;
  const historyBatch = commercialModule
    ? await commercialModule.createProviderMatchHistoryBatch(ecoDb, input.providerOrganizationId, candidateIds)
    : undefined;

  for (const opportunity of published) {
    if (existingIds.has(opportunity.id)) continue;
    const eligibility = evaluateProviderEligibility({
      providerOrganizationId: input.providerOrganizationId,
      customerOrganizationId: opportunity.customerOrganizationId,
      profileStatus: profile.status,
      categorySlugs,
      opportunityCategorySlug: opportunity.categorySlug
    });
    const relatedCandidate = !eligibility.eligible && profile.status === 'listed' &&
      input.providerOrganizationId !== opportunity.customerOrganizationId &&
      mayHaveRelatedCategory(categorySlugs, opportunity.categorySlug);
    if (!eligibility.eligible && !relatedCandidate) {
      continue;
    }

    const commercial = await import('./provider-eco-commercial');
    bundle ??= await core.loadProviderBundle(ecoDb, input.providerOrganizationId);
    if (bundle.state.accountStatus !== 'active') continue;
    const row = opportunityRows?.get(opportunity.id) ?? await commercial.loadOpportunity(ecoDb, opportunity.id);
    if (row.requirements?.proposalDeadline && row.requirements.proposalDeadline.getTime() < Date.now()) continue;
    const matchOpportunity = commercial.toMatchOpportunity(row);
    if (relatedCandidate) {
      const { relatedCategoryMatch } = await import('@blinkera/domain/provider-intelligence');
      const { toIntelligence } = await import('./provider-eco-profile');
      if (!relatedCategoryMatch(toIntelligence(bundle), matchOpportunity)) continue;
    }
    const result = await commercial.persistMatch(ecoDb, bundle, matchOpportunity, undefined, historyBatch);
    if (result.eligibility === 'ineligible') continue;

    const inserted = await db
      .insert(opportunityMatches)
      .values({
        opportunityId: opportunity.id,
        providerOrganizationId: input.providerOrganizationId,
        eligibilityReason: relatedCandidate ? result.explanation.en.slice(0, 240) : eligibility.reason,
        status: 'eligible'
      })
      .onConflictDoNothing({
        target: [opportunityMatches.opportunityId, opportunityMatches.providerOrganizationId]
      })
      .returning({ id: opportunityMatches.id });

    if (inserted.length > 0) {
      created.push({ opportunityId: opportunity.id, title: opportunity.title, publishedByUserId: opportunity.publishedByUserId });
    }
  }

  if (commercialModule && historyBatch) await commercialModule.flushMatchHistoryBatch(ecoDb, historyBatch);

  for (const match of created) {
    await core.notifyOrg(ecoDb, {
      organizationId: input.providerOrganizationId,
      category: 'opportunities',
      title: 'New matched opportunity',
      body: match.title,
      href: `/provider/workspace/opportunities?id=${match.opportunityId}`,
      // The provider may trigger synchronization by opening or publishing their profile.
      // Attribute the notification to the publisher so the provider still receives it.
      actorUserId: match.publishedByUserId
    });
  }

  return { status: 'ok' as const, matchCount: created.length };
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
    permission: 'opportunity:respond',
    expectedKind: 'provider'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  // Backfill matches for listed providers who joined after publish-time matching.
  await syncPublishedMatchesForProvider(db, {
    providerOrganizationId: input.organizationId,
    actorUserId: input.userId
  });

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

  const { sanitizeOpportunityText } = await import('@blinkera/domain/provider-commercial');
  return {
    status: 'ok' as const,
    rows: rows.filter((row) => row.matchStatus !== 'withdrawn').map((row) => ({
      ...row,
      title: sanitizeOpportunityText(row.title),
      publicBrief: sanitizeOpportunityText(row.publicBrief, { hideBudget: true })
    }))
  };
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
    permission: 'opportunity:respond',
    expectedKind: 'provider'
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
      eligibilityReason: opportunityMatches.eligibilityReason,
      customerOrganizationId: projects.organizationId
    })
    .from(opportunityMatches)
    .innerJoin(opportunities, eq(opportunities.id, opportunityMatches.opportunityId))
    .innerJoin(projects, eq(projects.id, opportunities.projectId))
    .where(and(
      eq(opportunityMatches.providerOrganizationId, input.organizationId),
      eq(opportunityMatches.opportunityId, input.opportunityId),
      eq(opportunities.status, 'published')
    ))
    .limit(1);

  if (!row || row.matchStatus === 'withdrawn') {
    return { status: 'not_found' as const };
  }

  const { sanitizeOpportunityText } = await import('@blinkera/domain/provider-commercial');
  return {
    status: 'ok' as const,
    opportunity: {
      ...row,
      title: sanitizeOpportunityText(row.title),
      publicBrief: sanitizeOpportunityText(row.publicBrief, { hideBudget: true })
    }
  };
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
    rows: result.rows.filter((row) => {
      const openRequirements = row.requirements.filter((requirement) => (
        (requirement.status === 'suggested'
          || requirement.status === 'needs_clarification'
          || requirement.status === 'approved')
        && requirement.opportunityId === null
      ));
      if (openRequirements.length > 0) {
        return true;
      }
      return row.opportunityId === null && row.requirements.length === 0;
    })
  };
}
