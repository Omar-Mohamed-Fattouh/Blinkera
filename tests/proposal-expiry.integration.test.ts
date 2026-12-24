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
  expireDueProposals,
  shortlistProposalForOps,
  submitProposal,
  upsertProposalDraft,
  withdrawProposal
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

async function seedPublishedPackagingOpportunity(
  db: ReturnType<typeof drizzle<typeof schema>>,
  projectName: string
) {
  const created = await createProject(db, {
    userId: 'user-customer',
    organizationId: 'org-customer',
    name: projectName,
    objective: 'Find a packaging partner for export cartons.',
    budget: 'EGP 40000',
    deadline: 'June'
  });
  expect(created.status).toBe('created');
  if (created.status !== 'created') {
    throw new Error('project create failed');
  }

  await expect(submitProjectForAnalysis(db, {
    userId: 'user-customer',
    organizationId: 'org-customer',
    projectId: created.project.id
  })).resolves.toMatchObject({ status: 'analyzed' });
  // Fixture: pre-gate legacy project so approval is not blocked (fee gate covered by buyer-service-fee-gate.test.ts).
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
    throw new Error('opportunity prepare failed');
  }
  await expect(publishOpportunity(db, {
    userId: 'user-staff',
    opportunityId: prepared.opportunity.id
  })).resolves.toMatchObject({ status: 'published' });

  return prepared.opportunity.id;
}

describe('proposal expiry and shortlist withdrawal (MDB-012)', () => {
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
  });

  afterEach(async () => {
    await client.close();
  });

  it('sets expiresAt on submit and expires due open proposals', async () => {
    const opportunityId = await seedPublishedPackagingOpportunity(db, 'Export cartons A');

    const draft = await upsertProposalDraft(db, {
      userId: 'user-provider',
      organizationId: 'org-provider',
      opportunityId,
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

    const [afterSubmit] = await db.select({
      expiresAt: schema.proposals.expiresAt
    }).from(schema.proposals).where(eq(schema.proposals.id, draft.proposalId));
    expect(afterSubmit?.expiresAt).toBeTruthy();

    await db.update(schema.proposals)
      .set({ expiresAt: new Date('2020-01-01T00:00:00.000Z') })
      .where(eq(schema.proposals.id, draft.proposalId));

    await expect(expireDueProposals(db, {
      now: new Date('2026-01-01T00:00:00.000Z')
    })).resolves.toMatchObject({ expiredCount: 1 });

    const [afterExpire] = await db.select({
      status: schema.proposals.status
    }).from(schema.proposals).where(eq(schema.proposals.id, draft.proposalId));
    expect(afterExpire?.status).toBe('expired');
  });

  it('allows provider withdrawal after shortlist before acceptance', async () => {
    const opportunityId = await seedPublishedPackagingOpportunity(db, 'Export cartons B');

    const draft = await upsertProposalDraft(db, {
      userId: 'user-provider',
      organizationId: 'org-provider',
      opportunityId,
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
    await expect(evaluateProposalForOps(db, {
      userId: 'user-staff',
      proposalId: draft.proposalId
    })).resolves.toMatchObject({ status: 'evaluated' });
    await expect(shortlistProposalForOps(db, {
      userId: 'user-staff',
      proposalId: draft.proposalId,
      reason: 'Strong category fit and clear delivery plan for this packaging need.'
    })).resolves.toMatchObject({ status: 'shortlisted' });
    await expect(withdrawProposal(db, {
      userId: 'user-provider',
      organizationId: 'org-provider',
      proposalId: draft.proposalId
    })).resolves.toMatchObject({ status: 'withdrawn' });
  });
});
