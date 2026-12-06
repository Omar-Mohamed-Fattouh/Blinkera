import { and, desc, eq, max } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { discoveryAnswerSchema, type DiscoveryAnswer } from '@blinkera/domain/business-discovery';
import {
  applyBlueprintOverviewEdits,
  applyBlueprintRequirementDecisions,
  approveBusinessBlueprint,
  businessBlueprintSchema,
  type BlueprintOverviewEditInput,
  type BlueprintRequirementDecisionInput,
  type BusinessBlueprint
} from '@blinkera/domain/business-blueprint';
import type { AiUsageRecordInput } from './analysis';
import { aiBlueprintVersions, aiDiscoverySessions, aiUsageRecords } from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

/** Discovery turn fields persisted after web/Nest AI orchestration. */
export type DiscoveryTurnDraft = {
  adapter: 'deterministic_dev' | 'openai' | 'gemini';
  promptVersion: string;
  completeness: { stage: string; score: number };
  answers: DiscoveryAnswer[];
};

/** Blueprint payload produced by @blinkera/ai before persistence. */
export type BlueprintGenerationDraft = {
  adapter: 'deterministic_dev' | 'openai' | 'gemini';
  promptVersion: string;
  fallbackReason?: string | null;
  blueprint: BusinessBlueprint;
};

async function persistUsageRecords<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(db: Database<TQueryResult, TFullSchema, TSchema>, records: AiUsageRecordInput[] | undefined) {
  if (!records || records.length === 0) {
    return;
  }
  await db.insert(aiUsageRecords).values(records.map((entry) => ({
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
    organizationId: entry.organizationId ?? undefined,
    projectId: entry.projectId ?? undefined,
    createdAt: entry.createdAt ?? new Date()
  })));
}

function parseAnswers(raw: string): DiscoveryAnswer[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.flatMap((row) => {
      const result = discoveryAnswerSchema.safeParse(row);
      return result.success ? [result.data] : [];
    });
  } catch {
    return [];
  }
}

export async function createDiscoverySession<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string | null;
    organizationId?: string | null;
    locale: string;
    ideaText: string;
    turn: DiscoveryTurnDraft;
    usageRecords?: AiUsageRecordInput[];
  }
) {
  const idea = input.ideaText.trim().slice(0, 2000);
  await persistUsageRecords(db, input.usageRecords);

  const [session] = await db.insert(aiDiscoverySessions).values({
    userId: input.userId,
    organizationId: input.organizationId ?? null,
    locale: input.locale.slice(0, 8) || 'en',
    ideaText: idea,
    stage: input.turn.completeness.stage,
    completenessScore: input.turn.completeness.score,
    answersJson: JSON.stringify(input.turn.answers),
    adapter: input.turn.adapter,
    promptVersion: input.turn.promptVersion
  }).returning();

  if (!session) {
    throw new Error('Failed to create discovery session.');
  }

  return { status: 'created' as const, session };
}

export async function getDiscoverySessionForUser<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { sessionId: string; userId: string }
) {
  const [session] = await db
    .select()
    .from(aiDiscoverySessions)
    .where(and(
      eq(aiDiscoverySessions.id, input.sessionId),
      eq(aiDiscoverySessions.userId, input.userId)
    ))
    .limit(1);
  if (!session) {
    return { status: 'not_found' as const };
  }
  return {
    status: 'ok' as const,
    session,
    answers: parseAnswers(session.answersJson)
  };
}

/** Recent discovery sessions for resume UX (newest first). */
export async function listDiscoverySessionsForUser<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; limit?: number }
) {
  const limit = Math.min(Math.max(input.limit ?? 8, 1), 25);
  const rows = await db
    .select({
      id: aiDiscoverySessions.id,
      ideaText: aiDiscoverySessions.ideaText,
      stage: aiDiscoverySessions.stage,
      completenessScore: aiDiscoverySessions.completenessScore,
      updatedAt: aiDiscoverySessions.updatedAt,
      createdAt: aiDiscoverySessions.createdAt
    })
    .from(aiDiscoverySessions)
    .where(eq(aiDiscoverySessions.userId, input.userId))
    .orderBy(desc(aiDiscoverySessions.updatedAt))
    .limit(limit);
  return { status: 'ok' as const, sessions: rows };
}

