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
  prepareOpportunityFromProject,
  publishOpportunity
} from '../database/src/opportunities';
import { createProject } from '../database/src/projects';
import {
  evaluateProposalForOps,
  listCustomerRecommendations,
  shortlistProposalForOps,
  submitProposal,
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

describe('shortlist → buyer recommendations', () => {
  let client: PGlite;
  let db: ReturnType<typeof drizzle<typeof schema>>;

  beforeEach(async () => {
    client = new PGlite();
    await applyMigrations(client);
    db = drizzle(client, { schema });
    await syncCategoryCatalog(db);
    await syncProviderTypeCatalog(db);
    await db.insert(schema.user).values([
      { id: 'user-customer', name: 'Buyer', email: 'buyer@example.test', emailVerified: true },
      { id: 'user-provider', name: 'Provider', email: 'provider@example.test', emailVerified: true },
      { id: 'user-staff', name: 'Ops', email: 'ops@example.test', emailVerified: true }
    ]);
    await db.insert(schema.organization).values([
      { id: 'org-customer', name: 'Buyer Co', slug: 'buyer-co', kind: 'customer', createdAt: new Date() },
      { id: 'org-provider', name: 'Provider Co', slug: 'provider-co', kind: 'provider', createdAt: new Date() },
      { id: 'org-platform', name: 'Blinkera Platform', slug: 'blinkera-platform', kind: 'platform', createdAt: new Date() }
    ]);
    await db.insert(schema.member).values([
      { id: 'm-customer', organizationId: 'org-customer', userId: 'user-customer', role: 'owner' },
      { id: 'm-provider', organizationId: 'org-provider', userId: 'user-provider', role: 'owner' },
      { id: 'm-staff', organizationId: 'org-platform', userId: 'user-staff', role: 'admin' }
    ]);
  });

  afterEach(async () => {
    await client.close();
  });

  it('surfaces shortlisted offers on the customer recommendations feed with a notification', async () => {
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

    const [requirement] = await db.select().from(schema.projectRequirements)
      .where(eq(schema.projectRequirements.projectId, created.project.id));
    expect(requirement).toBeTruthy();

    const prepared = await prepareOpportunityFromProject(db, {
      userId: 'user-staff',
      projectId: created.project.id,
      requirementId: requirement!.id,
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

    const draft = await upsertProposalDraft(db, {
      userId: 'user-provider',
      organizationId: 'org-provider',
      opportunityId: prepared.opportunity.id,
      title: 'Carton supply offer',
      summary: 'We can deliver export cartons in four weeks with printed samples first.',
      priceAmount: '25000.00',
      currency: 'EGP',
      deliveryTimeline: '4 weeks',
      commercialTerms: 'Net 30 after delivery confirmation.'
    });
    expect(draft.status).toBe('saved');
    if (draft.status !== 'saved') {
      return;
    }

    await expect(submitProposal(db, {
      userId: 'user-provider',
      organizationId: 'org-provider',
      proposalId: draft.proposalId
    })).resolves.toMatchObject({ status: 'submitted' });

    await expect(listCustomerRecommendations(db, {
      userId: 'user-customer',
      organizationId: 'org-customer',
      limit: 20
    })).resolves.toMatchObject({ status: 'ok', rows: [] });

    await expect(evaluateProposalForOps(db, {
      userId: 'user-staff',
      proposalId: draft.proposalId
    })).resolves.toMatchObject({ status: 'evaluated' });

    await expect(shortlistProposalForOps(db, {
      userId: 'user-staff',
      proposalId: draft.proposalId,
      reason: 'Strong category fit and clear delivery plan for this packaging need.'
    })).resolves.toMatchObject({ status: 'shortlisted' });

    const recommendations = await listCustomerRecommendations(db, {
      userId: 'user-customer',
      organizationId: 'org-customer',
      projectId: created.project.id,
      limit: 20
    });
    expect(recommendations.status).toBe('ok');
    if (recommendations.status !== 'ok') {
      return;
    }
    expect(recommendations.rows).toEqual([
      expect.objectContaining({
        proposalId: draft.proposalId,
        projectId: created.project.id,
        providerName: 'Provider Co',
        shortlistReason: expect.stringContaining('category fit')
      })
    ]);

    const notices = await db.select().from(schema.notifications)
      .where(eq(schema.notifications.recipientUserId, 'user-customer'));
    expect(notices).toEqual(expect.arrayContaining([
      expect.objectContaining({
        kind: 'proposal_shortlisted',
        organizationId: 'org-customer',
        href: `/recommendations?projectId=${created.project.id}`
      })
    ]));
  });
});
