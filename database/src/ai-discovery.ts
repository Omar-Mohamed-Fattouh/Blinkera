import { and, asc, desc, eq, max, sql } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { discoveryAnswerSchema, type DiscoveryAnswer } from '@blinkera/domain/business-discovery';
import {
  applyBriefFieldAction,
  applyBriefPatches,
  bootstrapLiveBriefFromLegacySession,
  calculateDiscoveryMetrics,
  createEmptyLiveBusinessBrief,
  deriveBriefRequirements,
  isValidBriefFieldPath,
  liveBriefToDiscoveryAnswers,
  liveBusinessBriefSchema,
  readBriefField,
  type BriefMutationAction,
  type BriefSectionKey,
  type LiveBusinessBrief
} from '@blinkera/domain/conversational-discovery';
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
import {
  aiBlueprintVersions,
  aiDiscoveryDocuments,
  aiDiscoveryMessages,
  aiDiscoverySessions,
  aiUsageRecords
} from './schema';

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
  const limit = Math.min(Math.max(input.limit ?? 20, 1), 50);
  const rows = await db
    .select({
      id: aiDiscoverySessions.id,
      ideaText: aiDiscoverySessions.ideaText,
      stage: aiDiscoverySessions.stage,
      completenessScore: aiDiscoverySessions.completenessScore,
      briefJson: aiDiscoverySessions.briefJson,
      projectId: aiDiscoverySessions.projectId,
      updatedAt: aiDiscoverySessions.updatedAt,
      createdAt: aiDiscoverySessions.createdAt
    })
    .from(aiDiscoverySessions)
    .where(eq(aiDiscoverySessions.userId, input.userId))
    .orderBy(desc(aiDiscoverySessions.updatedAt))
    .limit(limit);
  return { status: 'ok' as const, sessions: rows };
}

export async function deleteDiscoverySessionForUser<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { sessionId: string; userId: string }
) {
  const [existing] = await db
    .select({
      id: aiDiscoverySessions.id,
      projectId: aiDiscoverySessions.projectId
    })
    .from(aiDiscoverySessions)
    .where(and(eq(aiDiscoverySessions.id, input.sessionId), eq(aiDiscoverySessions.userId, input.userId)))
    .limit(1);

  if (!existing) {
    return { status: 'not_found' as const };
  }
  if (existing.projectId) {
    return { status: 'linked_to_project' as const };
  }

  await db
    .delete(aiDiscoverySessions)
    .where(and(eq(aiDiscoverySessions.id, input.sessionId), eq(aiDiscoverySessions.userId, input.userId)));

  return { status: 'ok' as const };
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

function parseLiveBrief(
  raw: string | null | undefined,
  fallback: { ideaText: string; answers: DiscoveryAnswer[] }
): LiveBusinessBrief {
  if (raw) {
    try {
      const parsed = liveBusinessBriefSchema.safeParse(JSON.parse(raw));
      if (parsed.success) {
        return parsed.data;
      }
    } catch {
      // Fall through to legacy bootstrap.
    }
  }
  return bootstrapLiveBriefFromLegacySession(fallback);
}

export type PersistedDiscoveryMessage = {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  metadata: Record<string, unknown>;
  attachmentId: string | null;
  adapter: string | null;
  promptVersion: string | null;
  createdAt: Date;
};

function parseMessageMetadata(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export async function createConversationalDiscoverySession<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    organizationId?: string | null;
    locale: string;
    ideaText?: string;
    initialBrief?: LiveBusinessBrief;
    initialMessages: Array<{
      role: 'user' | 'assistant' | 'system';
      content: string;
      metadata?: Record<string, unknown>;
      adapter?: string | null;
      promptVersion?: string | null;
    }>;
    adapter: 'deterministic_dev' | 'openai' | 'gemini';
    promptVersion: string;
    usageRecords?: AiUsageRecordInput[];
  }
) {
  await persistUsageRecords(db, input.usageRecords);
  const brief = input.initialBrief ?? createEmptyLiveBusinessBrief(input.ideaText ?? '');
  const metrics = calculateDiscoveryMetrics(brief);
  const answers = liveBriefToDiscoveryAnswers(brief);
  const idea = (input.ideaText ?? brief.overview.objective.value ?? brief.title ?? '').trim().slice(0, 2000);

  const [session] = await db.insert(aiDiscoverySessions).values({
    userId: input.userId,
    organizationId: input.organizationId ?? null,
    locale: input.locale.slice(0, 8) || 'en',
    ideaText: idea,
    stage: metrics.stage,
    completenessScore: metrics.informationCompleteness,
    answersJson: JSON.stringify(answers),
    briefJson: JSON.stringify(brief),
    adapter: input.adapter,
    promptVersion: input.promptVersion
  }).returning();

  if (!session) {
    throw new Error('Failed to create conversational discovery session.');
  }

  if (input.initialMessages.length > 0) {
    await db.insert(aiDiscoveryMessages).values(
      input.initialMessages.map((msg) => ({
        sessionId: session.id,
        role: msg.role,
        content: msg.content,
        metadataJson: JSON.stringify(msg.metadata ?? {}),
        adapter: msg.adapter ?? null,
        promptVersion: msg.promptVersion ?? null
      }))
    );
  }

  return { status: 'created' as const, session, brief, metrics };
}

