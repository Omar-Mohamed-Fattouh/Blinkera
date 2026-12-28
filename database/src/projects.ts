import { and, asc, desc, eq, isNull } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import {
  canDeleteProject,
  canEditProjectBrief,
  canTransitionProject,
  isProjectStatus,
  type ProjectStatus
} from '@blinkera/domain/projects';
import { authorizeOrganizationAction } from './access';
import { approveProjectAnalysis, readLatestProjectAnalysis } from './analysis';
import { projectHasVerifiedBuyerServiceFee } from './platform-billing';
import {
  opportunities,
  projectEvents,
  projectRequirements,
  projects,
  requestDraftEvents,
  requestDrafts
} from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

export async function createProject<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    organizationId: string;
    name: string;
    objective: string;
    budget: string;
    deadline: string;
  }
) {
  const membership = await authorizeOrganizationAction(db, {userId: input.userId,
    organizationId: input.organizationId,
    permission: 'project:create', expectedKind: 'customer' });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const project = await db.transaction(async (transaction) => {
    const [created] = await transaction.insert(projects).values({
      organizationId: input.organizationId,
      createdByUserId: input.userId,
      name: input.name,
      objective: input.objective,
      budget: input.budget,
      deadline: input.deadline
    }).returning();
    await transaction.insert(projectEvents).values({
      projectId: created.id,
      actorUserId: input.userId,
      eventType: 'created'
    });
    return created;
  });

  return { status: 'created' as const, project };
}

export async function listProjects<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; organizationId: string; limit: number }
) {
  const membership = await authorizeOrganizationAction(db, {userId: input.userId,
    organizationId: input.organizationId,
    permission: 'project:read', expectedKind: 'customer' });
  if (!membership) {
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
      createdAt: projects.createdAt,
      updatedAt: projects.updatedAt
    })
    .from(projects)
    .where(eq(projects.organizationId, input.organizationId))
    .orderBy(desc(projects.createdAt))
    .limit(input.limit);

  return { status: 'ok' as const, rows };
}

export async function getProject<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; organizationId: string; projectId: string }
) {
  const membership = await authorizeOrganizationAction(db, {userId: input.userId,
    organizationId: input.organizationId,
    permission: 'project:read', expectedKind: 'customer' });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const [project] = await db
    .select()
    .from(projects)
    .where(and(
      eq(projects.id, input.projectId),
      eq(projects.organizationId, input.organizationId)
    ))
    .limit(1);
  if (!project || !isProjectStatus(project.status)) {
    return { status: 'not_found' as const };
  }

  const drafts = await db
    .select({
      id: requestDrafts.id,
      customerObjective: requestDrafts.customerObjective,
      status: requestDrafts.status
    })
    .from(requestDrafts)
    .where(and(
      eq(requestDrafts.projectId, project.id),
      eq(requestDrafts.organizationId, input.organizationId)
    ))
    .orderBy(desc(requestDrafts.createdAt));
  const unassignedDrafts = await db
    .select({
      id: requestDrafts.id,
      customerObjective: requestDrafts.customerObjective
    })
    .from(requestDrafts)
    .where(and(
      eq(requestDrafts.organizationId, input.organizationId),
      isNull(requestDrafts.projectId),
      eq(requestDrafts.status, 'draft')
    ))
    .orderBy(desc(requestDrafts.createdAt))
    .limit(50);

  const latestAnalysis = await readLatestProjectAnalysis(db, project.id);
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
      requiredness: projectRequirements.requiredness,
      missingInformation: projectRequirements.missingInformation,
      buyerDecision: projectRequirements.buyerDecision,
      clarificationQuestion: projectRequirements.clarificationQuestion,
      clarificationAnswer: projectRequirements.clarificationAnswer,
      opportunityId: opportunities.id,
      opportunityStatus: opportunities.status
    })
    .from(projectRequirements)
    .leftJoin(opportunities, eq(opportunities.requirementId, projectRequirements.id))
    .where(eq(projectRequirements.projectId, project.id))
    .orderBy(asc(projectRequirements.sortOrder));

  return { status: 'ok' as const, project, drafts, unassignedDrafts, latestAnalysis, requirements };
}

