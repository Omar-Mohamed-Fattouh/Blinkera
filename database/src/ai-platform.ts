import { createHash } from 'node:crypto';
import { and, desc, eq, sql } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { roleAllows } from '@blinkera/domain/authorization';
import { authorizeOrganizationAction, authorizePlatformAction } from './access';
import {
  aiDiscoveryDocuments,
  aiDiscoverySessions,
  aiEmbeddings,
  aiMemoryItems,
  aiResearchSources,
  aiRuns,
  aiUserFeedback,
  member,
  opportunities,
  opportunityMatches,
  organization,
  projects,
  proposals,
  proposalShortlists,
  providerOpportunityRequirements
} from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

/** Embedding payload produced by @blinkera/ai before persistence. */
export type EmbeddingDraft = {
  adapter: string;
  model: string;
  vector: number[];
  dimensions: number;
  contentHash: string;
  estimatedCostUsd?: string | null;
};

/** Research payload produced by @blinkera/ai before persistence. */
export type ResearchDraft = {
  adapter: string;
  summary: string;
  estimatedCostUsd?: string | null;
  sources: Array<{
    title: string;
    url: string;
    snippet: string;
    reliability: string;
  }>;
};

/** Document extraction payload produced by @blinkera/ai before persistence. */
export type DocumentExtractionDraft = {
  adapter: string;
  extractedText: string;
  reviewStatus: string;
};

/** AI run executors live in worker/web — database only persists results. */
export type AiRunHandlers = {
  runEmbedding: (input: {
    text: string;
    ownerKind: string;
    ownerId: string;
    organizationId: string | null;
    projectId: string | null;
  }) => Promise<EmbeddingDraft>;
  runResearch: (input: {
    query: string;
    contextHints: string[];
    organizationId: string | null;
    projectId: string | null;
  }) => Promise<ResearchDraft>;
};

function parseVector(json: string): number[] {
  try {
    const parsed: unknown = JSON.parse(json);
    return Array.isArray(parsed)
      ? parsed.filter((value): value is number => typeof value === 'number')
      : [];
  } catch {
    return [];
  }
}

function cosineSimilarity(a: number[], b: number[]): number {
  const length = Math.min(a.length, b.length);
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < length; i += 1) {
    dot += a[i]! * b[i]!;
    normA += a[i]! * a[i]!;
    normB += b[i]! * b[i]!;
  }
  if (normA === 0 || normB === 0) {
    return 0;
  }
  return Number((dot / (Math.sqrt(normA) * Math.sqrt(normB))).toFixed(6));
}

export async function upsertAiEmbedding<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    ownerKind: string;
    ownerId: string;
    embedding: EmbeddingDraft;
  }
) {
  const embedded = input.embedding;
  const existing = await db
    .select({ id: aiEmbeddings.id })
    .from(aiEmbeddings)
    .where(and(
      eq(aiEmbeddings.ownerKind, input.ownerKind),
      eq(aiEmbeddings.ownerId, input.ownerId),
      eq(aiEmbeddings.model, embedded.model)
    ))
    .limit(1);

  if (existing[0]) {
    await db
      .update(aiEmbeddings)
      .set({
        adapter: embedded.adapter,
        dimensions: embedded.dimensions,
        vectorJson: JSON.stringify(embedded.vector),
        contentHash: embedded.contentHash,
        updatedAt: new Date()
      })
      .where(eq(aiEmbeddings.id, existing[0].id));
    return { status: 'ok' as const, id: existing[0].id, embedding: embedded };
  }

  const [inserted] = await db
    .insert(aiEmbeddings)
    .values({
      ownerKind: input.ownerKind,
      ownerId: input.ownerId,
      model: embedded.model,
      adapter: embedded.adapter,
      dimensions: embedded.dimensions,
      vectorJson: JSON.stringify(embedded.vector),
      contentHash: embedded.contentHash
    })
    .returning({ id: aiEmbeddings.id });

  return { status: 'ok' as const, id: inserted!.id, embedding: embedded };
}

