import { and, asc, desc, eq, isNotNull, max } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import {
  canAnswerRequirementClarification,
  canBuyerDecideRequirement,
  canCancelProjectRequirement,
  canEditProjectRequirement,
  canMutateRequirementWithOpportunity,
  canRejectProjectRequirement,
  canRequestRequirementClarification,
  isProjectRequirementBuyerDecision,
  opsRequirementWriteSchema,
  requirementClarificationAnswerSchema,
  requirementClarificationQuestionSchema,
  type ProjectRequirementBuyerDecision,
  type ProjectRequirementStatus
} from '@blinkera/domain/requirements';
import { canReviewProjectAnalysis, isProjectStatus } from '@blinkera/domain/projects';
import { authorizeOrganizationAction, authorizePlatformAction } from './access';
import { createOrganizationNotifications } from './notifications';
import {
  opportunities,
  organization,
  projectRequirements,
  projects,
  requirementClarificationMessages
} from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

async function loadRequirementForOps<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(db: Database<TQueryResult, TFullSchema, TSchema>, requirementId: string) {
  const [row] = await db
    .select({
      requirement: projectRequirements,
      projectId: projects.id,
      projectName: projects.name,
      projectStatus: projects.status,
      organizationId: projects.organizationId,
      organizationName: organization.name,
      opportunityId: opportunities.id
    })
    .from(projectRequirements)
    .innerJoin(projects, eq(projects.id, projectRequirements.projectId))
    .innerJoin(organization, eq(organization.id, projects.organizationId))
    .leftJoin(opportunities, eq(opportunities.requirementId, projectRequirements.id))
    .where(eq(projectRequirements.id, requirementId))
    .limit(1);

  return row ?? null;
}

export async function createRequirementForOps<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    projectId: string;
    title: string;
    description?: string;
    categorySlug?: string | null;
    priority?: string;
    reason: string;
  }
) {
  const membership = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'opportunity:prepare'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const parsed = opsRequirementWriteSchema.safeParse({
    title: input.title,
    description: input.description ?? '',
    categorySlug: input.categorySlug?.trim() ? input.categorySlug.trim() : null,
    priority: input.priority ?? 'medium',
    reason: input.reason
  });
  if (!parsed.success) {
    return { status: 'invalid' as const };
  }

  const [project] = await db
    .select({
      id: projects.id,
      status: projects.status
    })
    .from(projects)
    .where(eq(projects.id, input.projectId))
    .limit(1);

  if (!project || (project.status !== 'approved' && project.status !== 'active')) {
    return { status: 'invalid_project' as const };
  }

  const [orderRow] = await db
    .select({ maxOrder: max(projectRequirements.sortOrder) })
    .from(projectRequirements)
    .where(eq(projectRequirements.projectId, project.id));

  const [created] = await db
    .insert(projectRequirements)
    .values({
      projectId: project.id,
      title: parsed.data.title,
      description: parsed.data.description,
      categorySlug: parsed.data.categorySlug,
      priority: parsed.data.priority,
      origin: 'ops_added',
      confidence: 100,
      reason: parsed.data.reason,
      status: 'suggested',
      sortOrder: Number(orderRow?.maxOrder ?? -1) + 1,
      updatedAt: new Date()
    })
    .returning({ id: projectRequirements.id });

  return { status: 'created' as const, requirementId: created.id };
}

export async function updateRequirementForOps<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    requirementId: string;
    title: string;
    description?: string;
    categorySlug?: string | null;
    priority?: string;
    reason: string;
  }
) {
  const membership = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'opportunity:prepare'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const parsed = opsRequirementWriteSchema.safeParse({
    title: input.title,
    description: input.description ?? '',
    categorySlug: input.categorySlug?.trim() ? input.categorySlug.trim() : null,
    priority: input.priority ?? 'medium',
    reason: input.reason
  });
  if (!parsed.success) {
    return { status: 'invalid' as const };
  }

  const row = await loadRequirementForOps(db, input.requirementId);
  if (!row) {
    return { status: 'not_found' as const };
  }

  const status = row.requirement.status as ProjectRequirementStatus;
  if (!canEditProjectRequirement(status) || !canMutateRequirementWithOpportunity(row.opportunityId)) {
    return { status: 'invalid_transition' as const };
  }

  await db
    .update(projectRequirements)
    .set({
      title: parsed.data.title,
      description: parsed.data.description,
      categorySlug: parsed.data.categorySlug,
      priority: parsed.data.priority,
      reason: parsed.data.reason,
      updatedAt: new Date()
    })
    .where(eq(projectRequirements.id, input.requirementId));

  return { status: 'updated' as const };
}

