import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { syncCategoryCatalog } from '../database/src/catalog';
import {
  approveProjectAnalysis,
  submitProjectForAnalysis
} from '../database/src/analysis';
import {
  attachDraftToProject,
  createProject,
  getProject,
  transitionProject
} from '../database/src/projects';
import {
  listListedProviderProfiles,
  saveProviderProfile,
  transitionProviderProfile
} from '../database/src/providers';
import * as schema from '../database/src/schema';

const migrationDirectory = join(process.cwd(), 'database', 'drizzle');
const migrationFiles = readdirSync(migrationDirectory)
  .filter((name) => /^\d+_.*\.sql$/.test(name))
  .sort();

async function applyMigrations(client: PGlite) {
  for (const migrationFile of migrationFiles) {
    await client.exec(readFileSync(join(migrationDirectory, migrationFile), 'utf8'));
  }
}

describe('organization projects and provider profiles', () => {
  let client: PGlite;
  let db: ReturnType<typeof drizzle<typeof schema>>;

  beforeEach(async () => {
    client = new PGlite();
    await applyMigrations(client);
    db = drizzle(client, { schema });
    await syncCategoryCatalog(db);
    await db.insert(schema.user).values([
      { id: 'user-owner', name: 'Amina Hassan', email: 'amina@example.test', emailVerified: true },
      { id: 'user-member', name: 'Lina Farid', email: 'lina@example.test', emailVerified: true },
      { id: 'user-outsider', name: 'Jonah Ellis', email: 'jonah@example.test', emailVerified: true }
    ]);
    await db.insert(schema.organization).values([
      { id: 'org-a', name: 'Northwind Atelier', slug: 'northwind-atelier', kind: 'customer', createdAt: new Date() },
      { id: 'org-provider', name: 'Cairo Cartons', slug: 'cairo-cartons', kind: 'provider', createdAt: new Date() },
      { id: 'org-b', name: 'Harbor Candle', slug: 'harbor-candle', kind: 'customer', createdAt: new Date() }
    ]);
    await db.insert(schema.member).values([
      { id: 'member-owner', organizationId: 'org-a', userId: 'user-owner', role: 'owner' },
      { id: 'member-user', organizationId: 'org-a', userId: 'user-member', role: 'member' },
      { id: 'member-provider-owner', organizationId: 'org-provider', userId: 'user-owner', role: 'owner' },
      { id: 'member-provider-user', organizationId: 'org-provider', userId: 'user-member', role: 'member' },
      { id: 'member-outsider', organizationId: 'org-b', userId: 'user-outsider', role: 'owner' }
    ]);
  });

  afterEach(async () => {
    await client.close();
  });

  it('keeps projects inside the active organization and rejects illegal status changes', async () => {
    const created = await createProject(db, {
      userId: 'user-owner',
      organizationId: 'org-a',
      name: 'Export cartons',
      objective: 'Find a packaging partner for export cartons.',
      budget: 'EGP 40000',
      deadline: 'June'
    });
    expect(created.status).toBe('created');
    if (created.status !== 'created') {
      return;
    }

    await expect(createProject(db, {
      userId: 'user-outsider',
      organizationId: 'org-a',
      name: 'Hidden',
      objective: 'This should never be stored.',
      budget: '',
      deadline: ''
    })).resolves.toEqual({ status: 'forbidden' });

    const outsiderView = await getProject(db, {
      userId: 'user-outsider',
      organizationId: 'org-b',
      projectId: created.project.id
    });
    expect(outsiderView.status).toBe('not_found');

    await expect(transitionProject(db, {
      userId: 'user-owner',
      organizationId: 'org-a',
      projectId: created.project.id,
      nextStatus: 'completed'
    })).resolves.toMatchObject({ status: 'invalid_transition' });

    const submitted = await submitProjectForAnalysis(db, {
      userId: 'user-member',
      organizationId: 'org-a',
      projectId: created.project.id
    });
    expect(submitted.status).toBe('analyzed');
    if (submitted.status !== 'analyzed') {
      return;
    }
    expect(submitted.projectStatus).toBe('awaiting_review');
    expect(submitted.analysis.adapter).toBe('deterministic_dev');
    expect(submitted.items.length).toBeGreaterThan(0);

    // Fixture: pre-gate legacy project so approval is not blocked (fee gate covered by buyer-service-fee-gate.test.ts).
    await db.update(schema.projects).set({ buyerServiceFeeStatus: 'not_required_legacy' }).where(eq(schema.projects.id, created.project.id));
    const approved = await approveProjectAnalysis(db, {
      userId: 'user-owner',
      organizationId: 'org-a',
      projectId: created.project.id
    });
    expect(approved.status).toBe('approved');

    const stored = await db.select().from(schema.projects).where(eq(schema.projects.id, created.project.id));
    expect(stored.map((project) => project.status)).toEqual(['approved']);
    expect(stored.map((project) => project.name)).not.toContain('Hidden');

    await expect(submitProjectForAnalysis(db, {
      userId: 'user-outsider',
      organizationId: 'org-b',
      projectId: created.project.id
    })).resolves.toEqual({ status: 'not_found' });
  });

  it('attaches only unpublished drafts owned by the same organization', async () => {
    const created = await createProject(db, {
      userId: 'user-owner',
      organizationId: 'org-a',
      name: 'Export cartons',
      objective: 'Find a packaging partner for export cartons.',
      budget: '',
      deadline: ''
    });
    if (created.status !== 'created') {
      throw new Error('Expected the project to be created.');
    }

    const [session] = await db.insert(schema.draftSessions).values({
      tokenHash: 'a'.repeat(64),
      expiresAt: new Date(Date.now() + 60_000)
    }).returning();
    const [anonymousDraft] = await db.insert(schema.requestDrafts).values({
      ownerSessionId: session.id,
      categorySlug: 'packaging-and-printing',
      customerObjective: 'Anonymous browser draft.'
    }).returning();
    const [otherDraft] = await db.insert(schema.requestDrafts).values({
      organizationId: 'org-b',
      createdByUserId: 'user-outsider',
      categorySlug: 'packaging-and-printing',
      customerObjective: 'Another organization draft.'
    }).returning();
    const [ownDraft] = await db.insert(schema.requestDrafts).values({
      organizationId: 'org-a',
      createdByUserId: 'user-owner',
      categorySlug: 'packaging-and-printing',
      customerObjective: 'Private organization draft.'
    }).returning();

    await expect(attachDraftToProject(db, {
      userId: 'user-owner',
      organizationId: 'org-a',
      projectId: created.project.id,
      draftId: anonymousDraft.id
    })).resolves.toEqual({ status: 'not_found' });
    await expect(attachDraftToProject(db, {
      userId: 'user-owner',
      organizationId: 'org-a',
      projectId: created.project.id,
      draftId: otherDraft.id
    })).resolves.toEqual({ status: 'not_found' });
    await expect(attachDraftToProject(db, {
      userId: 'user-outsider',
      organizationId: 'org-b',
      projectId: created.project.id,
      draftId: ownDraft.id
    })).resolves.toEqual({ status: 'not_found' });
    await expect(attachDraftToProject(db, {
      userId: 'user-member',
      organizationId: 'org-a',
      projectId: created.project.id,
      draftId: ownDraft.id
    })).resolves.toEqual({ status: 'attached' });

    const attached = await db.select().from(schema.requestDrafts).where(eq(schema.requestDrafts.id, ownDraft.id));
    expect(attached[0]?.projectId).toBe(created.project.id);
    const untouched = await db.select().from(schema.requestDrafts).where(eq(schema.requestDrafts.id, otherDraft.id));
    expect(untouched[0]?.projectId).toBeNull();
  });

  it('hides draft provider profiles and blocks members from managing them', async () => {
    await expect(saveProviderProfile(db, {
      userId: 'user-owner',
      organizationId: 'org-a',
      summary: 'Customer orgs cannot save a provider profile.',
      serviceArea: 'Cairo',
      categorySlugs: ['packaging-and-printing'],
      capabilities: ['Carton printing']
    })).resolves.toEqual({ status: 'forbidden' });

    await expect(saveProviderProfile(db, {
      userId: 'user-member',
      organizationId: 'org-provider',
      summary: 'Members cannot publish a provider profile.',
      serviceArea: 'Cairo',
      categorySlugs: ['packaging-and-printing'],
      capabilities: ['Carton printing']
    })).resolves.toEqual({ status: 'forbidden' });

    await expect(saveProviderProfile(db, {
      userId: 'user-owner',
      organizationId: 'org-provider',
      summary: 'We print export cartons for manufacturers.',
      serviceArea: 'Cairo',
      categorySlugs: ['packaging-and-printing'],
      capabilities: ['Carton printing']
    })).resolves.toEqual({
      status: 'saved',
      profileCompleteness: expect.any(Number),
      verificationStatus: expect.any(String)
    });
    await expect(listListedProviderProfiles(db, { limit: 50 })).resolves.toEqual([]);

    await expect(transitionProviderProfile(db, {
      userId: 'user-member',
      organizationId: 'org-provider',
      nextStatus: 'listed'
    })).resolves.toEqual({ status: 'forbidden' });
    await expect(transitionProviderProfile(db, {
      userId: 'user-owner',
      organizationId: 'org-provider',
      nextStatus: 'listed'
    })).resolves.toMatchObject({ status: 'updated' });

    const listed = await listListedProviderProfiles(db, { limit: 50 });
    expect(listed).toEqual([
      expect.objectContaining({
        name: 'Cairo Cartons',
        slug: 'cairo-cartons',
        serviceArea: 'Cairo',
        categories: ['packaging-and-printing'],
        capabilities: ['Carton printing']
      })
    ]);
    expect(JSON.stringify(listed)).not.toContain('amina@example.test');
    expect(JSON.stringify(listed)).not.toContain('user-owner');
  });
});