export async function getConversationalDiscoverySession<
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

  const brief = parseLiveBrief(loaded.session.briefJson, {
    ideaText: loaded.session.ideaText,
    answers: loaded.answers
  });

  const messageRows = await db
    .select()
    .from(aiDiscoveryMessages)
    .where(eq(aiDiscoveryMessages.sessionId, input.sessionId))
    .orderBy(asc(aiDiscoveryMessages.createdAt));

  const messages: PersistedDiscoveryMessage[] = messageRows.map((row) => ({
    id: row.id,
    role: row.role === 'user' || row.role === 'assistant' || row.role === 'system' ? row.role : 'assistant',
    content: row.content,
    metadata: parseMessageMetadata(row.metadataJson),
    attachmentId: row.attachmentId ?? null,
    adapter: row.adapter ?? null,
    promptVersion: row.promptVersion ?? null,
    createdAt: row.createdAt
  }));

  const documents = await db
    .select()
    .from(aiDiscoveryDocuments)
    .where(eq(aiDiscoveryDocuments.sessionId, input.sessionId))
    .orderBy(desc(aiDiscoveryDocuments.createdAt));

  const metrics = calculateDiscoveryMetrics(brief, { documentCount: documents.length });

  return {
    status: 'ok' as const,
    session: loaded.session,
    brief,
    metrics,
    messages,
    documents
  };
}