export async function getEmbeddingSimilarity<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  left: { ownerKind: string; ownerId: string },
  right: { ownerKind: string; ownerId: string }
): Promise<number | null> {
  const [leftRow] = await db
    .select({ vectorJson: aiEmbeddings.vectorJson, model: aiEmbeddings.model })
    .from(aiEmbeddings)
    .where(and(eq(aiEmbeddings.ownerKind, left.ownerKind), eq(aiEmbeddings.ownerId, left.ownerId)))
    .limit(1);
  const [rightRow] = await db
    .select({ vectorJson: aiEmbeddings.vectorJson, model: aiEmbeddings.model })
    .from(aiEmbeddings)
    .where(and(eq(aiEmbeddings.ownerKind, right.ownerKind), eq(aiEmbeddings.ownerId, right.ownerId)))
    .limit(1);
  if (!leftRow || !rightRow || leftRow.model !== rightRow.model) {
    return null;
  }
  return cosineSimilarity(parseVector(leftRow.vectorJson), parseVector(rightRow.vectorJson));
}

export async function upsertAiMemoryItem<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    scopeKind: string;
    scopeId: string;
    key: string;
    value: unknown;
    source?: string;
    organizationId?: string | null;
    projectId?: string | null;
  }
) {
  const existing = await db
    .select({ id: aiMemoryItems.id, version: aiMemoryItems.version })
    .from(aiMemoryItems)
    .where(and(
      eq(aiMemoryItems.scopeKind, input.scopeKind),
      eq(aiMemoryItems.scopeId, input.scopeId),
      eq(aiMemoryItems.key, input.key)
    ))
    .limit(1);

  const valueJson = JSON.stringify(input.value);
  if (existing[0]) {
    await db
      .update(aiMemoryItems)
      .set({
        valueJson,
        source: input.source ?? 'customer_confirmed',
        version: existing[0].version + 1,
        updatedAt: new Date(),
        userId: input.userId,
        organizationId: input.organizationId ?? null,
        projectId: input.projectId ?? null
      })
      .where(eq(aiMemoryItems.id, existing[0].id));
    return { status: 'ok' as const, id: existing[0].id };
  }

  const [inserted] = await db
    .insert(aiMemoryItems)
    .values({
      scopeKind: input.scopeKind,
      scopeId: input.scopeId,
      key: input.key,
      valueJson,
      source: input.source ?? 'customer_confirmed',
      userId: input.userId,
      organizationId: input.organizationId ?? null,
      projectId: input.projectId ?? null
    })
    .returning({ id: aiMemoryItems.id });
  return { status: 'ok' as const, id: inserted!.id };
}

export async function listAiMemoryItems<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { scopeKind: string; scopeId: string }
) {
  const rows = await db
    .select()
    .from(aiMemoryItems)
    .where(and(eq(aiMemoryItems.scopeKind, input.scopeKind), eq(aiMemoryItems.scopeId, input.scopeId)))
    .orderBy(desc(aiMemoryItems.updatedAt));
  // Opportunity drafts are private to each provider; legacy shared drafts remain quarantined.
  const items = input.scopeKind === 'opportunity'
    ? rows.filter((row) => !row.key.startsWith('proposal_draft_'))
    : rows;
  return { status: 'ok' as const, items };
}

type ProviderDraftAccess = {
  userId: string;
  organizationId: string;
  opportunityId: string;
};

function providerDraftKey(organizationId: string): string {
  return `proposal_draft_org_v2:${createHash('sha256').update(organizationId).digest('hex')}`;
}

async function authorizeProviderDraft<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(db: Database<TQueryResult, TFullSchema, TSchema>, input: ProviderDraftAccess): Promise<boolean> {
  if (!isUuid(input.opportunityId)) return false;
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'opportunity:respond',
    expectedKind: 'provider'
  });
  if (!membership) return false;
  const [match] = await db
    .select({ status: opportunityMatches.status })
    .from(opportunityMatches)
    .innerJoin(opportunities, eq(opportunities.id, opportunityMatches.opportunityId))
    .where(and(
      eq(opportunityMatches.opportunityId, input.opportunityId),
      eq(opportunityMatches.providerOrganizationId, input.organizationId),
      eq(opportunities.status, 'published')
    ))
    .limit(1);
  return Boolean(match && match.status !== 'withdrawn');
}