export async function rejectRequirementForOps<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; requirementId: string }
) {
  const membership = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'opportunity:prepare'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const row = await loadRequirementForOps(db, input.requirementId);
  if (!row) {
    return { status: 'not_found' as const };
  }
  if (row.opportunityId) {
    return { status: 'conflict' as const };
  }

  const status = row.requirement.status as ProjectRequirementStatus;
  if (!canRejectProjectRequirement(status)) {
    return { status: 'invalid_transition' as const };
  }

  await db
    .update(projectRequirements)
    .set({ status: 'rejected', updatedAt: new Date() })
    .where(eq(projectRequirements.id, input.requirementId));

  return { status: 'rejected' as const };
}

export async function cancelRequirementForOps<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; requirementId: string }
) {
  const membership = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'opportunity:prepare'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const row = await loadRequirementForOps(db, input.requirementId);
  if (!row) {
    return { status: 'not_found' as const };
  }
  if (row.opportunityId) {
    return { status: 'conflict' as const };
  }

  const status = row.requirement.status as ProjectRequirementStatus;
  if (!canCancelProjectRequirement(status)) {
    return { status: 'invalid_transition' as const };
  }

  await db
    .update(projectRequirements)
    .set({ status: 'cancelled', updatedAt: new Date() })
    .where(eq(projectRequirements.id, input.requirementId));

  return { status: 'cancelled' as const };
}

export async function requestRequirementClarificationForOps<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; requirementId: string; question: string }
) {
  const membership = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'project:review'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const parsed = requirementClarificationQuestionSchema.safeParse({ question: input.question });
  if (!parsed.success) {
    return { status: 'invalid' as const };
  }

  const row = await loadRequirementForOps(db, input.requirementId);
  if (!row) {
    return { status: 'not_found' as const };
  }
  if (row.opportunityId) {
    return { status: 'conflict' as const };
  }

  const status = row.requirement.status as ProjectRequirementStatus;
  if (!canRequestRequirementClarification(status)) {
    return { status: 'invalid_transition' as const };
  }

  const now = new Date();
  await db.transaction(async (transaction) => {
    await transaction
      .update(projectRequirements)
      .set({
        status: 'needs_clarification',
        clarificationQuestion: parsed.data.question,
        clarificationAnswer: null,
        clarificationAskedAt: now,
        clarificationAskedByUserId: input.userId,
        clarificationAnsweredAt: null,
        clarificationAnsweredByUserId: null,
        updatedAt: now
      })
      .where(eq(projectRequirements.id, input.requirementId));

    await transaction.insert(requirementClarificationMessages).values({
      requirementId: input.requirementId,
      authorUserId: input.userId,
      authorKind: 'ops',
      body: parsed.data.question,
      createdAt: now
    });
  });

  await createOrganizationNotifications(db, {
    organizationId: row.organizationId,
    kind: 'requirement_clarification',
    title: 'Clarification needed on a project need',
    body: `Ops asked about “${row.requirement.title}” on ${row.projectName}.`,
    href: `/clarifications?projectId=${row.projectId}`
  });

  return { status: 'requested' as const };
}