export async function updateProjectBrief<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    organizationId: string;
    projectId: string;
    name: string;
    objective: string;
    budget: string;
    deadline: string;
  }
) {
  const membership = await authorizeOrganizationAction(db, {userId: input.userId,
    organizationId: input.organizationId,
    permission: 'project:update', expectedKind: 'customer' });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  return db.transaction(async (transaction) => {
    const [project] = await transaction
      .select()
      .from(projects)
      .where(and(
        eq(projects.id, input.projectId),
        eq(projects.organizationId, input.organizationId)
      ))
      .limit(1);
    if (!project || !isProjectStatus(project.status)) {
      return { status: 'not_found' as const };
    }
    if (!canEditProjectBrief(project.status)) {
      return { status: 'conflict' as const };
    }

    const [updated] = await transaction
      .update(projects)
      .set({
        name: input.name,
        objective: input.objective,
        budget: input.budget,
        deadline: input.deadline,
        status: 'draft',
        updatedAt: new Date()
      })
      .where(and(
        eq(projects.id, project.id),
        eq(projects.status, project.status)
      ))
      .returning();
    if (!updated) {
      return { status: 'not_found' as const };
    }

    await transaction.insert(projectEvents).values({
      projectId: project.id,
      actorUserId: input.userId,
      eventType: project.status === 'draft' ? 'updated' : 'reopened_for_edit'
    });
    return { status: 'updated' as const, project: updated };
  });
}

export async function transitionProject<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; organizationId: string; projectId: string; nextStatus: string }
) {
  const membership = await authorizeOrganizationAction(db, {userId: input.userId,
    organizationId: input.organizationId,
    permission: 'project:update', expectedKind: 'customer' });
  if (!membership) {
    return { status: 'forbidden' as const };
  }
  const nextStatus = input.nextStatus;
  if (!isProjectStatus(nextStatus)) {
    return { status: 'invalid_transition' as const };
  }

  return db.transaction(async (transaction) => {
    const [project] = await transaction
      .select()
      .from(projects)
      .where(and(
        eq(projects.id, input.projectId),
        eq(projects.organizationId, input.organizationId)
      ))
      .limit(1);
    const currentStatus = project?.status;
    if (!project || !currentStatus || !isProjectStatus(currentStatus)) {
      return { status: 'not_found' as const };
    }
    if (!canTransitionProject(currentStatus, nextStatus)) {
      return { status: 'invalid_transition' as const };
    }

    if (nextStatus === 'approved' || nextStatus === 'active' || nextStatus === 'completed') {
      const fee = await projectHasVerifiedBuyerServiceFee(transaction, project.id);
      if (!fee.paid) {
        return { status: 'payment_required' as const, reason: fee.reason };
      }
    }

    if (nextStatus === 'approved') {
      const approval = await approveProjectAnalysis(transaction, {
        userId: input.userId,
        organizationId: input.organizationId,
        projectId: input.projectId
      });
      if (approval.status === 'payment_required') {
        return approval;
      }
      if (approval.status !== 'approved') {
        return { status: 'invalid_transition' as const };
      }
      const [approved] = await transaction
        .select()
        .from(projects)
        .where(eq(projects.id, project.id))
        .limit(1);
      if (!approved) {
        return { status: 'not_found' as const };
      }
      return { status: 'updated' as const, project: approved };
    }

    const [updated] = await transaction
      .update(projects)
      .set({ status: nextStatus, updatedAt: new Date() })
      .where(and(
        eq(projects.id, project.id),
        eq(projects.status, currentStatus)
      ))
      .returning();
    if (!updated) {
      return { status: 'not_found' as const };
    }
    await transaction.insert(projectEvents).values({
      projectId: project.id,
      actorUserId: input.userId,
      eventType: 'status_changed'
    });
    return { status: 'updated' as const, project: updated };
  });
}

