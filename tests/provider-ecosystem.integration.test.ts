import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { syncCategoryCatalog, syncProviderTypeCatalog } from '../database/src/catalog';
import {
  approveProjectAnalysis,
  submitProjectForAnalysis
} from '../database/src/analysis';
import {
  prepareOpportunityFromProject,
  publishOpportunity
} from '../database/src/opportunities';
import {
  createProviderPortfolioItem,
  listProviderPortfolio
} from '../database/src/provider-portfolio';
import {
  listVerificationDocumentsForOps,
  reviewProviderVerificationDocument,
  submitProviderVerificationDocument
} from '../database/src/provider-documents';
import { getListedProviderBySlug } from '../database/src/provider-public';
import { listAiOpportunityRecommendationsForProvider } from '../database/src/provider-recommendations';
import { getProviderWorkspaceOverview } from '../database/src/provider-overview';
import { getCeoIntelligenceSnapshot } from '../database/src/ceo-intelligence';
import { getPlatformAdminDirectory } from '../database/src/platform-admin';
import {
  saveProviderOnboardingStep,
  saveProviderProfile,
  transitionProviderProfile
} from '../database/src/providers';
import { createProject } from '../database/src/projects';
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

describe('provider ecosystem 2.0 slices', () => {
  let client: PGlite;
  let db: ReturnType<typeof drizzle<typeof schema>>;

  beforeEach(async () => {
    client = new PGlite();
    await applyMigrations(client);
    db = drizzle(client, { schema });
    await syncCategoryCatalog(db);
    await syncProviderTypeCatalog(db);
    await db.insert(schema.user).values([
      { id: 'user-owner', name: 'Amina Hassan', email: 'amina@example.test', emailVerified: true },
      { id: 'user-ops', name: 'Ops Lead', email: 'ops@example.test', emailVerified: true },
      { id: 'user-outsider', name: 'Outsider', email: 'out@example.test', emailVerified: true }
    ]);
    await db.insert(schema.organization).values([
      { id: 'org-customer', name: 'Buyer Co', slug: 'buyer-co', kind: 'customer', createdAt: new Date() },
      { id: 'org-provider', name: 'Cairo Cartons', slug: 'cairo-cartons', kind: 'provider', createdAt: new Date() },
      { id: 'org-platform', name: 'Blinkera Platform', slug: 'blinkera-platform', kind: 'platform', createdAt: new Date() }
    ]);
    await db.insert(schema.member).values([
      { id: 'm-customer', organizationId: 'org-customer', userId: 'user-owner', role: 'owner' },
      { id: 'm-provider', organizationId: 'org-provider', userId: 'user-owner', role: 'owner' },
      { id: 'm-ops', organizationId: 'org-platform', userId: 'user-ops', role: 'owner' },
      { id: 'm-out', organizationId: 'org-customer', userId: 'user-outsider', role: 'member' }
    ]);
  });

  afterEach(async () => {
    await client.close();
  });

  it('saves onboarding, portfolio, public profile, and ops verification without auto-listing', async () => {
    await expect(saveProviderOnboardingStep(db, {
      userId: 'user-owner',
      organizationId: 'org-provider',
      step: 'type',
      patch: {
        providerTypeSlug: 'manufacturer',
        legalName: 'Cairo Cartons SAE',
        websiteUrl: 'https://cairo-cartons.example',
        hqCountry: 'EG',
        hqCity: 'Cairo',
        yearEstablished: 2012,
        employeeBand: '21-50',
        summary: 'We manufacture and print export-ready carton packaging for food and industrial buyers across Egypt and the GCC.',
        serviceArea: 'Cairo'
      }
    })).resolves.toMatchObject({ status: 'saved' });

    await expect(saveProviderOnboardingStep(db, {
      userId: 'user-owner',
      organizationId: 'org-provider',
      step: 'services',
      patch: {
        serviceArea: 'Cairo',
        categorySlugs: ['packaging-and-printing'],
        capabilities: ['Carton printing', 'Export packing']
      }
    })).resolves.toMatchObject({ status: 'saved' });

    const portfolio = await createProviderPortfolioItem(db, {
      userId: 'user-owner',
      organizationId: 'org-provider',
      title: 'Export carton line',
      summary: 'Food-grade export cartons for a regional FMCG brand.',
      industry: 'Packaging',
      categorySlug: 'packaging-and-printing',
      role: 'Manufacturer',
      externalUrl: 'https://cairo-cartons.example/case',
      published: true
    });
    expect(portfolio.status).toBe('created');

    await expect(listProviderPortfolio(db, {
      userId: 'user-outsider',
      organizationId: 'org-provider'
    })).resolves.toEqual({ status: 'forbidden' });

    await expect(getListedProviderBySlug(db, { slug: 'cairo-cartons' })).resolves.toEqual({
      status: 'not_found'
    });

    await expect(transitionProviderProfile(db, {
      userId: 'user-owner',
      organizationId: 'org-provider',
      nextStatus: 'listed'
    })).resolves.toMatchObject({ status: 'updated' });

    const publicProfile = await getListedProviderBySlug(db, { slug: 'cairo-cartons' });
    expect(publicProfile.status).toBe('ok');
    if (publicProfile.status !== 'ok') {
      return;
    }
    expect(publicProfile.portfolio).toHaveLength(1);
    expect(publicProfile.reputation.averageRating).toBeNull();
    expect(publicProfile.reputation.reviewCount).toBe(0);
    expect(publicProfile.profile.verificationStatus).not.toBe('verified');

    const submitted = await submitProviderVerificationDocument(db, {
      userId: 'user-owner',
      organizationId: 'org-provider',
      documentKind: 'business_registration',
      title: 'Commercial register',
      storageRef: 's3://docs/register.pdf',
      notes: 'Scan attached'
    });
    expect(submitted.status).toBe('submitted');

    await expect(listVerificationDocumentsForOps(db, {
      userId: 'user-owner',
      limit: 20
    })).resolves.toEqual({ status: 'forbidden' });

    const queue = await listVerificationDocumentsForOps(db, { userId: 'user-ops', limit: 20 });
    expect(queue.status).toBe('ok');
    if (queue.status !== 'ok') {
      return;
    }
    expect(queue.rows).toHaveLength(1);

    await expect(reviewProviderVerificationDocument(db, {
      userId: 'user-ops',
      documentId: queue.rows[0]!.id,
      decision: 'accepted',
      reviewNotes: 'Matches registry extract'
    })).resolves.toMatchObject({ status: 'invalid' });

    const { uploadProviderFile } = await import('../database/src/provider-eco-profile');
    const previousSecret = process.env.BETTER_AUTH_SECRET;
    process.env.BETTER_AUTH_SECRET = 'test-secret-for-provider-document-encryption-only';
    try {
      await uploadProviderFile(db as unknown as import('../database/src/provider-eco-core').EcoDb,
        { userId: 'user-owner', organizationId: 'org-provider' },
        { entityType: 'documents', entityId: queue.rows[0]!.id, purpose: 'document', visibility: 'private' },
        { name: 'register.pdf', bytes: new Uint8Array(Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF')) });
    } finally {
      if (previousSecret === undefined) delete process.env.BETTER_AUTH_SECRET;
      else process.env.BETTER_AUTH_SECRET = previousSecret;
    }

    await expect(reviewProviderVerificationDocument(db, {
      userId: 'user-ops',
      documentId: queue.rows[0]!.id,
      decision: 'accepted',
      reviewNotes: 'Matches registry extract'
    })).resolves.toMatchObject({ status: 'reviewed', decision: 'accepted' });

    const verifiedPublic = await getListedProviderBySlug(db, { slug: 'cairo-cartons' });
    expect(verifiedPublic.status).toBe('ok');
    if (verifiedPublic.status === 'ok') {
      expect(verifiedPublic.profile.verificationStatus).toBe('verified');
      expect(verifiedPublic.profile.status).toBe('listed');
    }

    const overview = await getProviderWorkspaceOverview(db, {
      userId: 'user-owner',
      organizationId: 'org-provider'
    });
    expect(overview.status).toBe('ok');
    if (overview.status === 'ok') {
      expect(overview.metrics.portfolioItems).toBeGreaterThanOrEqual(1);
      expect(overview.metrics.verificationDocuments).toBeGreaterThanOrEqual(1);
      expect(overview.metrics.verificationStatus).toBe('verified');
    }
  });

  it('returns labeled deterministic opportunity recommendations for matched providers', async () => {
    const created = await createProject(db, {
      userId: 'user-owner',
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
      userId: 'user-owner',
      organizationId: 'org-customer',
      projectId: created.project.id
    })).resolves.toMatchObject({ status: 'analyzed' });
    // Fixture: pre-gate legacy project so approval is not blocked (fee gate covered by buyer-service-fee-gate.test.ts).
    await db.update(schema.projects).set({ buyerServiceFeeStatus: 'not_required_legacy' }).where(eq(schema.projects.id, created.project.id));
    await expect(approveProjectAnalysis(db, {
      userId: 'user-owner',
      organizationId: 'org-customer',
      projectId: created.project.id
    })).resolves.toMatchObject({ status: 'approved' });

    await expect(saveProviderProfile(db, {
      userId: 'user-owner',
      organizationId: 'org-provider',
      summary: 'We print export cartons for manufacturers across Egypt with consistent lead times.',
      serviceArea: 'Cairo',
      categorySlugs: ['packaging-and-printing'],
      capabilities: ['Carton printing'],
      providerTypeSlug: 'manufacturer'
    })).resolves.toMatchObject({ status: 'saved' });
    await expect(transitionProviderProfile(db, {
      userId: 'user-owner',
      organizationId: 'org-provider',
      nextStatus: 'listed'
    })).resolves.toMatchObject({ status: 'updated' });

    const requirements = await db.select().from(schema.projectRequirements)
      .where(eq(schema.projectRequirements.projectId, created.project.id));
    const requirement = requirements.find((row) => row.categorySlug === 'packaging-and-printing')
      ?? requirements[0]!;

    const prepared = await prepareOpportunityFromProject(db, {
      userId: 'user-ops',
      projectId: created.project.id,
      requirementId: requirement.id
    });
    expect(prepared.status).toBe('created');
    if (prepared.status !== 'created') {
      return;
    }

    await expect(publishOpportunity(db, {
      userId: 'user-ops',
      opportunityId: prepared.opportunity.id
    })).resolves.toMatchObject({ status: 'published' });

    const recs = await listAiOpportunityRecommendationsForProvider(db, {
      userId: 'user-owner',
      organizationId: 'org-provider',
      limit: 10
    });
    expect(recs.status).toBe('ok');
    if (recs.status !== 'ok') {
      return;
    }
    expect(['deterministic_dev', 'hybrid_embedding']).toContain(recs.adapter);
    expect(recs.honesty).toMatch(/not predicted win rate/i);
    expect(recs.recommendations.length).toBeGreaterThanOrEqual(1);
    expect(recs.recommendations[0]?.matchScore).toBeGreaterThanOrEqual(40);
  });

  it('exposes CEO intelligence counts without inventing GMV', async () => {
    await expect(getCeoIntelligenceSnapshot(db, { userId: 'user-owner' })).resolves.toEqual({
      status: 'forbidden'
    });

    const snapshot = await getCeoIntelligenceSnapshot(db, { userId: 'user-ops' });
    expect(snapshot.status).toBe('ok');
    if (snapshot.status !== 'ok') {
      return;
    }
    expect(snapshot.honesty).toMatch(/no gmv/i);
    expect(snapshot.metrics.providerOrganizations).toBeGreaterThanOrEqual(1);
    expect(snapshot.metrics.customerOrganizations).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(snapshot.metrics)).not.toMatch(/gmv|projectedRevenue|winRate/i);
    expect(snapshot.funnel.honesty).toMatch(/not forecasts/i);
    expect(snapshot.breakdowns.opportunitiesByStatus).toMatchObject({
      draft: expect.any(Number),
      published: expect.any(Number),
      closed: expect.any(Number),
      cancelled: expect.any(Number)
    });
    expect(snapshot.ledger.honesty).toMatch(/earned commission|gmv|collected/i);
    expect(snapshot.ledger.entryCount).toBeGreaterThanOrEqual(0);
    expect(Array.isArray(snapshot.ledger.byCurrency)).toBe(true);
    expect(snapshot.recentActivity.weeks).toHaveLength(4);
    expect(snapshot.recentActivity.honesty).toMatch(/not a forecast|gmv trend/i);
    expect(snapshot.insights.honesty.toLowerCase()).toMatch(/do not invent|revenue|win rates/);
    expect(snapshot.insights.narrative.toLowerCase()).toContain('gmv');
  });

  it('exposes a read-only platform admin directory for ops', async () => {
    await expect(getPlatformAdminDirectory(db, { userId: 'user-owner' })).resolves.toEqual({
      status: 'forbidden'
    });
    const directory = await getPlatformAdminDirectory(db, { userId: 'user-ops' });
    expect(directory.status).toBe('ok');
    if (directory.status !== 'ok') {
      return;
    }
    expect(directory.honesty).toMatch(/^Live directory from the platform database\./);
    expect(directory.totals.providers).toBeGreaterThanOrEqual(1);
    expect(directory.organizations.length).toBeGreaterThanOrEqual(1);
    expect(directory.users.length).toBeGreaterThanOrEqual(1);
  });
});
