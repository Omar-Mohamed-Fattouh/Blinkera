import { and, asc, desc, eq } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import {
  buildDeterministicProjectAnalysis,
  isOpsInternalAnalysisContent,
  type AnalysisItemDecision,
  type DeterministicProjectAnalysis
} from '@blinkera/domain/project-analysis';
import { canReviewProjectAnalysis, canSubmitProject, isProjectStatus } from '@blinkera/domain/projects';
import {
  isProjectRequirementRequiredness,
  type ProjectRequirementRequiredness
} from '@blinkera/domain/requirements';
import { authorizeOrganizationAction } from './access';
import { projectHasVerifiedBuyerServiceFee } from './platform-billing';
import {
  categories,
  projectAnalyses,
  projectAnalysisItems,
  projectEvents,
  projectRequirementDependencies,
  projectRequirements,
  aiUsageRecords,
  projects,
  requestDrafts
} from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

/** Analysis payload produced by @blinkera/ai (or domain deterministic fallback) before persistence. */
export type ProjectAnalysisDraft = Omit<DeterministicProjectAnalysis, 'adapter'> & {
  adapter: 'deterministic_dev' | 'openai' | 'python_nlp' | 'gemini';
};

export type AiUsageRecordInput = {
  provider: string;
  model: string | null;
  promptVersion: string;
  requestType: string;
  inputTokens?: number | null;
  outputTokens?: number | null;
  estimatedCostUsd?: string | null;
  durationMs?: number | null;
  success: boolean;
  errorCode?: string | null;
  organizationId?: string | null;
  projectId?: string | null;
  createdAt?: Date;
};

