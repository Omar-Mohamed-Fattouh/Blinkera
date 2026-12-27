import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  approveProjectAnalysis,
  submitProjectForAnalysis
} from '../database/src/analysis';
import { syncCategoryCatalog, syncProviderTypeCatalog } from '../database/src/catalog';
import {
  getMatchedOpportunityForProvider,
  listMatchedOpportunitiesForProvider,
  prepareOpportunityFromProject,
  publishOpportunity
} from '../database/src/opportunities';
import { createProject } from '../database/src/projects';
import {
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

describe('opportunity prepare, publish, and provider matching', () => {
  let client: PGlite;
  let db: ReturnType<typeof drizzle<typeof schema>>;

  beforeEach(async () => {
    client = new PGlite();
    await applyMigrations(client);
    db = drizzle(client, { schema });
    await syncCategoryCatalog(db);
    await syncProviderTypeCatalog(db);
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
    // Fixture: this flow is not about billing. Mark the project as a pre-gate legacy project
    // so approval is not blocked. The buyer fee gate itself is covered by buyer-service-fee-gate.test.ts.
    await db.update(schema.projects).set({ buyerServiceFeeStatus: 'not_required_legacy' }).where(eq(schema.projects.id, created.project.id));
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

    const requirements = await db.select().from(schema.projectRequirements)
      .where(eq(schema.projectRequirements.projectId, created.project.id));
    expect(requirements.length).toBeGreaterThan(0);
    const requirement = requirements.find((row) => row.categorySlug === 'packaging-and-printing')
      ?? requirements[0]!;

    await expect(prepareOpportunityFromProject(db, {
      userId: 'user-customer',
      projectId: created.project.id,
      requirementId: requirement.id
    })).resolves.toEqual({ status: 'forbidden' });

    const prepared = await prepareOpportunityFromProject(db, {
      userId: 'user-staff',
      projectId: created.project.id,
      requirementId: requirement.id
    });
    expect(prepared.status).toBe('created');
    if (prepared.status !== 'created') {
      return;
    }
    expect(prepared.opportunity.status).toBe('draft');
    expect(prepared.opportunity.categorySlug).toBe(requirement.categorySlug);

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

    const providerNotifications = await db
      .select()
      .from(schema.notifications)
      .where(eq(schema.notifications.recipientUserId, 'user-provider'));
    expect(providerNotifications).toEqual([
      expect.objectContaining({
        kind: 'opportunity_matched',
        organizationId: 'org-provider',
        href: `/provider/workspace/opportunities?id=${prepared.opportunity.id}`
      })
    ]);

    const buyerNotifications = await db
      .select()
      .from(schema.notifications)
      .where(eq(schema.notifications.recipientUserId, 'user-customer'));
    expect(buyerNotifications).toEqual([
      expect.objectContaining({
        kind: 'opportunity_published',
        organizationId: 'org-customer',
        href: `/projects/${created.project.id}`
      })
    ]);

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
          title: prepared.opportunity.title
        })
      ]);
    }

    await expect(getMatchedOpportunityForProvider(db, {
      userId: 'user-outsider',
      organizationId: 'org-other',
      opportunityId: prepared.opportunity.id
    })).resolves.toEqual({ status: 'forbidden' });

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

  it('backfills matches when a provider lists after the opportunity was published', async () => {
    const created = await createProject(db, {
      userId: 'user-customer',
      organizationId: 'org-customer',
      name: 'Softa software stack',
      objective: 'Need a software development partner for a SaaS marketplace platform.',
      budget: 'EGP 120000',
      deadline: 'Q3'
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
    // Fixture: this flow is not about billing. Mark the project as a pre-gate legacy project
    // so approval is not blocked. The buyer fee gate itself is covered by buyer-service-fee-gate.test.ts.
    await db.update(schema.projects).set({ buyerServiceFeeStatus: 'not_required_legacy' }).where(eq(schema.projects.id, created.project.id));
    await expect(approveProjectAnalysis(db, {
      userId: 'user-customer',
      organizationId: 'org-customer',
      projectId: created.project.id
    })).resolves.toMatchObject({ status: 'approved' });

    const requirements = await db.select().from(schema.projectRequirements)
      .where(eq(schema.projectRequirements.projectId, created.project.id));
    const requirement = requirements.find((row) => row.categorySlug === 'software-development')
      ?? requirements[0]!;

    const prepared = await prepareOpportunityFromProject(db, {
      userId: 'user-staff',
      projectId: created.project.id,
      requirementId: requirement.id,
      categorySlug: 'software-development'
    });
    expect(prepared.status).toBe('created');
    if (prepared.status !== 'created') {
      return;
    }

    const published = await publishOpportunity(db, {
      userId: 'user-staff',
      opportunityId: prepared.opportunity.id
    });
    expect(published.status).toBe('published');

    // Provider was not listed at publish time — Softa-style late listing must still match.
    await expect(saveProviderProfile(db, {
      userId: 'user-provider',
      organizationId: 'org-provider',
      summary: 'We build SaaS marketplaces and B2B software.',
      serviceArea: 'Cairo',
      categorySlugs: ['software-development'],
      capabilities: ['SaaS', 'TypeScript']
    })).resolves.toMatchObject({ status: 'saved' });

    const listed = await transitionProviderProfile(db, {
      userId: 'user-provider',
      organizationId: 'org-provider',
      nextStatus: 'listed'
    });
    expect(listed).toMatchObject({ status: 'updated' });
    if (listed.status === 'updated') {
      expect(listed.matchCount).toBeGreaterThan(0);
    }

    const inbox = await listMatchedOpportunitiesForProvider(db, {
      userId: 'user-provider',
      organizationId: 'org-provider',
      limit: 20
    });
    expect(inbox.status).toBe('ok');
    if (inbox.status === 'ok') {
      expect(inbox.rows.some((row) => row.id === prepared.opportunity.id)).toBe(true);
    }
  });
  it('notifies a fabric supplier when a clothing manufacturing opportunity is published', async () => {
    const created = await createProject(db, {
      userId: 'user-customer',
      organizationId: 'org-customer',
      name: 'Cotton clothing brand',
      objective: 'Manufacture cotton shirts for a new clothing brand.',
      budget: 'EGP 120000',
      deadline: 'Q3'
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
    // Fixture: this flow is not about billing. Mark the project as a pre-gate legacy project
    // so approval is not blocked. The buyer fee gate itself is covered by buyer-service-fee-gate.test.ts.
    await db.update(schema.projects).set({ buyerServiceFeeStatus: 'not_required_legacy' }).where(eq(schema.projects.id, created.project.id));
    await expect(approveProjectAnalysis(db, {
      userId: 'user-customer',
      organizationId: 'org-customer',
      projectId: created.project.id
    })).resolves.toMatchObject({ status: 'approved' });

    const requirements = await db.select().from(schema.projectRequirements)
      .where(eq(schema.projectRequirements.projectId, created.project.id));
    const requirement = requirements.find((row) => row.categorySlug === 'software-development')
      ?? requirements[0]!;

    const prepared = await prepareOpportunityFromProject(db, {
      userId: 'user-staff',
      projectId: created.project.id,
      requirementId: requirement.id,
      categorySlug: 'manufacturing'
    });
    expect(prepared.status).toBe('created');
    if (prepared.status !== 'created') {
      return;
    }

    await expect(saveProviderProfile(db, {
      userId: 'user-provider',
      organizationId: 'org-provider',
      summary: 'We supply Egyptian cotton fabrics to clothing manufacturers.',
      serviceArea: 'Cairo',
      categorySlugs: ['raw-materials'],
      capabilities: ['Cotton fabric sourcing']
    })).resolves.toMatchObject({ status: 'saved' });
    await expect(transitionProviderProfile(db, {
      userId: 'user-provider',
      organizationId: 'org-provider',
      nextStatus: 'listed'
    })).resolves.toHaveProperty('matchCount');
    const published = await publishOpportunity(db, {
      userId: 'user-staff',
      opportunityId: prepared.opportunity.id
    });
    expect(published).toMatchObject({ status: 'published', matchCount: 1 });
    for (let i = 0; i < 2; i++) {
      const inbox = await listMatchedOpportunitiesForProvider(db, {
        userId: 'user-provider',
        organizationId: 'org-provider',
        limit: 20
      });
      expect(inbox.status).toBe('ok');
      if (inbox.status === 'ok') {
        expect(inbox.rows.map((row) => row.id)).toEqual([prepared.opportunity.id]);
      }
    }
    const received = await db.select().from(schema.notifications)
      .where(eq(schema.notifications.recipientUserId, 'user-provider'));
    expect(received.filter((n) => n.title === 'New matched opportunity')).toEqual([
      expect.objectContaining({
        organizationId: 'org-provider',
        href: `/provider/workspace/opportunities?id=${prepared.opportunity.id}`
      })
    ]);
  });

  it('backfills a published clothing opportunity for a fabric supplier and notifies once', async () => {
    const created = await createProject(db, {
      userId: 'user-customer',
      organizationId: 'org-customer',
      name: 'Cotton clothing brand',
      objective: 'Manufacture cotton shirts for a new clothing brand.',
      budget: 'EGP 120000',
      deadline: 'Q3'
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
    // Fixture: this flow is not about billing. Mark the project as a pre-gate legacy project
    // so approval is not blocked. The buyer fee gate itself is covered by buyer-service-fee-gate.test.ts.
    await db.update(schema.projects).set({ buyerServiceFeeStatus: 'not_required_legacy' }).where(eq(schema.projects.id, created.project.id));
    await expect(approveProjectAnalysis(db, {
      userId: 'user-customer',
      organizationId: 'org-customer',
      projectId: created.project.id
    })).resolves.toMatchObject({ status: 'approved' });

    const requirements = await db.select().from(schema.projectRequirements)
      .where(eq(schema.projectRequirements.projectId, created.project.id));
    const requirement = requirements.find((row) => row.categorySlug === 'software-development')
      ?? requirements[0]!;

    const prepared = await prepareOpportunityFromProject(db, {
      userId: 'user-staff',
      projectId: created.project.id,
      requirementId: requirement.id,
      categorySlug: 'manufacturing'
    });
    expect(prepared.status).toBe('created');
    if (prepared.status !== 'created') {
      return;
    }

    const published = await publishOpportunity(db, {
      userId: 'user-staff',
      opportunityId: prepared.opportunity.id
    });
    expect(published).toMatchObject({ status: 'published', matchCount: 0 });
    await expect(saveProviderProfile(db, {
      userId: 'user-provider',
      organizationId: 'org-provider',
      summary: 'We supply Egyptian cotton fabrics to clothing manufacturers.',
      serviceArea: 'Cairo',
      categorySlugs: ['raw-materials'],
      capabilities: ['Cotton fabric sourcing']
    })).resolves.toMatchObject({ status: 'saved' });
    await expect(transitionProviderProfile(db, {
      userId: 'user-provider',
      organizationId: 'org-provider',
      nextStatus: 'listed'
    })).resolves.toHaveProperty('matchCount');
    for (let i = 0; i < 2; i++) {
      const inbox = await listMatchedOpportunitiesForProvider(db, {
        userId: 'user-provider',
        organizationId: 'org-provider',
        limit: 20
      });
      expect(inbox.status).toBe('ok');
      if (inbox.status === 'ok') {
        expect(inbox.rows.map((row) => row.id)).toEqual([prepared.opportunity.id]);
      }
    }
    const received = await db.select().from(schema.notifications)
      .where(eq(schema.notifications.recipientUserId, 'user-provider'));
    expect(received.filter((n) => n.title === 'New matched opportunity')).toEqual([
      expect.objectContaining({
        organizationId: 'org-provider',
        href: `/provider/workspace/opportunities?id=${prepared.opportunity.id}`
      })
    ]);
  });

});