export async function attachDraftToProject<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; organizationId: string; projectId: string; draftId: string }
) {
  const membership = await authorizeOrganizationAction(db, {userId: input.userId,
    organizationId: input.organizationId,
    permission: 'project:update', expectedKind: 'customer' });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  return db.transaction(async (transaction) => {
    const [project] = await transaction
      .select({ id: projects.id })
      .from(projects)
      .where(and(
        eq(projects.id, input.projectId),
        eq(projects.organizationId, input.organizationId)
      ))
      .limit(1);
    const [draft] = await transaction
      .select({
        id: requestDrafts.id,
        organizationId: requestDrafts.organizationId,
        projectId: requestDrafts.projectId,
        status: requestDrafts.status
      })
      .from(requestDrafts)
      .where(eq(requestDrafts.id, input.draftId))
      .limit(1);

    if (!project || !draft || draft.organizationId !== input.organizationId) {
      return { status: 'not_found' as const };
    }
    if (draft.status !== 'draft' || (draft.projectId && draft.projectId !== project.id)) {
      return { status: 'conflict' as const };
    }
    if (draft.projectId === project.id) {
      return { status: 'attached' as const };
    }

    const [updated] = await transaction
      .update(requestDrafts)
      .set({ projectId: project.id, updatedAt: new Date() })
      .where(and(
        eq(requestDrafts.id, draft.id),
        eq(requestDrafts.organizationId, input.organizationId)
      ))
      .returning({ id: requestDrafts.id });
    if (!updated) {
      return { status: 'not_found' as const };
    }
    await transaction.insert(projectEvents).values({
      projectId: project.id,
      actorUserId: input.userId,
      eventType: 'draft_attached'
    });
    await transaction.insert(requestDraftEvents).values({
      requestDraftId: draft.id,
      actorUserId: input.userId,
      eventType: 'updated'
    });
    return { status: 'attached' as const };
  });
}

/**
 * Buyer wipe/delete: hard-delete when no opportunities exist; otherwise soft-cancel
 * when the status machine allows. Never deletes published opportunity history.
 */
export async function deleteProjectForBuyer<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; organizationId: string; projectId: string }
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

  return db.transaction(async (transaction) => {
    const [project] = await transaction
      .select()
      .from(projects)
      .where(and(
        eq(projects.id, input.projectId),
        eq(projects.organizationId, input.organizationId)
      ))
      .limit(1);
    if (!project || !isProjectStatus(project.status)) {
      return { status: 'not_found' as const };
    }
    const status = project.status as ProjectStatus;
    if (!canDeleteProject(status)) {
      return { status: 'conflict' as const };
    }

    const opportunityRows = await transaction
      .select({
        id: opportunities.id,
        status: opportunities.status
      })
      .from(opportunities)
      .where(eq(opportunities.projectId, project.id));

    const hasPublished = opportunityRows.some((row) => row.status === 'published' || row.status === 'matched');
    if (hasPublished) {
      return { status: 'conflict' as const };
    }

    if (opportunityRows.length === 0) {
      await transaction.delete(projects).where(eq(projects.id, project.id));
      return { status: 'deleted' as const };
    }

    if (!canTransitionProject(status, 'cancelled') && status !== 'cancelled') {
      return { status: 'conflict' as const };
    }
    if (status !== 'cancelled') {
      await transaction
        .update(projects)
        .set({ status: 'cancelled', updatedAt: new Date() })
        .where(eq(projects.id, project.id));
      await transaction.insert(projectEvents).values({
        projectId: project.id,
        actorUserId: input.userId,
        eventType: 'status_changed'
      });
    }
    return { status: 'cancelled' as const };
  });
}
