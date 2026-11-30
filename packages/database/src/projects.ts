import { and, desc, eq, isNull } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { canTransitionProject, isProjectStatus } from '@blinkera/domain/projects';
import { authorizeOrganizationAction } from './access';
import { readLatestProjectAnalysis } from './analysis';
import { projectEvents, projects, requestDraftEvents, requestDrafts } from './schema';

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
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'project:create'
  });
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
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'project:read'
  });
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
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'project:read'
  });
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
  return { status: 'ok' as const, project, drafts, unassignedDrafts, latestAnalysis };
}

export async function transitionProject<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; organizationId: string; projectId: string; nextStatus: string }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'project:update'
  });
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
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'project:update'
  });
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