export async function appendConversationalDiscoveryTurn<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    sessionId: string;
    userId: string;
    userMessage: {
      content: string;
      attachmentId?: string | null;
      metadata?: Record<string, unknown>;
    };
    assistantMessage: {
      content: string;
      metadata?: Record<string, unknown>;
      adapter: 'deterministic_dev' | 'openai' | 'gemini';
      promptVersion: string;
    };
    brief: LiveBusinessBrief;
    usageRecords?: AiUsageRecordInput[];
    /** Optional optimistic-concurrency timestamp captured when the session was read. */
    expectedUpdatedAt?: Date | string;
  }
) {
  const loaded = await getDiscoverySessionForUser(db, {
    sessionId: input.sessionId,
    userId: input.userId
  });
  if (loaded.status !== 'ok') {
    return loaded;
  }

  const metrics = calculateDiscoveryMetrics(input.brief);
  const answers = liveBriefToDiscoveryAnswers(input.brief);
  const nextIdeaText = loaded.session.ideaText.trim()
    ? loaded.session.ideaText
    : (input.brief.overview.objective.value || input.userMessage.content).slice(0, 2000);

  const expectedTs = input.expectedUpdatedAt
    ? (input.expectedUpdatedAt instanceof Date ? input.expectedUpdatedAt : new Date(input.expectedUpdatedAt))
    : null;

  const whereClause = expectedTs && Number.isFinite(expectedTs.getTime())
    ? and(
        eq(aiDiscoverySessions.id, input.sessionId),
        eq(aiDiscoverySessions.userId, input.userId),
        sql`date_trunc('milliseconds', ${aiDiscoverySessions.updatedAt}) = date_trunc('milliseconds', ${expectedTs.toISOString()}::timestamptz)`
      )
    : and(
        eq(aiDiscoverySessions.id, input.sessionId),
        eq(aiDiscoverySessions.userId, input.userId)
      );

  const txResult = await db.transaction(async (tx) => {
    const [updatedSession] = await tx
      .update(aiDiscoverySessions)
      .set({
        ideaText: nextIdeaText,
        stage: metrics.stage,
        completenessScore: metrics.informationCompleteness,
        answersJson: JSON.stringify(answers),
        briefJson: JSON.stringify(input.brief),
        adapter: input.assistantMessage.adapter,
        promptVersion: input.assistantMessage.promptVersion,
        updatedAt: new Date()
      })
      .where(whereClause)
      .returning();

    if (!updatedSession) {
      return { status: 'conflict' as const };
    }

    const [savedUserMsg] = await tx.insert(aiDiscoveryMessages).values({
      sessionId: input.sessionId,
      role: 'user',
      content: input.userMessage.content,
      metadataJson: JSON.stringify(input.userMessage.metadata ?? {}),
      attachmentId: input.userMessage.attachmentId ?? null
    }).returning();

    const [savedAssistantMsg] = await tx.insert(aiDiscoveryMessages).values({
      sessionId: input.sessionId,
      role: 'assistant',
      content: input.assistantMessage.content,
      metadataJson: JSON.stringify(input.assistantMessage.metadata ?? {}),
      adapter: input.assistantMessage.adapter,
      promptVersion: input.assistantMessage.promptVersion
    }).returning();

    return {
      status: 'ok' as const,
      session: updatedSession,
      userMessage: savedUserMsg,
      assistantMessage: savedAssistantMsg
    };
  });

  if (txResult.status !== 'ok') {
    return txResult;
  }

  await persistUsageRecords(db, input.usageRecords);

  return {
    status: 'ok' as const,
    session: txResult.session,
    brief: input.brief,
    metrics,
    userMessage: txResult.userMessage,
    assistantMessage: txResult.assistantMessage
  };
}

export async function updateDiscoveryBriefField<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    sessionId: string;
    userId: string;
    section: string;
    field: string;
    value?: string;
    action: 'edit' | 'confirm';
  }
) {
  if (!isValidBriefFieldPath(input.section, input.field)) {
    return { status: 'invalid' as const, reason: 'Unknown brief field.' };
  }
  const loaded = await getConversationalDiscoverySession(db, {
    sessionId: input.sessionId,
    userId: input.userId
  });
  if (loaded.status !== 'ok') {
    return loaded;
  }

  const sectionKey = input.section as BriefSectionKey;
  const existing = readBriefField(loaded.brief, sectionKey, input.field);
  const nextValue = (input.action === 'confirm' && (!input.value || !input.value.trim())
    ? existing?.value ?? ''
    : input.value ?? ''
  ).trim();

  if (!nextValue) {
    return { status: 'invalid' as const, reason: 'Value cannot be empty when confirming or editing.' };
  }

  const patched = applyBriefPatches(
    loaded.brief,
    [
      {
        section: sectionKey,
        field: input.field,
        value: nextValue,
        status: 'confirmed',
        provenance: 'customer_confirmed',
        confidence: 100
      }
    ],
    { explicitUserEdit: true }
  );

  const nextBrief: LiveBusinessBrief = {
    ...patched.brief,
    requirements: deriveBriefRequirements(patched.brief)
  };
  const metrics = calculateDiscoveryMetrics(nextBrief);
  const answers = liveBriefToDiscoveryAnswers(nextBrief);

  await db.insert(aiDiscoveryMessages).values({
    sessionId: input.sessionId,
    role: 'system',
    content:
      input.action === 'confirm'
        ? `Confirmed ${input.field}: "${nextValue.slice(0, 180)}"`
        : `Updated ${input.field} to: "${nextValue.slice(0, 180)}"`,
    metadataJson: JSON.stringify({
      type: 'brief_field_update',
      section: sectionKey,
      field: input.field,
      action: input.action
    })
  });

  const [updatedSession] = await db
    .update(aiDiscoverySessions)
    .set({
      stage: metrics.stage,
      completenessScore: metrics.informationCompleteness,
      answersJson: JSON.stringify(answers),
      briefJson: JSON.stringify(nextBrief),
      updatedAt: new Date()
    })
    .where(eq(aiDiscoverySessions.id, input.sessionId))
    .returning();

  return {
    status: 'ok' as const,
    session: updatedSession,
    brief: nextBrief,
    metrics
  };
}