export async function advanceDiscoverySession<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    sessionId: string;
    userId: string;
    turn: DiscoveryTurnDraft;
    usageRecords?: AiUsageRecordInput[];
  }
) {
  const loaded = await getDiscoverySessionForUser(db, {
    sessionId: input.sessionId,
    userId: input.userId
  });
  if (loaded.status !== 'ok') {
    return loaded;
  }

  await persistUsageRecords(db, input.usageRecords);

  const [updated] = await db
    .update(aiDiscoverySessions)
    .set({
      stage: input.turn.completeness.stage,
      completenessScore: input.turn.completeness.score,
      answersJson: JSON.stringify(input.turn.answers),
      adapter: input.turn.adapter,
      promptVersion: input.turn.promptVersion,
      updatedAt: new Date()
    })
    .where(eq(aiDiscoverySessions.id, input.sessionId))
    .returning();

  return { status: 'ok' as const, session: updated };
}

export async function generateAndStoreBlueprint<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    sessionId: string;
    userId: string;
    generated: BlueprintGenerationDraft;
    usageRecords?: AiUsageRecordInput[];
  }
) {
  const loaded = await getDiscoverySessionForUser(db, input);
  if (loaded.status !== 'ok') {
    return loaded;
  }

  await persistUsageRecords(db, input.usageRecords);

  const [versionRow] = await db
    .select({ value: max(aiBlueprintVersions.versionNumber) })
    .from(aiBlueprintVersions)
    .where(eq(aiBlueprintVersions.discoverySessionId, input.sessionId));
  const nextVersion = Number(versionRow?.value ?? 0) + 1;

  const [stored] = await db.insert(aiBlueprintVersions).values({
    discoverySessionId: input.sessionId,
    versionNumber: nextVersion,
    blueprintJson: JSON.stringify(input.generated.blueprint),
    adapter: input.generated.adapter,
    promptVersion: input.generated.promptVersion,
    createdByUserId: input.userId
  }).returning();

  await db
    .update(aiDiscoverySessions)
    .set({
      stage: input.generated.blueprint.completeness.stage,
      completenessScore: input.generated.blueprint.completeness.score,
      updatedAt: new Date()
    })
    .where(eq(aiDiscoverySessions.id, input.sessionId));

  return {
    status: 'ok' as const,
    blueprint: input.generated.blueprint,
    version: stored,
    adapter: input.generated.adapter,
    fallbackReason: input.generated.fallbackReason ?? null,
    promptVersion: input.generated.promptVersion
  };
}

export async function getLatestBlueprintForSession<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { sessionId: string; userId: string }
) {
  const loaded = await getDiscoverySessionForUser(db, input);
  if (loaded.status !== 'ok') {
    return loaded;
  }
  const [row] = await db
    .select()
    .from(aiBlueprintVersions)
    .where(eq(aiBlueprintVersions.discoverySessionId, input.sessionId))
    .orderBy(desc(aiBlueprintVersions.versionNumber))
    .limit(1);
  if (!row) {
    return { status: 'not_found' as const };
  }
  return { status: 'ok' as const, session: loaded.session, version: row, blueprintJson: row.blueprintJson };
}