export async function answerRequirementClarificationForCustomer<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    organizationId: string;
    requirementId: string;
    answer: string;
  }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'project:update',
    expectedKind: 'customer'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const parsed = requirementClarificationAnswerSchema.safeParse({ answer: input.answer });
  if (!parsed.success) {
    return { status: 'invalid' as const };
  }

  const [row] = await db
    .select({
      requirement: projectRequirements,
      organizationId: projects.organizationId,
      projectName: projects.name
    })
    .from(projectRequirements)
    .innerJoin(projects, eq(projects.id, projectRequirements.projectId))
    .where(and(
      eq(projectRequirements.id, input.requirementId),
      eq(projects.organizationId, input.organizationId)
    ))
    .limit(1);

  if (!row) {
    return { status: 'not_found' as const };
  }

  const status = row.requirement.status as ProjectRequirementStatus;
  if (!canAnswerRequirementClarification(status) || !row.requirement.clarificationQuestion) {
    return { status: 'invalid_transition' as const };
  }

  const now = new Date();
  await db.transaction(async (transaction) => {
    await transaction
      .update(projectRequirements)
      .set({
        status: 'suggested',
        clarificationAnswer: parsed.data.answer,
        clarificationAnsweredAt: now,
        clarificationAnsweredByUserId: input.userId,
        updatedAt: now
      })
      .where(eq(projectRequirements.id, input.requirementId));

    await transaction.insert(requirementClarificationMessages).values({
      requirementId: input.requirementId,
      authorUserId: input.userId,
      authorKind: 'customer',
      body: parsed.data.answer,
      createdAt: now
    });
  });

  return { status: 'answered' as const };
}

export async function listClarificationMessagesForRequirement<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { requirementId: string; limit?: number }
) {
  const limit = Math.min(Math.max(input.limit ?? 100, 1), 200);
  return db
    .select({
      id: requirementClarificationMessages.id,
      authorKind: requirementClarificationMessages.authorKind,
      body: requirementClarificationMessages.body,
      createdAt: requirementClarificationMessages.createdAt
    })
    .from(requirementClarificationMessages)
    .where(eq(requirementClarificationMessages.requirementId, input.requirementId))
    .orderBy(asc(requirementClarificationMessages.createdAt))
    .limit(limit);
}

export async function listOpenClarificationsForCustomer<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; organizationId: string; projectId?: string; limit: number }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'project:read',
    expectedKind: 'customer'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const rows = await db
    .select({
      requirementId: projectRequirements.id,
      title: projectRequirements.title,
      categorySlug: projectRequirements.categorySlug,
      priority: projectRequirements.priority,
      status: projectRequirements.status,
      clarificationQuestion: projectRequirements.clarificationQuestion,
      clarificationAnswer: projectRequirements.clarificationAnswer,
      clarificationAskedAt: projectRequirements.clarificationAskedAt,
      clarificationAnsweredAt: projectRequirements.clarificationAnsweredAt,
      projectId: projects.id,
      projectName: projects.name
    })
    .from(projectRequirements)
    .innerJoin(projects, eq(projects.id, projectRequirements.projectId))
    .where(and(
      eq(projects.organizationId, input.organizationId),
      eq(projectRequirements.status, 'needs_clarification'),
      input.projectId ? eq(projects.id, input.projectId) : undefined
    ))
    .orderBy(desc(projectRequirements.clarificationAskedAt))
    .limit(input.limit);

  const enriched = [];
  for (const row of rows) {
    const messages = await listClarificationMessagesForRequirement(db, {
      requirementId: row.requirementId,
      limit: 100
    });
    enriched.push({
      ...row,
      messages: messages.length > 0
        ? messages
        : row.clarificationQuestion
          ? [{
              id: `legacy-${row.requirementId}`,
              authorKind: 'ops' as const,
              body: row.clarificationQuestion,
              createdAt: row.clarificationAskedAt ?? new Date(0)
            }]
          : []
    });
  }

  return { status: 'ok' as const, rows: enriched };
}

export async function listRecentAnsweredClarificationsForOps<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; limit: number }
) {
  const membership = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'project:review'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const rows = await db
    .select({
      requirementId: projectRequirements.id,
      title: projectRequirements.title,
      categorySlug: projectRequirements.categorySlug,
      clarificationQuestion: projectRequirements.clarificationQuestion,
      clarificationAnswer: projectRequirements.clarificationAnswer,
      clarificationAnsweredAt: projectRequirements.clarificationAnsweredAt,
      projectId: projects.id,
      projectName: projects.name,
      organizationName: organization.name
    })
    .from(projectRequirements)
    .innerJoin(projects, eq(projects.id, projectRequirements.projectId))
    .innerJoin(organization, eq(organization.id, projects.organizationId))
    .where(and(
      isNotNull(projectRequirements.clarificationAnsweredAt),
      isNotNull(projectRequirements.clarificationAnswer)
    ))
    .orderBy(desc(projectRequirements.clarificationAnsweredAt))
    .limit(input.limit);

  return { status: 'ok' as const, rows };
}

