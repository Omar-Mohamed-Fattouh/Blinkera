import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createOrganizationDraft, listOrganizationDrafts, listOrganizationMembers } from '../database/src/access';
import { syncCategoryCatalog } from '../database/src/catalog';
import { categoryTaxonomyCatalog } from '../shared/domain/src/categories';
import * as schema from '../database/src/schema';

const migrationDirectory = join(process.cwd(), 'database', 'drizzle');
const migrationFiles = readdirSync(migrationDirectory)
  .filter((name) => /^\d+_.*\.sql$/.test(name))
  .sort();

if (migrationFiles.length === 0) {
  throw new Error('No PostgreSQL migration file is available for database integration tests.');
}

async function applyMigrations(client: PGlite) {
  for (const migrationFile of migrationFiles) {
    await client.exec(readFileSync(join(migrationDirectory, migrationFile), 'utf8'));
  }
}

describe('request draft database migration', () => {
  let client: PGlite;
  let db: ReturnType<typeof drizzle<typeof schema>>;

  beforeEach(async () => {
    client = new PGlite();
    await applyMigrations(client);
    db = drizzle(client, { schema });
    await db.insert(schema.categories).values({ slug: 'technology', label: 'Technology' }).onConflictDoNothing();
  });

  afterEach(async () => {
    await client.close();
  });

  it('stores drafts and capabilities with tenant ownership and an audit event', async () => {
    const [session] = await db.insert(schema.draftSessions).values({
      tokenHash: 'a'.repeat(64),
      expiresAt: new Date(Date.now() + 60_000)
    }).returning();
    const [otherSession] = await db.insert(schema.draftSessions).values({
      tokenHash: 'b'.repeat(64),
      expiresAt: new Date(Date.now() + 60_000)
    }).returning();
    const [draft] = await db.insert(schema.requestDrafts).values({
      ownerSessionId: session.id,
      categorySlug: 'technology',
      customerObjective: 'Build a secure customer ordering portal.'
    }).returning();

    await db.insert(schema.requestDraftCapabilities).values({
      requestDraftId: draft.id,
      capability: 'Payment integration'
    });
    await db.insert(schema.requestDraftEvents).values({
      requestDraftId: draft.id,
      actorSessionId: session.id,
      eventType: 'created'
    });

    const ownedDrafts = await db.select().from(schema.requestDrafts)
      .where(eq(schema.requestDrafts.ownerSessionId, session.id));
    const otherDrafts = await db.select().from(schema.requestDrafts)
      .where(eq(schema.requestDrafts.ownerSessionId, otherSession.id));
    const capabilities = await db.select().from(schema.requestDraftCapabilities)
      .where(eq(schema.requestDraftCapabilities.requestDraftId, draft.id));
    const events = await db.select().from(schema.requestDraftEvents)
      .where(eq(schema.requestDraftEvents.requestDraftId, draft.id));

    expect(ownedDrafts).toHaveLength(1);
    expect(otherDrafts).toHaveLength(0);
    expect(capabilities.map((row) => row.capability)).toEqual(['Payment integration']);
    expect(events.map((row) => row.eventType)).toEqual(['created']);
  });

  it('enforces foreign keys and lifecycle status constraints', async () => {
    const [session] = await db.insert(schema.draftSessions).values({
      tokenHash: 'c'.repeat(64),
      expiresAt: new Date(Date.now() + 60_000)
    }).returning();

    await expect(db.insert(schema.requestDrafts).values({
      ownerSessionId: session.id,
      categorySlug: 'unknown-category',
      customerObjective: 'Build a secure customer ordering portal.'
    })).rejects.toThrow();

    await expect(db.insert(schema.requestDrafts).values({
      ownerSessionId: session.id,
      categorySlug: 'technology',
      customerObjective: 'Build a secure customer ordering portal.',
      status: 'made_up_status'
    })).rejects.toThrow();
  });

  it('rolls back a draft and its related records when a transaction fails', async () => {
    const [session] = await db.insert(schema.draftSessions).values({
      tokenHash: 'd'.repeat(64),
      expiresAt: new Date(Date.now() + 60_000)
    }).returning();

    await expect(db.transaction(async (transaction) => {
      const [draft] = await transaction.insert(schema.requestDrafts).values({
        ownerSessionId: session.id,
        categorySlug: 'technology',
        customerObjective: 'Build a secure customer ordering portal.'
      }).returning();

      await transaction.insert(schema.requestDraftCapabilities).values([
        { requestDraftId: draft.id, capability: 'Valid capability' },
        { requestDraftId: draft.id, capability: 'Valid capability' }
      ]);
    })).rejects.toThrow();

    const drafts = await db.select().from(schema.requestDrafts)
      .where(eq(schema.requestDrafts.ownerSessionId, session.id));
    expect(drafts).toHaveLength(0);
  });

  it('synchronizes the shared category catalog idempotently and reactivates existing categories', async () => {
    await db.update(schema.categories)
      .set({ active: false })
      .where(eq(schema.categories.slug, 'technology'));

    await expect(syncCategoryCatalog(db)).resolves.toBeGreaterThan(1);
    await expect(syncCategoryCatalog(db)).resolves.toBeGreaterThan(1);

    const storedCategories = await db.select().from(schema.categories);
    expect(storedCategories.map((category) => category.slug).sort())
      .toEqual(categoryTaxonomyCatalog.map((category) => category.slug).sort());
    expect(storedCategories.find((category) => category.slug === 'technology')?.active).toBe(true);
  });

  it('keeps organization drafts inside the membership that was checked on the server', async () => {
    await db.insert(schema.user).values([
      { id: 'user-a', name: 'Amina Hassan', email: 'amina@example.test', emailVerified: true },
      { id: 'user-b', name: 'Jonah Ellis', email: 'jonah@example.test', emailVerified: true }
    ]);
    await db.insert(schema.organization).values([
      { id: 'org-a', name: 'Northwind Atelier', slug: 'northwind-atelier', createdAt: new Date() },
      { id: 'org-b', name: 'Harbor Candle', slug: 'harbor-candle', createdAt: new Date() }
    ]);
    await db.insert(schema.member).values([
      { id: 'member-a', organizationId: 'org-a', userId: 'user-a', role: 'owner' },
      { id: 'member-b', organizationId: 'org-b', userId: 'user-b', role: 'member' }
    ]);

    const created = await createOrganizationDraft(db, {
      userId: 'user-a',
      organizationId: 'org-a',
      categorySlug: 'technology',
      customerObjective: 'Build a private ordering portal for a furniture workshop.',
      businessContext: '',
      budgetRange: '',
      timeline: '',
      capabilities: ['Payment integration']
    });
    const crossTenantCreate = await createOrganizationDraft(db, {
      userId: 'user-b',
      organizationId: 'org-a',
      categorySlug: 'technology',
      customerObjective: 'This draft must not be stored.',
      businessContext: '',
      budgetRange: '',
      timeline: '',
      capabilities: []
    });
    const ownerView = await listOrganizationDrafts(db, {
      userId: 'user-a',
      organizationId: 'org-a',
      limit: 50
    });
    const outsiderView = await listOrganizationDrafts(db, {
      userId: 'user-b',
      organizationId: 'org-a',
      limit: 50
    });
    const outsiderMembers = await listOrganizationMembers(db, {
      userId: 'user-b',
      organizationId: 'org-a'
    });

    expect(created.status).toBe('created');
    expect(crossTenantCreate.status).toBe('forbidden');
    expect(ownerView.status).toBe('ok');
    if (ownerView.status === 'ok') {
      expect(ownerView.rows.map((row) => row.customerObjective)).toEqual([
        'Build a private ordering portal for a furniture workshop.'
      ]);
    }
    expect(outsiderView.status).toBe('forbidden');
    expect(outsiderMembers.status).toBe('forbidden');

    const stored = await db.select().from(schema.requestDrafts);
    expect(stored).toHaveLength(1);
    expect(stored[0]?.organizationId).toBe('org-a');
    expect(stored[0]?.ownerSessionId).toBeNull();
  });

  it('rejects membership roles outside the supported organization roles', async () => {
    await db.insert(schema.user).values({
      id: 'user-c',
      name: 'Leila Nasser',
      email: 'leila@example.test',
      emailVerified: true
    });
    await db.insert(schema.organization).values({
      id: 'org-c',
      name: 'Cedar Print',
      slug: 'cedar-print',
      createdAt: new Date()
    });

    await expect(db.insert(schema.member).values({
      id: 'member-c',
      organizationId: 'org-c',
      userId: 'user-c',
      role: 'platform-admin'
    })).rejects.toThrow();
  });
});
