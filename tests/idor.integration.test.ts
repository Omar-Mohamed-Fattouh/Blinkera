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
import {
  createProject,
  getProject,
  transitionProject
} from '../database/src/projects';
import {
  getProviderProposal,
  listCustomerRecommendations,
  listProviderProposals,
  upsertProposalDraft
} from '../database/src/proposals';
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

/**
 * BL-009: systematic cross-tenant / wrong-kind IDOR checks against database authorize helpers.
 * Foreign organization IDs and swapped kinds must resolve to forbidden or not_found — never data.
 */
describe('cross-tenant IDOR authorization', () => {
  let client: PGlite;
  let db: ReturnType<typeof drizzle<typeof schema>>;

  beforeEach(async () => {
    client = new PGlite();
    await applyMigrations(client);
    db = drizzle(client, { schema });
    await syncCategoryCatalog(db);
    await syncProviderTypeCatalog(db);
    await db.insert(schema.user).values([
      { id: 'user-customer-a', name: 'Buyer A', email: 'buyer-a@example.test', emailVerified: true },
      { id: 'user-customer-b', name: 'Buyer B', email: 'buyer-b@example.test', emailVerified: true },
      { id: 'user-provider-a', name: 'Provider A', email: 'provider-a@example.test', emailVerified: true },
      { id: 'user-provider-b', name: 'Provider B', email: 'provider-b@example.test', emailVerified: true },
      { id: 'user-staff', name: 'Ops', email: 'ops@example.test', emailVerified: true }
    ]);
    await db.insert(schema.organization).values([
      { id: 'org-customer-a', name: 'Buyer A Co', slug: 'buyer-a', kind: 'customer', createdAt: new Date() },
      { id: 'org-customer-b', name: 'Buyer B Co', slug: 'buyer-b', kind: 'customer', createdAt: new Date() },
      { id: 'org-provider-a', name: 'Provider A Co', slug: 'provider-a', kind: 'provider', createdAt: new Date() },
      { id: 'org-provider-b', name: 'Provider B Co', slug: 'provider-b', kind: 'provider', createdAt: new Date() },
      { id: 'org-platform', name: 'Blinkera Platform', slug: 'blinkera-platform', kind: 'platform', createdAt: new Date() }
    ]);
    await db.insert(schema.member).values([
      { id: 'm-ca', organizationId: 'org-customer-a', userId: 'user-customer-a', role: 'owner' },
      { id: 'm-cb', organizationId: 'org-customer-b', userId: 'user-customer-b', role: 'owner' },
      { id: 'm-pa', organizationId: 'org-provider-a', userId: 'user-provider-a', role: 'owner' },
      { id: 'm-pb', organizationId: 'org-provider-b', userId: 'user-provider-b', role: 'owner' },
      { id: 'm-ops', organizationId: 'org-platform', userId: 'user-staff', role: 'admin' }
    ]);
  });

  afterEach(async () => {
    await client.close();
  });

  it('rejects project create/read/update when org id belongs to another tenant or wrong kind', async () => {
    const created = await createProject(db, {
      userId: 'user-customer-a',
      organizationId: 'org-customer-a',
      name: 'Private brief',
      objective: 'Should stay inside buyer A.',
      budget: 'EGP 10000',
      deadline: 'May'
    });
    expect(created.status).toBe('created');
    if (created.status !== 'created') {
      return;
    }

    await expect(createProject(db, {
      userId: 'user-customer-b',
      organizationId: 'org-customer-a',
      name: 'Hijack',
      objective: 'Must not land in A.',
      budget: '',
      deadline: ''
    })).resolves.toEqual({ status: 'forbidden' });

    await expect(createProject(db, {
      userId: 'user-provider-a',
      organizationId: 'org-provider-a',
      name: 'Provider cannot create projects',
      objective: 'Wrong kind.',
      budget: '',
      deadline: ''
    })).resolves.toEqual({ status: 'forbidden' });

    await expect(getProject(db, {
      userId: 'user-customer-b',
      organizationId: 'org-customer-b',
      projectId: created.project.id
    })).resolves.toMatchObject({ status: 'not_found' });

    await expect(getProject(db, {
      userId: 'user-customer-b',
      organizationId: 'org-customer-a',
      projectId: created.project.id
    })).resolves.toEqual({ status: 'forbidden' });

    await expect(transitionProject(db, {
      userId: 'user-customer-b',
      organizationId: 'org-customer-a',
      projectId: created.project.id,
      nextStatus: 'submitted'
    })).resolves.toEqual({ status: 'forbidden' });
  });

  it('keeps provider opportunity inbox and proposals isolated across providers', async () => {
    const created = await createProject(db, {
      userId: 'user-customer-a',
      organizationId: 'org-customer-a',
      name: 'Packaging need',
      objective: 'Find a packaging partner for export cartons.',
      budget: 'EGP 40000',
      deadline: 'June'
    });
    expect(created.status).toBe('created');
    if (created.status !== 'created') {
      return;
    }

    await expect(submitProjectForAnalysis(db, {
      userId: 'user-customer-a',
      organizationId: 'org-customer-a',
      projectId: created.project.id
    })).resolves.toMatchObject({ status: 'analyzed' });
    // Fixture: pre-gate legacy project so approval is not blocked (fee gate covered by buyer-service-fee-gate.test.ts).
    await db.update(schema.projects).set({ buyerServiceFeeStatus: 'not_required_legacy' }).where(eq(schema.projects.id, created.project.id));
    await expect(approveProjectAnalysis(db, {
      userId: 'user-customer-a',
      organizationId: 'org-customer-a',
      projectId: created.project.id
    })).resolves.toMatchObject({ status: 'approved' });

    const requirements = await db.select().from(schema.projectRequirements);
    const requirement = requirements.find((row) => row.projectId === created.project.id)!;

    const prepared = await prepareOpportunityFromProject(db, {
      userId: 'user-staff',
      projectId: created.project.id,
      requirementId: requirement.id,
      categorySlug: 'packaging-and-printing'
    });
    expect(prepared.status).toBe('created');
    if (prepared.status !== 'created') {
      return;
    }
    await expect(publishOpportunity(db, {
      userId: 'user-staff',
      opportunityId: prepared.opportunity.id
    })).resolves.toMatchObject({ status: 'published' });

    for (const orgId of ['org-provider-a', 'org-provider-b'] as const) {
      const userId = orgId === 'org-provider-a' ? 'user-provider-a' : 'user-provider-b';
      await expect(saveProviderProfile(db, {
        userId,
        organizationId: orgId,
        summary: 'We print export cartons.',
        serviceArea: 'Cairo',
        categorySlugs: ['packaging-and-printing'],
        capabilities: ['Carton printing']
      })).resolves.toMatchObject({ status: 'saved' });
      await expect(transitionProviderProfile(db, {
        userId,
        organizationId: orgId,
        nextStatus: 'listed'
      })).resolves.toMatchObject({ status: 'updated' });
    }

    await expect(listMatchedOpportunitiesForProvider(db, {
      userId: 'user-customer-a',
      organizationId: 'org-customer-a',
      limit: 20
    })).resolves.toEqual({ status: 'forbidden' });

    await expect(getMatchedOpportunityForProvider(db, {
      userId: 'user-provider-b',
      organizationId: 'org-provider-a',
      opportunityId: prepared.opportunity.id
    })).resolves.toEqual({ status: 'forbidden' });

    const draft = await upsertProposalDraft(db, {
      userId: 'user-provider-a',
      organizationId: 'org-provider-a',
      opportunityId: prepared.opportunity.id,
      title: 'Carton offer',
      summary: 'We can deliver export cartons in 4 weeks with samples first.',
      priceAmount: '25000.00',
      currency: 'EGP',
      deliveryTimeline: '4 weeks',
      commercialTerms: 'Net 30 after delivery confirmation.'
    });
    expect(draft.status).toBe('saved');
    if (draft.status !== 'saved') {
      return;
    }

    await expect(upsertProposalDraft(db, {
      userId: 'user-provider-b',
      organizationId: 'org-provider-b',
      opportunityId: prepared.opportunity.id,
      title: 'Should not overwrite A',
      summary: 'Cross-tenant draft attempt must fail authorization paths.',
      priceAmount: '1.00',
      currency: 'EGP',
      deliveryTimeline: '1 week',
      commercialTerms: 'None'
    })).resolves.toMatchObject({ status: 'saved' });

    await expect(getProviderProposal(db, {
      userId: 'user-provider-b',
      organizationId: 'org-provider-b',
      proposalId: draft.proposalId
    })).resolves.toMatchObject({ status: 'not_found' });

    await expect(getProviderProposal(db, {
      userId: 'user-provider-b',
      organizationId: 'org-provider-a',
      proposalId: draft.proposalId
    })).resolves.toEqual({ status: 'forbidden' });

    const listB = await listProviderProposals(db, {
      userId: 'user-provider-b',
      organizationId: 'org-provider-b',
      limit: 20
    });
    expect(listB.status).toBe('ok');
    if (listB.status === 'ok') {
      expect(listB.rows.every((row) => row.id !== draft.proposalId)).toBe(true);
    }

    await expect(listCustomerRecommendations(db, {
      userId: 'user-customer-b',
      organizationId: 'org-customer-b',
      limit: 20
    })).resolves.toMatchObject({ status: 'ok' });

    await expect(listCustomerRecommendations(db, {
      userId: 'user-customer-b',
      organizationId: 'org-customer-a',
      limit: 20
    })).resolves.toEqual({ status: 'forbidden' });
  });
});