async function readDisclosedBudget<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(db: Database<TQueryResult, TFullSchema, TSchema>, opportunityId: string): Promise<string> {
  const [row] = await db
    .select({
      budgetVisible: providerOpportunityRequirements.budgetVisible,
      budgetMin: providerOpportunityRequirements.budgetMin,
      budgetMax: providerOpportunityRequirements.budgetMax,
      currency: providerOpportunityRequirements.currency
    })
    .from(providerOpportunityRequirements)
    .where(eq(providerOpportunityRequirements.opportunityId, opportunityId))
    .limit(1);
  if (!row || row.budgetVisible !== true) return '';
  const range = [row.budgetMin, row.budgetMax]
    .filter((value): value is string => value !== null)
    .filter((value, index, all) => all.indexOf(value) === index);
  return range.length ? `${range.join(' – ')} ${row.currency}`.trim() : '';
}

export async function getProviderProposalDraftContext<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(db: Database<TQueryResult, TFullSchema, TSchema>, input: ProviderDraftAccess) {
  if (!(await authorizeProviderDraft(db, input))) {
    return { status: 'forbidden' as const };
  }
  const disclosedBudget = await readDisclosedBudget(db, input.opportunityId);
  const [draft] = await db
    .select()
    .from(aiMemoryItems)
    .where(and(
      eq(aiMemoryItems.scopeKind, 'opportunity'),
      eq(aiMemoryItems.scopeId, input.opportunityId),
      eq(aiMemoryItems.organizationId, input.organizationId),
      eq(aiMemoryItems.key, providerDraftKey(input.organizationId))
    ))
    .orderBy(desc(aiMemoryItems.updatedAt))
    .limit(1);

  let visibleDraft: typeof aiMemoryItems.$inferSelect | null = draft ?? null;
  if (draft) {
    try {
      const value: unknown = JSON.parse(draft.valueJson);
      const snapshot = value && typeof value === 'object' && 'disclosedBudgetSnapshot' in value
        ? (value as { disclosedBudgetSnapshot: unknown }).disclosedBudgetSnapshot
        : undefined;
      // Hide drafts containing budget information that is no longer disclosed as generated.
      if (typeof snapshot !== 'string' || (snapshot !== '' && snapshot !== disclosedBudget)) {
        visibleDraft = null;
      }
    } catch {
      visibleDraft = null;
    }
  }
  return { status: 'ok' as const, disclosedBudget, draft: visibleDraft };
}

