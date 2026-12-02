import { and, desc, eq, max } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { runAiWorkflow } from '@blinkera/ai/orchestrator';
import type { AiUsageRecorder } from '@blinkera/ai/usage';
import { discoveryAnswerSchema, type DiscoveryAnswer } from '@blinkera/domain/business-discovery';
import { aiBlueprintVersions, aiDiscoverySessions, aiUsageRecords } from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

function createDbAiUsageRecorder<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(db: Database<TQueryResult, TFullSchema, TSchema>): AiUsageRecorder {
  return {
    async record(entry) {
      await db.insert(aiUsageRecords).values({
        provider: entry.provider,
        model: entry.model,
        promptVersion: entry.promptVersion,
        requestType: entry.requestType,
        inputTokens: entry.inputTokens,
        outputTokens: entry.outputTokens,
        estimatedCostUsd: entry.estimatedCostUsd,
        durationMs: entry.durationMs,
        success: entry.success,
        errorCode: entry.errorCode,
        organizationId: entry.organizationId,
        projectId: entry.projectId,
        createdAt: entry.createdAt
      });
    }
  };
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
  }
) {
  const idea = input.ideaText.trim().slice(0, 2000);
  const turn = await runAiWorkflow('business_discovery_turn', {
    idea,
    answers: []
  }, {
    organizationId: input.organizationId ?? null,
    usage: createDbAiUsageRecorder(db)
  });

  const [session] = await db.insert(aiDiscoverySessions).values({
    userId: input.userId,
    organizationId: input.organizationId ?? null,
    locale: input.locale.slice(0, 8) || 'en',
    ideaText: idea,
    stage: turn.completeness.stage,
    completenessScore: turn.completeness.score,
    answersJson: JSON.stringify(turn.answers),
    adapter: turn.adapter,
    promptVersion: turn.promptVersion
  }).returning();

  if (!session) {
    throw new Error('Failed to create discovery session.');
  }

  return { status: 'created' as const, session, turn };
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

export async function advanceDiscoverySession<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    sessionId: string;
    userId: string;
    latestAnswer: {
      questionId: string;
      question: string;
      dimension: string;
      answer: string;
      skipped?: boolean;
    };
  }
) {
  const loaded = await getDiscoverySessionForUser(db, {
    sessionId: input.sessionId,
    userId: input.userId
  });
  if (loaded.status !== 'ok') {
    return loaded;
  }

  const turn = await runAiWorkflow('business_discovery_turn', {
    idea: loaded.session.ideaText,
    answers: loaded.answers,
    latestAnswer: input.latestAnswer
  }, {
    organizationId: loaded.session.organizationId,
    usage: createDbAiUsageRecorder(db)
  });

  const [updated] = await db
    .update(aiDiscoverySessions)
    .set({
      stage: turn.completeness.stage,
      completenessScore: turn.completeness.score,
      answersJson: JSON.stringify(turn.answers),
      adapter: turn.adapter,
      promptVersion: turn.promptVersion,
      updatedAt: new Date()
    })
    .where(eq(aiDiscoverySessions.id, input.sessionId))
    .returning();

  return { status: 'ok' as const, session: updated, turn };
}

export async function generateAndStoreBlueprint<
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

  const generated = await runAiWorkflow('business_blueprint_generate', {
    idea: loaded.session.ideaText,
    answers: loaded.answers
  }, {
    organizationId: loaded.session.organizationId,
    usage: createDbAiUsageRecorder(db)
  });

  const [versionRow] = await db
    .select({ value: max(aiBlueprintVersions.versionNumber) })
    .from(aiBlueprintVersions)
    .where(eq(aiBlueprintVersions.discoverySessionId, input.sessionId));
  const nextVersion = Number(versionRow?.value ?? 0) + 1;

  const [stored] = await db.insert(aiBlueprintVersions).values({
    discoverySessionId: input.sessionId,
    versionNumber: nextVersion,
    blueprintJson: JSON.stringify(generated.blueprint),
    adapter: generated.adapter,
    promptVersion: generated.promptVersion,
    createdByUserId: input.userId
  }).returning();

  await db
    .update(aiDiscoverySessions)
    .set({
      stage: generated.blueprint.completeness.stage,
      completenessScore: generated.blueprint.completeness.score,
      updatedAt: new Date()
    })
    .where(eq(aiDiscoverySessions.id, input.sessionId));

  return {
    status: 'ok' as const,
    blueprint: generated.blueprint,
    version: stored,
    adapter: generated.adapter,
    fallbackReason: generated.fallbackReason,
    promptVersion: generated.promptVersion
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