/**
 * Supports all Blueprint 2.0 buyer mutations: edit, confirm, reject suggestion,
 * resolve contradiction, and dynamic industry attribute edit/confirm/reject.
 */
export async function mutateDiscoveryBrief<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    sessionId: string;
    userId: string;
    mutation: BriefMutationAction;
    expectedUpdatedAt?: Date | string;
  }
) {
  const loaded = await getConversationalDiscoverySession(db, {
    sessionId: input.sessionId,
    userId: input.userId
  });
  if (loaded.status !== 'ok') {
    return loaded;
  }

  const applied = applyBriefFieldAction(loaded.brief, input.mutation);
  if (applied.status !== 'ok') {
    return applied;
  }

  const nextBrief = applied.brief;
  const metrics = calculateDiscoveryMetrics(nextBrief, { documentCount: loaded.documents.length });
  const answers = liveBriefToDiscoveryAnswers(nextBrief);

  const summaryContent = (() => {
    switch (input.mutation.action) {
      case 'confirm':
        return `Confirmed ${input.mutation.field}.`;
      case 'edit':
        return `Updated ${input.mutation.field} to: "${input.mutation.value.slice(0, 160)}"`;
      case 'reject':
        return `Rejected suggested value for ${input.mutation.field}.`;
      case 'resolve_contradiction':
        return `Resolved conflict (${input.mutation.resolution}).`;
      case 'edit_dynamic':
        return `Updated industry spec ${input.mutation.attributeKey}.`;
      case 'confirm_dynamic':
        return `Confirmed industry spec ${input.mutation.attributeKey}.`;
      case 'reject_dynamic':
        return `Cleared suggested industry spec ${input.mutation.attributeKey}.`;
    }
  })();

  const expectedTs = input.expectedUpdatedAt
    ? (input.expectedUpdatedAt instanceof Date ? input.expectedUpdatedAt : new Date(input.expectedUpdatedAt))
    : loaded.session.updatedAt;

  const updatedSession = await db.transaction(async (tx) => {
    const [sessionRow] = await tx
      .update(aiDiscoverySessions)
      .set({
        stage: metrics.stage,
        completenessScore: metrics.informationCompleteness,
        answersJson: JSON.stringify(answers),
        briefJson: JSON.stringify(nextBrief),
        updatedAt: new Date()
      })
      .where(
        and(
          eq(aiDiscoverySessions.id, input.sessionId),
          sql`date_trunc('milliseconds', ${aiDiscoverySessions.updatedAt}) = date_trunc('milliseconds', ${expectedTs.toISOString()}::timestamptz)`
        )
      )
      .returning();

    if (!sessionRow) {
      return null;
    }

    await tx.insert(aiDiscoveryMessages).values({
      sessionId: input.sessionId,
      role: 'system',
      content: summaryContent,
      metadataJson: JSON.stringify({
        type: 'brief_mutation',
        action: input.mutation.action
      })
    });

    return sessionRow;
  });

  if (!updatedSession) {
    return { status: 'conflict' as const };
  }

  return {
    status: 'ok' as const,
    session: updatedSession,
    brief: nextBrief,
    metrics
  };
}

/**
 * Safely edits the buyer's latest user message (removing the immediately following
 * assistant turn if it is the last message) and persists the regenerated turn.
 */