export async function saveProviderProposalDraft<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: ProviderDraftAccess & { draft: Record<string, unknown>; disclosedBudget: string }
) {
  return db.transaction(async (transaction) => {
    if (!(await authorizeProviderDraft(transaction, input))) {
      return { status: 'forbidden' as const };
    }
    const key = providerDraftKey(input.organizationId);
    await transaction.execute(sql`select pg_advisory_xact_lock(hashtext(${`provider-draft:${input.opportunityId}:${key}`}))`);
    const currentBudget = await readDisclosedBudget(transaction, input.opportunityId);
    if (input.disclosedBudget !== '' && input.disclosedBudget !== currentBudget) {
      return { status: 'forbidden' as const };
    }
    const saved = await upsertAiMemoryItem(transaction, {
      userId: input.userId,
      scopeKind: 'opportunity',
      scopeId: input.opportunityId,
      key,
      value: { ...input.draft, disclosedBudgetSnapshot: input.disclosedBudget },
      source: 'ai_inferred',
      organizationId: input.organizationId
    });
    return saved;
  });
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export async function recordAiUserFeedback<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    organizationId?: string | null;
    targetKind: string;
    targetId: string;
    rating?: number | null;
    helpful?: boolean | null;
    comment?: string;
  }
) {
  const comment = input.comment ?? '';
  if (
    !isUuid(input.targetId)
    || comment.length > 1000
    || (input.rating != null && (!Number.isInteger(input.rating) || input.rating < 1 || input.rating > 5))
  ) {
    return { status: 'invalid' as const };
  }

  let membership: { role: string; kind: string } | undefined;
  if (input.organizationId) {
    [membership] = await db
      .select({ role: member.role, kind: organization.kind })
      .from(member)
      .innerJoin(organization, eq(organization.id, member.organizationId))
      .where(and(eq(member.userId, input.userId), eq(member.organizationId, input.organizationId)))
      .limit(1);
    if (!membership) {
      return { status: 'forbidden' as const };
    }
  }

  const customerOrg = membership?.kind === 'customer' && roleAllows(membership.role, 'project:read')
    ? input.organizationId ?? null
    : null;
  const providerOrg = membership?.kind === 'provider' && roleAllows(membership.role, 'opportunity:respond')
    ? input.organizationId ?? null
    : null;
  let allowed = false;

  switch (input.targetKind) {
    case 'buyer_recommendation': {
      if (customerOrg) {
        const [row] = await db
          .select({ id: proposals.id })
          .from(proposalShortlists)
          .innerJoin(proposals, eq(proposals.id, proposalShortlists.proposalId))
          .innerJoin(opportunities, eq(opportunities.id, proposals.opportunityId))
          .innerJoin(projects, eq(projects.id, opportunities.projectId))
          .where(and(
            eq(proposals.id, input.targetId),
            eq(projects.organizationId, customerOrg),
            eq(proposals.status, 'shortlisted')
          ))
          .limit(1);
        allowed = Boolean(row);
      }
      break;
    }
    case 'discovery_turn':
    case 'discovery_session': {
      const [row] = await db
        .select({ id: aiDiscoverySessions.id })
        .from(aiDiscoverySessions)
        .where(and(eq(aiDiscoverySessions.id, input.targetId), eq(aiDiscoverySessions.userId, input.userId)))
        .limit(1);
      allowed = Boolean(row);
      break;
    }
    case 'project': {
      if (customerOrg) {
        const [row] = await db.select({ id: projects.id }).from(projects)
          .where(and(eq(projects.id, input.targetId), eq(projects.organizationId, customerOrg))).limit(1);
        allowed = Boolean(row);
      }
      break;
    }
    case 'opportunity': {
      if (providerOrg) {
        allowed = await authorizeProviderDraft(db, {
          userId: input.userId,
          organizationId: providerOrg,
          opportunityId: input.targetId
        });
      } else if (customerOrg) {
        const [row] = await db.select({ id: opportunities.id }).from(opportunities)
          .innerJoin(projects, eq(projects.id, opportunities.projectId))
          .where(and(eq(opportunities.id, input.targetId), eq(projects.organizationId, customerOrg))).limit(1);
        allowed = Boolean(row);
      }
      break;
    }
    case 'ai_run': {
      const [row] = await db.select({ organizationId: aiRuns.organizationId, id: aiRuns.id }).from(aiRuns)
        .where(and(eq(aiRuns.id, input.targetId), eq(aiRuns.userId, input.userId))).limit(1);
      allowed = Boolean(row && (!row.organizationId || row.organizationId === input.organizationId));
      break;
    }
    case 'research_source': {
      const [row] = await db.select({ id: aiResearchSources.id }).from(aiResearchSources)
        .where(and(eq(aiResearchSources.id, input.targetId), eq(aiResearchSources.createdByUserId, input.userId))).limit(1);
      allowed = Boolean(row);
      break;
    }
    default:
      return { status: 'invalid' as const };
  }
  if (!allowed) {
    return { status: 'forbidden' as const };
  }

  const [inserted] = await db
    .insert(aiUserFeedback)
    .values({
      userId: input.userId,
      organizationId: input.organizationId ?? null,
      targetKind: input.targetKind,
      targetId: input.targetId,
      rating: input.rating ?? null,
      helpful: input.helpful ?? null,
      comment
    })
    .returning({ id: aiUserFeedback.id });
  return { status: 'ok' as const, id: inserted!.id };
}

export const MAX_RESEARCH_QUERY_LENGTH = 500;

