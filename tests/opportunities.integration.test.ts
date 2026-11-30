import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  approveProjectAnalysis,
  submitProjectForAnalysis
} from '../packages/database/src/analysis';
import { syncCategoryCatalog } from '../packages/database/src/catalog';
import {
  getMatchedOpportunityForProvider,
  listMatchedOpportunitiesForProvider,
  prepareOpportunityFromProject,
  publishOpportunity
} from '../packages/database/src/opportunities';
import { createProject } from '../packages/database/src/projects';
import {
  saveProviderProfile,
  transitionProviderProfile
} from '../packages/database/src/providers';
import * as schema from '../packages/database/src/schema';

const migrationDirectory = join(process.cwd(), 'packages', 'database', 'drizzle');
const migrationFiles = readdirSync(migrationDirectory)
  .filter((name) => /^\d+_.*\.sql$/.test(name))
  .sort();

async function applyMigrations(client: PGlite) {
  for (const migrationFile of migrationFiles) {
    await client.exec(readFileSync(join(migrationDirectory, migrationFile), 'utf8'));
  }
}

describe('opportunity prepare, publish, and provider matching', () => {
  let client: PGlite;
  let db: ReturnType<typeof drizzle<typeof schema>>;

  beforeEach(async () => {
    client = new PGlite();
    await applyMigrations(client);
    db = drizzle(client, { schema });
    await syncCategoryCatalog(db);
    await db.insert(schema.user).values([
      { id: 'user-customer', name: 'Amina Hassan', email: 'amina@example.test', emailVerified: true },
      { id: 'user-provider', name: 'Karim Said', email: 'karim@example.test', emailVerified: true },
      { id: 'user-staff', name: 'Blinkera Ops', email: 'ops@example.test', emailVerified: true },
      { id: 'user-outsider', name: 'Jonah Ellis', email: 'jonah@example.test', emailVerified: true }
    ]);
    await db.insert(schema.organization).values([
      { id: 'org-customer', name: 'Northwind Atelier', slug: 'northwind-atelier', kind: 'customer', createdAt: new Date() },
      { id: 'org-provider', name: 'Cairo Cartons', slug: 'cairo-cartons', kind: 'provider', createdAt: new Date() },
      { id: 'org-other', name: 'Harbor Candle', slug: 'harbor-candle', kind: 'customer', createdAt: new Date() },
      { id: 'org-platform', name: 'Blinkera Platform', slug: 'blinkera-platform', kind: 'platform', createdAt: new Date() }
    ]);
    await db.insert(schema.member).values([
      { id: 'member-customer', organizationId: 'org-customer', userId: 'user-customer', role: 'owner' },
      { id: 'member-provider', organizationId: 'org-provider', userId: 'user-provider', role: 'owner' },
      { id: 'member-staff', organizationId: 'org-platform', userId: 'user-staff', role: 'admin' },
      { id: 'member-outsider', organizationId: 'org-other', userId: 'user-outsider', role: 'owner' }
    ]);
  });

  afterEach(async () => {
    await client.close();
  });

  it('lets platform staff publish an approved project and only matched providers read it', async () => {
    const created = await createProject(db, {
      userId: 'user-customer',
      organizationId: 'org-customer',
      name: 'Export cartons',
      objective: 'Find a packaging partner for export cartons.',
      budget: 'EGP 40000',
      deadline: 'June'
    });
    expect(created.status).toBe('created');
    if (created.status !== 'created') {
      return;
    }

    await expect(submitProjectForAnalysis(db, {
      userId: 'user-customer',
      organizationId: 'org-customer',
      projectId: created.project.id
    })).resolves.toMatchObject({ status: 'analyzed' });
    await expect(approveProjectAnalysis(db, {
      userId: 'user-customer',
      organizationId: 'org-customer',
      projectId: created.project.id
    })).resolves.toMatchObject({ status: 'approved' });

    await expect(saveProviderProfile(db, {
      userId: 'user-provider',
      organizationId: 'org-provider',
      summary: 'We print export cartons for manufacturers.',
      serviceArea: 'Cairo',
      categorySlugs: ['packaging-and-printing'],
      capabilities: ['Carton printing']
    })).resolves.toMatchObject({ status: 'saved' });
    await expect(transitionProviderProfile(db, {
      userId: 'user-provider',
      organizationId: 'org-provider',
      nextStatus: 'listed'
    })).resolves.toMatchObject({ status: 'updated' });

    await expect(prepareOpportunityFromProject(db, {
      userId: 'user-customer',
      projectId: created.project.id
    })).resolves.toEqual({ status: 'forbidden' });

    const prepared = await prepareOpportunityFromProject(db, {
      userId: 'user-staff',
      projectId: created.project.id
    });
    expect(prepared.status).toBe('created');
    if (prepared.status !== 'created') {
      return;
    }
    expect(prepared.opportunity.status).toBe('draft');
    expect(prepared.opportunity.categorySlug).toBe('packaging-and-printing');

    const published = await publishOpportunity(db, {
      userId: 'user-staff',
      opportunityId: prepared.opportunity.id
    });
    expect(published.status).toBe('published');
    if (published.status !== 'published') {
      return;
    }
    expect(published.matchCount).toBe(1);

    const projectRows = await db.select().from(schema.projects).where(eq(schema.projects.id, created.project.id));
    expect(projectRows[0]?.status).toBe('active');

    const providerInbox = await listMatchedOpportunitiesForProvider(db, {
      userId: 'user-provider',
      organizationId: 'org-provider',
      limit: 20
    });
    expect(providerInbox.status).toBe('ok');
    if (providerInbox.status === 'ok') {
      expect(providerInbox.rows).toEqual([
        expect.objectContaining({
          id: prepared.opportunity.id,
          title: 'Export cartons'
        })
      ]);
    }

    await expect(getMatchedOpportunityForProvider(db, {
      userId: 'user-outsider',
      organizationId: 'org-other',
      opportunityId: prepared.opportunity.id
    })).resolves.toEqual({ status: 'not_found' });

    await expect(getMatchedOpportunityForProvider(db, {
      userId: 'user-provider',
      organizationId: 'org-provider',
      opportunityId: prepared.opportunity.id
    })).resolves.toMatchObject({
      status: 'ok',
      opportunity: expect.objectContaining({
        publicBrief: expect.stringContaining('Find a packaging partner')
      })
    });
  });
});