export async function submitProjectForAnalysis<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    organizationId: string;
    projectId: string;
    /** When omitted, persists domain deterministic analysis only (no @blinkera/ai import). */
    analysisDraft?: ProjectAnalysisDraft | null;
    usageRecords?: AiUsageRecordInput[];
    /** Prefer Arabic deterministic templates when the buyer is in AR locale (MDB-011). */
    locale?: 'en' | 'ar';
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
    if (!canSubmitProject(project.status)) {
      return { status: 'invalid_transition' as const };
    }

    const attachedDrafts = await transaction
      .select({ customerObjective: requestDrafts.customerObjective })
      .from(requestDrafts)
      .where(and(
        eq(requestDrafts.projectId, project.id),
        eq(requestDrafts.organizationId, input.organizationId)
      ));

    const [submitted] = await transaction
      .update(projects)
      .set({ status: 'submitted', updatedAt: new Date() })
      .where(and(eq(projects.id, project.id), eq(projects.status, 'draft')))
      .returning();
    if (!submitted) {
      return { status: 'invalid_transition' as const };
    }
    await transaction.insert(projectEvents).values({
      projectId: project.id,
      actorUserId: input.userId,
      eventType: 'submitted'
    });

    await transaction
      .update(projects)
      .set({ status: 'under_analysis', updatedAt: new Date() })
      .where(eq(projects.id, project.id));
    await transaction.insert(projectEvents).values({
      projectId: project.id,
      actorUserId: input.userId,
      eventType: 'status_changed'
    });

    const analysisInput = {
      name: project.name,
      objective: project.objective,
      budget: project.budget,
      deadline: project.deadline,
      attachedDraftObjectives: attachedDrafts.map((draft) => draft.customerObjective),
      locale: input.locale === 'ar' ? 'ar' as const : 'en' as const
    };
    // Orchestration belongs in web/Nest/worker; this repository only persists an analysis draft.
    const analysisDraft: ProjectAnalysisDraft = input.analysisDraft ?? buildDeterministicProjectAnalysis(analysisInput);

    if (input.usageRecords && input.usageRecords.length > 0) {
      await transaction.insert(aiUsageRecords).values(input.usageRecords.map((entry) => ({
        provider: entry.provider,
        model: entry.model,
        promptVersion: entry.promptVersion,
        requestType: entry.requestType,
        inputTokens: entry.inputTokens ?? undefined,
        outputTokens: entry.outputTokens ?? undefined,
        estimatedCostUsd: entry.estimatedCostUsd ?? undefined,
        durationMs: entry.durationMs ?? 0,
        success: entry.success,
        errorCode: entry.errorCode ?? undefined,
        organizationId: entry.organizationId ?? input.organizationId,
        projectId: entry.projectId ?? project.id,
        createdAt: entry.createdAt ?? new Date()
      })));
    }

    const summary = analysisDraft.summary.trim().replace(/\s+/g, ' ').slice(0, 1000);
    let suggestedCategorySlug = analysisDraft.suggestedCategorySlug;
    if (suggestedCategorySlug) {
      const [category] = await transaction
        .select({ slug: categories.slug })
        .from(categories)
        .where(eq(categories.slug, suggestedCategorySlug))
        .limit(1);
      if (!category) {
        suggestedCategorySlug = null;
      }
    }
    const [analysis] = await transaction.insert(projectAnalyses).values({
      projectId: project.id,
      adapter:
        analysisDraft.adapter === 'openai'
          || analysisDraft.adapter === 'python_nlp'
          || analysisDraft.adapter === 'gemini'
          ? analysisDraft.adapter
          : 'deterministic_dev',
      summary: summary.length > 0 ? summary : 'Deterministic development analysis stored for review.',
      suggestedCategorySlug,
      completenessScore: Math.max(0, Math.min(100, Math.round(analysisDraft.completenessScore || 0))),
      createdByUserId: input.userId
    }).returning();

    const allowedKinds = new Set(['confirmed', 'suggested', 'missing', 'question', 'risk']);
    const allowedDecisions = new Set(['pending', 'accepted', 'rejected']);
    await transaction.insert(projectAnalysisItems).values(analysisDraft.items.map((item) => {
      const kind = allowedKinds.has(item.kind) ? item.kind : 'question';
      const decision = allowedDecisions.has(item.decision) ? item.decision : 'pending';
      const content = item.content.trim().replace(/\s+/g, ' ').slice(0, 2000);
      return {
        analysisId: analysis.id,
        kind,
        content: content.length > 0 ? content : 'Analysis item content was empty after sanitization.',
        decision
      };
    }));

    const suggestedRequirements = 'suggestedRequirements' in analysisDraft
      && Array.isArray(analysisDraft.suggestedRequirements)
      ? analysisDraft.suggestedRequirements
      : [];
    if (suggestedRequirements.length > 0) {
      const insertedIds: string[] = [];
      for (const [index, draft] of suggestedRequirements.entries()) {
        let categorySlug = draft.categorySlug;
        if (categorySlug) {
          const [category] = await transaction
            .select({ slug: categories.slug })
            .from(categories)
            .where(eq(categories.slug, categorySlug))
            .limit(1);
          if (!category) {
            categorySlug = null;
          }
        }
        const requiredness: ProjectRequirementRequiredness =
          draft.requiredness && isProjectRequirementRequiredness(draft.requiredness)
            ? draft.requiredness
            : draft.priority === 'optional' || draft.priority === 'low'
              ? 'optional'
              : draft.priority === 'medium'
                ? 'recommended'
                : 'required';
        const [created] = await transaction.insert(projectRequirements).values({
          projectId: project.id,
          analysisId: analysis.id,
          title: draft.title.trim().slice(0, 160) || `Requirement ${index + 1}`,
          description: (draft.description || '').trim().slice(0, 2000),
          categorySlug,
          priority: draft.priority,
          origin: draft.origin,
          confidence: Math.max(0, Math.min(100, Math.round(draft.confidence || 0))),
          reason: draft.reason.trim().slice(0, 600) || 'AI-inferred requirement pending ops review.',
          status: 'suggested' as const,
          requiredness,
          missingInformation: (draft.missingInformation || '').trim().slice(0, 600),
          buyerDecision: 'pending' as const,
          sortOrder: index
        }).returning({ id: projectRequirements.id });
        insertedIds.push(created.id);
      }

      const dependencyRows: Array<{
        requirementId: string;
        dependsOnRequirementId: string;
        source: 'system';
      }> = [];
      for (const [index, draft] of suggestedRequirements.entries()) {
        const requirementId = insertedIds[index];
        if (!requirementId || !Array.isArray(draft.dependsOnIndexes)) {
          continue;
        }
        for (const depIndex of draft.dependsOnIndexes) {
          const dependsOnRequirementId = insertedIds[depIndex];
          if (!dependsOnRequirementId || dependsOnRequirementId === requirementId) {
            continue;
          }
          dependencyRows.push({
            requirementId,
            dependsOnRequirementId,
            source: 'system'
          });
        }
      }
      if (dependencyRows.length > 0) {
        await transaction.insert(projectRequirementDependencies).values(dependencyRows);
      }
    }

    await transaction.insert(projectEvents).values({
      projectId: project.id,
      actorUserId: input.userId,
      eventType: 'analysis_created'
    });

    await transaction
      .update(projects)
      .set({ status: 'awaiting_review', updatedAt: new Date() })
      .where(eq(projects.id, project.id));
    await transaction.insert(projectEvents).values({
      projectId: project.id,
      actorUserId: input.userId,
      eventType: 'status_changed'
    });

    const items = await transaction
      .select()
      .from(projectAnalysisItems)
      .where(eq(projectAnalysisItems.analysisId, analysis.id))
      .orderBy(asc(projectAnalysisItems.createdAt));

    return {
      status: 'analyzed' as const,
      projectId: project.id,
      projectStatus: 'awaiting_review' as const,
      analysis,
      items
    };
  });
}