export async function authorizeDiscoveryResearch<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; sessionId: string }
) {
  if (!isUuid(input.sessionId)) {
    return { status: 'forbidden' as const };
  }
  const [session] = await db
    .select({
      id: aiDiscoverySessions.id,
      userId: aiDiscoverySessions.userId,
      organizationId: aiDiscoverySessions.organizationId
    })
    .from(aiDiscoverySessions)
    .where(eq(aiDiscoverySessions.id, input.sessionId))
    .limit(1);
  if (!session || session.userId !== input.userId) {
    return { status: 'forbidden' as const };
  }
  if (session.organizationId) {
    const [membership] = await db
      .select({ id: member.id })
      .from(member)
      .where(and(eq(member.userId, input.userId), eq(member.organizationId, session.organizationId)))
      .limit(1);
    if (!membership) {
      return { status: 'forbidden' as const };
    }
  }
  return { status: 'ok' as const };
}

export async function gatherAndStoreResearch<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    query: string;
    research: ResearchDraft;
    sessionId?: string | null;
    projectId?: string | null;
    organizationId?: string | null;
  }
) {
  if (input.sessionId) {
    const access = await authorizeDiscoveryResearch(db, {
      userId: input.userId,
      sessionId: input.sessionId
    });
    if (access.status !== 'ok') {
      return { status: 'forbidden' as const };
    }
  }
  if (input.organizationId) {
    const membership = await authorizeOrganizationAction(db, {
      userId: input.userId,
      organizationId: input.organizationId,
      permission: 'project:read'
    });
    if (!membership) {
      return { status: 'forbidden' as const };
    }
  }

  // Only the server-owned deterministic catalog may label sources as catalog entries.
  const research: ResearchDraft = {
    ...input.research,
    sources: input.research.sources.map((source) => ({
      ...source,
      reliability: input.research.adapter === 'deterministic_dev' && source.reliability === 'catalog'
        ? 'catalog'
        : source.reliability === 'needs_human_review'
          ? 'needs_human_review'
          : 'unverified'
    }))
  };
  const insertedIds: string[] = [];
  for (const source of research.sources) {
    const [row] = await db
      .insert(aiResearchSources)
      .values({
        sessionId: input.sessionId ?? null,
        projectId: input.projectId ?? null,
        query: input.query.slice(0, 500),
        title: source.title,
        url: source.url,
        snippet: source.snippet,
        reliability: source.reliability,
        adapter: research.adapter,
        createdByUserId: input.userId
      })
      .returning({ id: aiResearchSources.id });
    if (row) {
      insertedIds.push(row.id);
    }
  }

  return { status: 'ok' as const, research, sourceIds: insertedIds };
}

export async function uploadDiscoveryDocument<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    sessionId: string;
    fileName: string;
    mimeType: string;
    extraction: DocumentExtractionDraft;
    storageRef?: string;
  }
) {
  const [session] = await db
    .select({ id: aiDiscoverySessions.id, userId: aiDiscoverySessions.userId })
    .from(aiDiscoverySessions)
    .where(eq(aiDiscoverySessions.id, input.sessionId))
    .limit(1);
  if (!session || session.userId !== input.userId) {
    return { status: 'forbidden' as const };
  }

  const extracted = input.extraction;

  const [inserted] = await db
    .insert(aiDiscoveryDocuments)
    .values({
      sessionId: input.sessionId,
      fileName: input.fileName.slice(0, 260),
      mimeType: input.mimeType.slice(0, 120) || 'text/plain',
      storageRef: (input.storageRef ?? '').slice(0, 500),
      extractedText: extracted.extractedText,
      extractionAdapter: extracted.adapter,
      reviewStatus: extracted.reviewStatus,
      uploadedByUserId: input.userId
    })
    .returning({ id: aiDiscoveryDocuments.id });

  return { status: 'ok' as const, documentId: inserted!.id, extraction: extracted };
}

export async function listDiscoveryDocumentsForSession<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; sessionId: string }
) {
  const [session] = await db
    .select({ id: aiDiscoverySessions.id, userId: aiDiscoverySessions.userId })
    .from(aiDiscoverySessions)
    .where(eq(aiDiscoverySessions.id, input.sessionId))
    .limit(1);
  if (!session || session.userId !== input.userId) {
    return { status: 'forbidden' as const };
  }
  const rows = await db
    .select()
    .from(aiDiscoveryDocuments)
    .where(eq(aiDiscoveryDocuments.sessionId, input.sessionId))
    .orderBy(desc(aiDiscoveryDocuments.createdAt));
  return { status: 'ok' as const, documents: rows };
}