/**
 * Customer confirmation of a business need. Never publishes an opportunity.
 * Ops still prepares and publishes each requirement independently later.
 */
export async function decideRequirementForBuyer<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    organizationId: string;
    projectId: string;
    requirementId: string;
    decision: ProjectRequirementBuyerDecision;
  }
) {
  if (
    input.decision !== 'confirmed'
    && input.decision !== 'rejected'
    && input.decision !== 'postponed'
  ) {
    return { status: 'invalid' as const };
  }
  if (!isProjectRequirementBuyerDecision(input.decision)) {
    return { status: 'invalid' as const };
  }

  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'project:update',
    expectedKind: 'customer'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const [project] = await db
    .select({ id: projects.id, status: projects.status })
    .from(projects)
    .where(and(
      eq(projects.id, input.projectId),
      eq(projects.organizationId, input.organizationId)
    ))
    .limit(1);
  if (!project || !isProjectStatus(project.status) || !canReviewProjectAnalysis(project.status)) {
    return { status: 'invalid_transition' as const };
  }

  const [requirement] = await db
    .select()
    .from(projectRequirements)
    .where(and(
      eq(projectRequirements.id, input.requirementId),
      eq(projectRequirements.projectId, project.id)
    ))
    .limit(1);
  if (!requirement) {
    return { status: 'not_found' as const };
  }

  const status = requirement.status as ProjectRequirementStatus;
  if (!canBuyerDecideRequirement(status)) {
    return { status: 'invalid_transition' as const };
  }

  const [opportunity] = await db
    .select({ id: opportunities.id })
    .from(opportunities)
    .where(eq(opportunities.requirementId, requirement.id))
    .limit(1);
  if (opportunity) {
    return { status: 'conflict' as const };
  }

  await db
    .update(projectRequirements)
    .set({
      buyerDecision: input.decision,
      // Keep ops status machine intact; buyer rejection is confirmation-layer only
      // unless the need was still suggested — then mirror reject for clarity.
      status: input.decision === 'rejected' && status === 'suggested'
        ? 'rejected'
        : status === 'rejected' && input.decision === 'confirmed'
          ? 'suggested'
          : status,
      updatedAt: new Date()
    })
    .where(eq(projectRequirements.id, requirement.id));

  return { status: 'updated' as const, decision: input.decision };
}

export async function updateRequirementForBuyer<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    organizationId: string;
    projectId: string;
    requirementId: string;
    title: string;
    description?: string;
  }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'project:update',
    expectedKind: 'customer'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const title = input.title.trim().slice(0, 160);
  if (title.length < 2) {
    return { status: 'invalid' as const };
  }

  const [project] = await db
    .select({ id: projects.id, status: projects.status })
    .from(projects)
    .where(and(
      eq(projects.id, input.projectId),
      eq(projects.organizationId, input.organizationId)
    ))
    .limit(1);
  if (!project || !isProjectStatus(project.status) || !canReviewProjectAnalysis(project.status)) {
    return { status: 'invalid_transition' as const };
  }

  const [requirement] = await db
    .select()
    .from(projectRequirements)
    .where(and(
      eq(projectRequirements.id, input.requirementId),
      eq(projectRequirements.projectId, project.id)
    ))
    .limit(1);
  if (!requirement) {
    return { status: 'not_found' as const };
  }

  const status = requirement.status as ProjectRequirementStatus;
  if (!canEditProjectRequirement(status)) {
    return { status: 'invalid_transition' as const };
  }

  const [opportunity] = await db
    .select({ id: opportunities.id })
    .from(opportunities)
    .where(eq(opportunities.requirementId, requirement.id))
    .limit(1);
  if (opportunity) {
    return { status: 'conflict' as const };
  }

  await db
    .update(projectRequirements)
    .set({
      title,
      description: (input.description ?? requirement.description).trim().slice(0, 2000),
      updatedAt: new Date()
    })
    .where(eq(projectRequirements.id, requirement.id));

  return { status: 'updated' as const };
}
