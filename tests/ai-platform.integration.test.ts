import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { beforeEach, describe, expect, it } from 'vitest';
import { embedText } from '../ai/src/embeddings';
import { extractDocumentText } from '../ai/src/multimodal';
import { runResearchAgent } from '../ai/src/research';
import * as schema from '../database/src/schema';
import {
  enqueueAiRun,
  processQueuedAiRun,
  recordAiUserFeedback,
  uploadDiscoveryDocument,
  upsertAiEmbedding,
  upsertAiMemoryItem,
  type AiRunHandlers
} from '../database/src/ai-platform';

const testAiRunHandlers: AiRunHandlers = {
  async runEmbedding(input) {
    const embedded = await embedText(input.text, {
      organizationId: input.organizationId,
      projectId: input.projectId
    });
    return {
      adapter: embedded.adapter,
      model: embedded.model,
      vector: embedded.vector,
      dimensions: embedded.dimensions,
      contentHash: embedded.contentHash,
      estimatedCostUsd: embedded.estimatedCostUsd
    };
  },
  async runResearch(input) {
    const research = await runResearchAgent(
      { query: input.query, contextHints: input.contextHints },
      { organizationId: input.organizationId, projectId: input.projectId }
    );
    return {
      adapter: research.adapter,
      summary: research.summary,
      estimatedCostUsd: research.estimatedCostUsd,
      sources: research.sources
    };
  }
};

const migrationDirectory = join(process.cwd(), 'database', 'drizzle');
const migrationFiles = readdirSync(migrationDirectory)
  .filter((name) => /^\d+_.*\.sql$/.test(name))
  .sort();

async function applyMigrations(client: PGlite) {
  for (const migrationFile of migrationFiles) {
    await client.exec(readFileSync(join(migrationDirectory, migrationFile), 'utf8'));
  }
}

describe('AI platform persistence', () => {
  let client: PGlite;
  let db: ReturnType<typeof drizzle<typeof schema>>;

  beforeEach(async () => {
    client = new PGlite();
    await applyMigrations(client);
    db = drizzle(client, { schema });
  });

  it('stores embeddings, memory, feedback, documents, and processes queued runs', async () => {
    await db.insert(schema.user).values({
      id: 'user_ai_1',
      name: 'AI Tester',
      email: 'ai.tester@example.com',
      emailVerified: true
    });

    const [session] = await db
      .insert(schema.aiDiscoverySessions)
      .values({
        userId: 'user_ai_1',
        ideaText: 'Start a clothing brand in Cairo',
        locale: 'en'
      })
      .returning({ id: schema.aiDiscoverySessions.id });

    const embedding = await embedText('Start a clothing brand in Cairo with local manufacturing');
    const embedded = await upsertAiEmbedding(db, {
      ownerKind: 'discovery_session',
      ownerId: session!.id,
      embedding: {
        adapter: embedding.adapter,
        model: embedding.model,
        vector: embedding.vector,
        dimensions: embedding.dimensions,
        contentHash: embedding.contentHash,
        estimatedCostUsd: embedding.estimatedCostUsd
      }
    });
    expect(embedded.status).toBe('ok');
    expect(embedded.embedding.vector.length).toBe(64);

    const memory = await upsertAiMemoryItem(db, {
      userId: 'user_ai_1',
      scopeKind: 'discovery_session',
      scopeId: session!.id,
      key: 'preference_locale',
      value: { locale: 'en' }
    });
    expect(memory.status).toBe('ok');

    const feedback = await recordAiUserFeedback(db, {
      userId: 'user_ai_1',
      targetKind: 'discovery_turn',
      targetId: session!.id,
      helpful: true,
      comment: 'Useful next question'
    });
    expect(feedback.status).toBe('ok');

    const extraction = extractDocumentText({
      fileName: 'notes.txt',
      mimeType: 'text/plain',
      content: 'MOQ unknown. Prefer Cairo factories.'
    });
    const document = await uploadDiscoveryDocument(db, {
      userId: 'user_ai_1',
      sessionId: session!.id,
      fileName: 'notes.txt',
      mimeType: 'text/plain',
      extraction: {
        adapter: extraction.adapter,
        extractedText: extraction.extractedText,
        reviewStatus: extraction.reviewStatus
      }
    });
    expect(document.status).toBe('ok');
    if (document.status === 'ok') {
      expect(document.extraction.extractedText).toContain('MOQ');
    }

    const queued = await enqueueAiRun(db, {
      workflow: 'embedding_refresh',
      userId: 'user_ai_1',
      payload: {
        ownerKind: 'generic',
        ownerId: 'text-1',
        text: 'apparel manufacturing cairo'
      }
    });
    expect(queued.status).toBe('ok');
    const processed = await processQueuedAiRun(db, queued.runId, testAiRunHandlers);
    expect(processed.status).toBe('ok');
    if (processed.status === 'ok') {
      expect(processed.run.status).toBe('succeeded');
    }
  });
});