export async function enqueueAiRun<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    workflow: string;
    userId?: string | null;
    organizationId?: string | null;
    projectId?: string | null;
    payload: unknown;
  }
) {
  const [inserted] = await db
    .insert(aiRuns)
    .values({
      workflow: input.workflow,
      status: 'queued',
      userId: input.userId ?? null,
      organizationId: input.organizationId ?? null,
      projectId: input.projectId ?? null,
      inputJson: JSON.stringify(input.payload ?? {})
    })
    .returning({ id: aiRuns.id });
  return { status: 'ok' as const, runId: inserted!.id };
}

export async function processQueuedAiRun<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  runId: string,
  handlers: AiRunHandlers
) {
  const [run] = await db.select().from(aiRuns).where(eq(aiRuns.id, runId)).limit(1);
  if (!run) {
    return { status: 'not_found' as const };
  }
  if (run.status !== 'queued' && run.status !== 'failed') {
    return { status: 'ok' as const, run };
  }

  const started = Date.now();
  await db.update(aiRuns).set({ status: 'running', updatedAt: new Date() }).where(eq(aiRuns.id, runId));

  try {
    let output: unknown = {};
    let adapter = 'deterministic_dev';
    let estimatedCostUsd: string | null = '0.000000';
    const payload = JSON.parse(run.inputJson || '{}') as Record<string, unknown>;

    if (run.workflow === 'embedding_refresh') {
      const text = String(payload.text ?? '');
      const ownerKind = String(payload.ownerKind ?? 'generic');
      const ownerId = String(payload.ownerId ?? runId);
      const embedding = await handlers.runEmbedding({
        text,
        ownerKind,
        ownerId,
        organizationId: run.organizationId,
        projectId: run.projectId
      });
      const result = await upsertAiEmbedding(db, {
        ownerKind,
        ownerId,
        embedding
      });
      output = { embeddingId: result.id, adapter: result.embedding.adapter };
      adapter = result.embedding.adapter;
      estimatedCostUsd = result.embedding.estimatedCostUsd ?? null;
    } else if (run.workflow === 'research_gather') {
      const research = await handlers.runResearch({
        query: String(payload.query ?? ''),
        contextHints: Array.isArray(payload.contextHints) ? payload.contextHints.map(String) : [],
        organizationId: run.organizationId,
        projectId: run.projectId
      });
      output = research;
      adapter = research.adapter;
      estimatedCostUsd = research.estimatedCostUsd ?? null;
    } else {
      throw new Error(`Unsupported ai run workflow: ${run.workflow}`);
    }

    await db
      .update(aiRuns)
      .set({
        status: 'succeeded',
        adapter,
        outputJson: JSON.stringify(output),
        estimatedCostUsd,
        durationMs: Date.now() - started,
        errorCode: null,
        updatedAt: new Date()
      })
      .where(eq(aiRuns.id, runId));

    const [updated] = await db.select().from(aiRuns).where(eq(aiRuns.id, runId)).limit(1);
    return { status: 'ok' as const, run: updated! };
  } catch (error) {
    await db
      .update(aiRuns)
      .set({
        status: 'failed',
        errorCode: error instanceof Error ? error.name.slice(0, 80) : 'AiRunError',
        durationMs: Date.now() - started,
        updatedAt: new Date()
      })
      .where(eq(aiRuns.id, runId));
    return { status: 'failed' as const };
  }
}

export async function getBuyerProjectAssistContext<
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
    permission: 'project:read',
    expectedKind: 'customer'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }
  const [project] = await db
    .select()
    .from(projects)
    .where(and(eq(projects.id, input.projectId), eq(projects.organizationId, input.organizationId)))
    .limit(1);
  if (!project) {
    return { status: 'not_found' as const };
  }
  return { status: 'ok' as const, project };
}

export async function assertPlatformForCeoInsights<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  userId: string
) {
  const staff = await authorizePlatformAction(db, {
    userId,
    permission: 'commerce:read'
  });
  return Boolean(staff);
}