async function storeBuyerBlueprintRevision<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    sessionId: string;
    userId: string;
    blueprint: BusinessBlueprint;
    promptVersion: string;
  }
) {
  const [versionRow] = await db
    .select({ value: max(aiBlueprintVersions.versionNumber) })
    .from(aiBlueprintVersions)
    .where(eq(aiBlueprintVersions.discoverySessionId, input.sessionId));
  const nextVersion = Number(versionRow?.value ?? 0) + 1;

  const [stored] = await db.insert(aiBlueprintVersions).values({
    discoverySessionId: input.sessionId,
    versionNumber: nextVersion,
    blueprintJson: JSON.stringify(input.blueprint),
    adapter: 'deterministic_dev',
    promptVersion: input.promptVersion,
    createdByUserId: input.userId
  }).returning();

  await db
    .update(aiDiscoverySessions)
    .set({
      stage: input.blueprint.completeness.stage,
      completenessScore: input.blueprint.completeness.score,
      updatedAt: new Date()
    })
    .where(eq(aiDiscoverySessions.id, input.sessionId));

  return { status: 'ok' as const, blueprint: input.blueprint, version: stored };
}

/**
 * Persist buyer accept/reject/priority edits as a new blueprint version (audit trail).
 */
export async function reviseBuyerBlueprintRequirements<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    sessionId: string;
    userId: string;
    decisions: BlueprintRequirementDecisionInput[];
  }
) {
  const latest = await getLatestBlueprintForSession(db, input);
  if (latest.status !== 'ok') {
    return latest;
  }
  if (latest.session.stage === 'APPROVED_BY_BUYER' || latest.session.stage === 'SUBMITTED_FOR_OPERATIONS_REVIEW') {
    return { status: 'already_approved' as const };
  }

  const parsed = businessBlueprintSchema.safeParse(JSON.parse(latest.blueprintJson));
  if (!parsed.success) {
    return { status: 'invalid' as const };
  }

  const revised = applyBlueprintRequirementDecisions(parsed.data, input.decisions);
  return storeBuyerBlueprintRevision(db, {
    sessionId: input.sessionId,
    userId: input.userId,
    blueprint: revised,
    promptVersion: 'business-blueprint.buyer-revise.v1'
  });
}

/**
 * Persist buyer overview/context/offer edits as a new blueprint version.
 */
export async function reviseBuyerBlueprintOverview<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    sessionId: string;
    userId: string;
    edits: BlueprintOverviewEditInput;
  }
) {
  const latest = await getLatestBlueprintForSession(db, input);
  if (latest.status !== 'ok') {
    return latest;
  }
  if (latest.session.stage === 'APPROVED_BY_BUYER' || latest.session.stage === 'SUBMITTED_FOR_OPERATIONS_REVIEW') {
    return { status: 'already_approved' as const };
  }

  const parsed = businessBlueprintSchema.safeParse(JSON.parse(latest.blueprintJson));
  if (!parsed.success) {
    return { status: 'invalid' as const };
  }

  const revised = applyBlueprintOverviewEdits(parsed.data, input.edits);
  return storeBuyerBlueprintRevision(db, {
    sessionId: input.sessionId,
    userId: input.userId,
    blueprint: revised,
    promptVersion: 'business-blueprint.buyer-overview.v1'
  });
}

/**
 * Buyer approval: drop rejected needs, set stage APPROVED_BY_BUYER, store new version.
 */
export async function approveBuyerBlueprint<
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
  if (latest.session.stage === 'APPROVED_BY_BUYER' || latest.session.stage === 'SUBMITTED_FOR_OPERATIONS_REVIEW') {
    return { status: 'already_approved' as const, session: latest.session };
  }

  const parsed = businessBlueprintSchema.safeParse(JSON.parse(latest.blueprintJson));
  if (!parsed.success) {
    return { status: 'invalid' as const };
  }

  const approved = approveBusinessBlueprint(parsed.data);
  if (approved.status === 'pending_required') {
    return {
      status: 'pending_required' as const,
      pendingRequiredIds: approved.pendingRequiredIds
    };
  }

  return storeBuyerBlueprintRevision(db, {
    sessionId: input.sessionId,
    userId: input.userId,
    blueprint: approved.blueprint,
    promptVersion: 'business-blueprint.buyer-approve.v1'
  });
}
