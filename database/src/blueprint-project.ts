import { and, eq } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import {
  blueprintToProjectBriefDefaults,
  blueprintToRequirementDrafts,
  businessBlueprintSchema
} from '@blinkera/domain/business-blueprint';
import { authorizeOrganizationAction } from './access';
import { getLatestBlueprintForSession } from './ai-discovery';
import {
  aiBlueprintVersions,
  categories,
  projectEvents,
  projectRequirementDependencies,
  projectRequirements,
  projects
} from './schema';
import { createProject } from './projects';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

export async function loadBlueprintProjectDefaults<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { sessionId: string; userId: string }
) {
  const latest = await getLatestBlueprintForSession(db, input);
  if (latest.status !== 'ok') {
    return latest;
  }
  const parsed = businessBlueprintSchema.safeParse(JSON.parse(latest.blueprintJson));
  if (!parsed.success) {
    return { status: 'invalid' as const };
  }
  return {
    status: 'ok' as const,
    defaults: blueprintToProjectBriefDefaults(parsed.data),
    blueprint: parsed.data,
    versionId: latest.version.id,
    sessionId: input.sessionId
  };
}

/**
 * Create a customer project from a discovery blueprint version and materialize suggested requirements.
 */
export async function createProjectFromBlueprintSession<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    organizationId: string;
    sessionId: string;
    name: string;
    objective: string;
    budget: string;
    deadline: string;
  }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'project:create',
    expectedKind: 'customer'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const loaded = await loadBlueprintProjectDefaults(db, {
    sessionId: input.sessionId,
    userId: input.userId
  });
  if (loaded.status !== 'ok') {
    return { status: 'blueprint_not_found' as const };
  }

  const latest = await getLatestBlueprintForSession(db, {
    sessionId: input.sessionId,
    userId: input.userId
  });
  if (latest.status !== 'ok') {
    return { status: 'blueprint_not_found' as const };
  }
  if (
    latest.session.stage !== 'APPROVED_BY_BUYER'
    && latest.session.stage !== 'SUBMITTED_FOR_OPERATIONS_REVIEW'
  ) {
    return { status: 'blueprint_not_approved' as const };
  }

  const created = await createProject(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    name: input.name,
    objective: input.objective,
    budget: input.budget,
    deadline: input.deadline
  });
  if (created.status !== 'created') {
    return created;
  }

  const drafts = blueprintToRequirementDrafts(loaded.blueprint);
  if (drafts.length > 0) {
    const needIdToRequirementId = new Map<string, string>();
    for (const [index, draft] of drafts.entries()) {
      let categorySlug = draft.categorySlug;
      if (categorySlug) {
        const [category] = await db
          .select({ slug: categories.slug })
          .from(categories)
          .where(eq(categories.slug, categorySlug))
          .limit(1);
        if (!category) {
          categorySlug = null;
        }
      }
      const [inserted] = await db
        .insert(projectRequirements)
        .values({
          projectId: created.project.id,
          title: draft.title,
          description: draft.description,
          categorySlug,
          priority: draft.priority,
          origin: draft.origin,
          confidence: draft.confidence,
          reason: draft.reason,
          status: 'suggested' as const,
          requiredness: draft.requiredness,
          missingInformation: draft.missingInformation,
          buyerDecision: 'pending',
          sortOrder: index
        })
        .returning({ id: projectRequirements.id });
      if (inserted) {
        needIdToRequirementId.set(draft.blueprintNeedId, inserted.id);
      }
    }

    const dependencyRows: Array<{
      requirementId: string;
      dependsOnRequirementId: string;
      source: 'blueprint';
    }> = [];
    for (const draft of drafts) {
      const requirementId = needIdToRequirementId.get(draft.blueprintNeedId);
      if (!requirementId) continue;
      for (const dependsOnNeedId of draft.dependsOnIds) {
        const dependsOnRequirementId = needIdToRequirementId.get(dependsOnNeedId);
        if (!dependsOnRequirementId || dependsOnRequirementId === requirementId) continue;
        dependencyRows.push({
          requirementId,
          dependsOnRequirementId,
          source: 'blueprint'
        });
      }
    }
    if (dependencyRows.length > 0) {
      await db.insert(projectRequirementDependencies).values(dependencyRows);
    }

    await db.insert(projectEvents).values({
      projectId: created.project.id,
      actorUserId: input.userId,
      eventType: 'analysis_created'
    });
  }

  await db
    .update(aiBlueprintVersions)
    .set({ projectId: created.project.id })
    .where(and(
      eq(aiBlueprintVersions.id, loaded.versionId),
      eq(aiBlueprintVersions.discoverySessionId, input.sessionId)
    ));

  // Touch project updatedAt after requirement materialization.
  await db
    .update(projects)
    .set({ updatedAt: new Date() })
    .where(eq(projects.id, created.project.id));

  return {
    status: 'created' as const,
    project: created.project,
    requirementCount: drafts.length,
    blueprintVersionId: loaded.versionId
  };
}