export async function replaceLatestDiscoveryTurn<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    sessionId: string;
    userId: string;
    targetUserMessageId: string;
    updatedUserContent: string;
    assistantMessage: {
      content: string;
      metadata?: Record<string, unknown>;
      adapter: 'deterministic_dev' | 'openai' | 'gemini';
      promptVersion: string;
    };
    brief: LiveBusinessBrief;
    usageRecords?: AiUsageRecordInput[];
  }
) {
  const loaded = await getConversationalDiscoverySession(db, {
    sessionId: input.sessionId,
    userId: input.userId
  });
  if (loaded.status !== 'ok') {
    return loaded;
  }

  const userMessages = loaded.messages.filter((m) => m.role === 'user');
  const latestUser = userMessages[userMessages.length - 1];
  if (!latestUser || latestUser.id !== input.targetUserMessageId) {
    return { status: 'invalid' as const, reason: 'Only the most recent buyer message can be safely edited.' };
  }

  await persistUsageRecords(db, input.usageRecords);

  await db
    .update(aiDiscoveryMessages)
    .set({
      content: input.updatedUserContent,
      metadataJson: JSON.stringify({ editedAt: new Date().toISOString() })
    })
    .where(eq(aiDiscoveryMessages.id, latestUser.id));

  // If the last persisted message was the assistant reply to that user message, replace it cleanly.
  const lastOverall = loaded.messages[loaded.messages.length - 1];
  if (lastOverall && lastOverall.role === 'assistant' && lastOverall.id !== latestUser.id) {
    await db.delete(aiDiscoveryMessages).where(eq(aiDiscoveryMessages.id, lastOverall.id));
  }

  const [savedAssistantMsg] = await db.insert(aiDiscoveryMessages).values({
    sessionId: input.sessionId,
    role: 'assistant',
    content: input.assistantMessage.content,
    metadataJson: JSON.stringify(input.assistantMessage.metadata ?? {}),
    adapter: input.assistantMessage.adapter,
    promptVersion: input.assistantMessage.promptVersion
  }).returning();

  const metrics = calculateDiscoveryMetrics(input.brief, { documentCount: loaded.documents.length });
  const answers = liveBriefToDiscoveryAnswers(input.brief);

  const [updatedSession] = await db
    .update(aiDiscoverySessions)
    .set({
      stage: metrics.stage,
      completenessScore: metrics.informationCompleteness,
      answersJson: JSON.stringify(answers),
      briefJson: JSON.stringify(input.brief),
      adapter: input.assistantMessage.adapter,
      promptVersion: input.assistantMessage.promptVersion,
      updatedAt: new Date()
    })
    .where(eq(aiDiscoverySessions.id, input.sessionId))
    .returning();

  return {
    status: 'ok' as const,
    session: updatedSession,
    brief: input.brief,
    metrics,
    assistantMessage: savedAssistantMsg
  };
}

export async function linkDiscoverySessionToProject<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { sessionId: string; userId: string; projectId: string }
) {
  const loaded = await getDiscoverySessionForUser(db, {
    sessionId: input.sessionId,
    userId: input.userId
  });
  if (loaded.status !== 'ok') {
    return loaded;
  }
  await db
    .update(aiDiscoverySessions)
    .set({ projectId: input.projectId, updatedAt: new Date() })
    .where(eq(aiDiscoverySessions.id, input.sessionId));
  return { status: 'ok' as const };
}

export async function getDiscoverySessionByProjectId<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { projectId: string; userId: string }
) {
  const [session] = await db
    .select()
    .from(aiDiscoverySessions)
    .where(
      and(
        eq(aiDiscoverySessions.projectId, input.projectId),
        eq(aiDiscoverySessions.userId, input.userId)
      )
    )
    .orderBy(desc(aiDiscoverySessions.updatedAt))
    .limit(1);

  if (!session) {
    return { status: 'not_found' as const };
  }

  let rawJson: unknown = null;
  if (typeof session.briefJson === 'string') {
    try {
      rawJson = JSON.parse(session.briefJson);
    } catch {
      rawJson = null;
    }
  } else {
    rawJson = session.briefJson;
  }

  const parsed = liveBusinessBriefSchema.safeParse(rawJson);
  const brief = parsed.success ? parsed.data : createEmptyLiveBusinessBrief(session.ideaText);
  const metrics = calculateDiscoveryMetrics(brief);

  const [blueprint] = await db
    .select({ id: aiBlueprintVersions.id })
    .from(aiBlueprintVersions)
    .where(eq(aiBlueprintVersions.discoverySessionId, session.id))
    .orderBy(desc(aiBlueprintVersions.versionNumber))
    .limit(1);

  return {
    status: 'ok' as const,
    session,
    brief,
    metrics,
    hasBlueprint: Boolean(blueprint)
  };
}