export async function decideProjectAnalysisItem<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    organizationId: string;
    projectId: string;
    itemId: string;
    decision: AnalysisItemDecision;
  }
) {
  if (input.decision !== 'accepted' && input.decision !== 'rejected') {
    return { status: 'invalid' as const };
  }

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
    if (!project || !isProjectStatus(project.status) || !canReviewProjectAnalysis(project.status)) {
      return { status: 'invalid_transition' as const };
    }

    const [analysis] = await transaction
      .select({ id: projectAnalyses.id })
      .from(projectAnalyses)
      .where(eq(projectAnalyses.projectId, project.id))
      .orderBy(desc(projectAnalyses.createdAt))
      .limit(1);
    if (!analysis) {
      return { status: 'not_found' as const };
    }

    const [item] = await transaction
      .select()
      .from(projectAnalysisItems)
      .where(and(
        eq(projectAnalysisItems.id, input.itemId),
        eq(projectAnalysisItems.analysisId, analysis.id)
      ))
      .limit(1);
    if (!item || item.kind === 'confirmed') {
      return { status: 'not_found' as const };
    }
    if (isOpsInternalAnalysisContent(item.content)) {
      return { status: 'invalid' as const };
    }
    // Missing/risk/question are informational notices — buyers should not Accept/Reject them.
    if (item.kind === 'missing' || item.kind === 'risk' || item.kind === 'question') {
      return { status: 'invalid' as const };
    }

    await transaction
      .update(projectAnalysisItems)
      .set({
        decision: input.decision,
        decidedByUserId: input.userId,
        decidedAt: new Date()
      })
      .where(eq(projectAnalysisItems.id, item.id));
    await transaction.insert(projectEvents).values({
      projectId: project.id,
      actorUserId: input.userId,
      eventType: 'analysis_decision'
    });

    return { status: 'updated' as const };
  });
}

export async function approveProjectAnalysis<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; organizationId: string; projectId: string }
) {
  const membership = await authorizeOrganizationAction(db, {userId: input.userId,
    organizationId: input.organizationId,
    permission: 'project:update', expectedKind: 'customer' });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  // Payment gate: verified Blinkera service fee required before Submit-to-Ops
  // (except legacy projects backfilled as not_required_legacy).
  const fee = await projectHasVerifiedBuyerServiceFee(db, input.projectId);
  if (!fee.paid) {
    return { status: 'payment_required' as const, reason: fee.reason };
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
    if (!project || !isProjectStatus(project.status) || project.status !== 'awaiting_review') {
      return { status: 'invalid_transition' as const };
    }

    const currentFee = await projectHasVerifiedBuyerServiceFee(transaction, project.id);
    if (!currentFee.paid) {
      return { status: 'payment_required' as const, reason: currentFee.reason };
    }

    const [analysis] = await transaction
      .select({ id: projectAnalyses.id })
      .from(projectAnalyses)
      .where(eq(projectAnalyses.projectId, project.id))
      .orderBy(desc(projectAnalyses.createdAt))
      .limit(1);
    if (!analysis) {
      return { status: 'not_found' as const };
    }

    // Preliminary ops handoff only. Do not publish opportunities and do not force-accept
    // customer business recommendations — those live on project_requirements.buyer_decision.
    const pendingItems = await transaction
      .select({
        id: projectAnalysisItems.id,
        kind: projectAnalysisItems.kind,
        content: projectAnalysisItems.content
      })
      .from(projectAnalysisItems)
      .where(and(
        eq(projectAnalysisItems.analysisId, analysis.id),
        eq(projectAnalysisItems.decision, 'pending')
      ));

    for (const item of pendingItems) {
      if (item.kind === 'confirmed') {
        continue;
      }
      // Auto-acknowledge ops-internal + informational notices so they never block handoff.
      if (
        isOpsInternalAnalysisContent(item.content)
        || item.kind === 'missing'
        || item.kind === 'question'
        || item.kind === 'risk'
      ) {
        await transaction
          .update(projectAnalysisItems)
          .set({
            decision: 'accepted',
            decidedByUserId: input.userId,
            decidedAt: new Date()
          })
          .where(eq(projectAnalysisItems.id, item.id));
      }
    }

    const [updated] = await transaction
      .update(projects)
      .set({ status: 'approved', updatedAt: new Date() })
      .where(and(eq(projects.id, project.id), eq(projects.status, 'awaiting_review')))
      .returning();
    if (!updated) {
      return { status: 'invalid_transition' as const };
    }
    await transaction.insert(projectEvents).values({
      projectId: project.id,
      actorUserId: input.userId,
      eventType: 'status_changed'
    });

    return { status: 'approved' as const };
  });
}

export async function readLatestProjectAnalysis<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  projectId: string
) {
  const [analysis] = await db
    .select()
    .from(projectAnalyses)
    .where(eq(projectAnalyses.projectId, projectId))
    .orderBy(desc(projectAnalyses.createdAt))
    .limit(1);
  if (!analysis) {
    return null;
  }
  const items = await db
    .select()
    .from(projectAnalysisItems)
    .where(eq(projectAnalysisItems.analysisId, analysis.id))
    .orderBy(asc(projectAnalysisItems.createdAt));
  return { analysis, items };
}
