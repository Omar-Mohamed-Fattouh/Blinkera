import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { rankOpportunityProposalsForOps } from '../database/src/proposal-ranking';
import * as s from '../database/src/schema';
import { scoreProposalDeterministic } from '../shared/domain/src/proposal-scoring';
import { rankProposalsForOpportunity } from '../shared/domain/src/proposal-ranking';

describe('batched proposal ranking', () => {
  let client: PGlite;
  let db: ReturnType<typeof drizzle<typeof s>>;
  const queries: string[] = [];

  beforeAll(async () => {
    client = new PGlite();
    const dir = join(process.cwd(), 'database', 'drizzle');
    for (const file of readdirSync(dir).filter((n) => /^\d+_.*\.sql$/.test(n)).sort()) {
      await client.exec(readFileSync(join(dir, file), 'utf8'));
    }
    db = drizzle(client, { schema: s, logger: { logQuery(query) { queries.push(query); } } });
    await db.insert(s.user).values([
      { id: 'ops', name: 'Ops', email: 'ops@example.test' },
      { id: 'buyer', name: 'Buyer', email: 'buyer@example.test' }
    ]);
    await db.insert(s.organization).values([
      { id: 'ops-org', name: 'Ops', slug: 'ops-org', kind: 'platform', createdAt: new Date() },
      { id: 'buyer-org', name: 'Buyer', slug: 'buyer-org', kind: 'customer', createdAt: new Date() }
    ]);
    await db.insert(s.member).values([
      { id: 'm-ops', organizationId: 'ops-org', userId: 'ops', role: 'owner' },
      { id: 'm-buyer', organizationId: 'buyer-org', userId: 'buyer', role: 'owner' }
    ]);
    await db.insert(s.categories).values({ slug: 'ranking-test', label: 'Ranking test' });
  }, 120000);

  afterAll(async () => { await client?.close(); });

  it('preserves scores, latest evaluations, provider statistics, and authorization', async () => {
    const [project] = await db.insert(s.projects).values({
      organizationId: 'buyer-org', createdByUserId: 'buyer', name: 'Project', objective: 'Build a service'
    }).returning();
    const [opportunity, empty] = await db.insert(s.opportunities).values([
      { projectId: project!.id, title: 'Opportunity', publicBrief: 'Brief', categorySlug: 'ranking-test', createdByUserId: 'buyer' },
      { projectId: project!.id, title: 'Empty', publicBrief: 'Brief', createdByUserId: 'buyer' }
    ]).returning();

    const proposalIds: string[] = [];
    const statuses = ['submitted', 'submitted', 'submitted', 'draft', 'withdrawn'];
    for (let i = 0; i < statuses.length; i++) {
      const provider = `provider-${i}`;
      await db.insert(s.organization).values({
        id: provider, name: provider, slug: provider, kind: 'provider', createdAt: new Date()
      });
      const [proposal] = await db.insert(s.proposals).values({
        opportunityId: opportunity!.id,
        providerOrganizationId: provider,
        createdByUserId: 'ops',
        status: statuses[i]!,
        updatedAt: new Date(Date.UTC(2026, 0, 1, 0, 10 - i))
      }).returning();
      proposalIds.push(proposal!.id);
      await db.insert(s.proposalVersions).values({
        proposalId: proposal!.id,
        versionNumber: 1,
        title: `Proposal ${i}`,
        summary: 'A detailed proposal for delivering the requested service.',
        priceAmount: String(100 + i * 50),
        deliveryTimeline: 'Two weeks',
        createdByUserId: 'ops'
      });
    }

    await db.insert(s.providerProfiles).values([
      { organizationId: 'provider-0', status: 'listed', verificationStatus: 'verified', updatedByUserId: 'ops' },
      { organizationId: 'provider-1', status: 'draft', verificationStatus: 'unverified', updatedByUserId: 'ops' }
    ]);
    await db.insert(s.providerProfileCategories).values({ organizationId: 'provider-0', categorySlug: 'ranking-test' });

    const agreementBase = {
      proposalId: proposalIds[0]!,
      title: 'Agreement',
      scopeSummary: 'Scope',
      commercialTerms: 'Terms',
      customerPartyName: 'Buyer',
      providerPartyName: 'Provider',
      intermediaryDisclosure: 'Disclosure',
      createdByUserId: 'ops'
    };
    const agreementRows = await db.insert(s.agreements).values([
      { ...agreementBase, versionNumber: 1, status: 'recorded' },
      { ...agreementBase, versionNumber: 2, status: 'recorded' },
      { ...agreementBase, versionNumber: 3, status: 'draft' },
      { ...agreementBase, proposalId: proposalIds[1]!, versionNumber: 1, status: 'cancelled' }
    ]).returning();
    await db.insert(s.providerReviews).values([
      {
        providerOrganizationId: 'provider-0', customerOrganizationId: 'buyer-org',
        agreementId: agreementRows[0]!.id, rating: 5, createdByUserId: 'buyer'
      },
      {
        providerOrganizationId: 'provider-0', customerOrganizationId: 'buyer-org',
        agreementId: agreementRows[1]!.id, rating: 4, createdByUserId: 'buyer', published: false
      }
    ]);
    await db.insert(s.proposalEvaluations).values([
      {
        proposalId: proposalIds[1]!, proposalVersion: 1, adapter: 'deterministic_dev',
        totalScore: 20, criteriaJson: '[]', risksJson: '["old"]', summary: 'Old',
        createdByUserId: 'ops', createdAt: new Date('2026-01-01T00:00:00Z')
      },
      {
        proposalId: proposalIds[1]!, proposalVersion: 1, adapter: 'deterministic_dev',
        totalScore: 80, criteriaJson: '[]', risksJson: '["latest"]', summary: 'Latest',
        createdByUserId: 'ops', createdAt: new Date('2026-01-02T00:00:00Z')
      }
    ]);

    queries.length = 0;
    const result = await rankOpportunityProposalsForOps(db, { userId: 'ops', opportunityId: opportunity!.id });
    if (result.status !== 'ok') throw new Error('Expected ranking');
    expect(result.proposals.map((p) => p.proposalId)).toEqual(proposalIds.slice(0, 3));
    expect(result.proposals[0]).toMatchObject({
      providerVerificationStatus: 'verified',
      providerReviewAverage: 4.5,
      providerReviewCount: 2,
      providerCompletedAgreementCount: 2
    });
    expect(result.proposals[1]).toMatchObject({
      providerVerificationStatus: 'unverified',
      providerReviewAverage: null,
      providerReviewCount: 0,
      providerCompletedAgreementCount: 0,
      score: { totalScore: 80, criteria: [], risks: ['latest'] }
    });
    expect(result.proposals[2]).toMatchObject({
      providerVerificationStatus: null,
      providerReviewAverage: null,
      providerReviewCount: 0,
      providerCompletedAgreementCount: 0
    });

    for (const i of [0, 2]) {
      const expected = scoreProposalDeterministic({
        summary: 'A detailed proposal for delivering the requested service.',
        priceAmount: String(100 + i * 50),
        currency: 'EGP',
        deliveryTimeline: 'Two weeks',
        commercialTerms: '',
        peerPriceAmounts: ['100', '150', '200'].filter((amount) => amount !== String(100 + i * 50)),
        providerListed: i === 0,
        providerCategoryMatch: i === 0,
        opportunityCategorySlug: 'ranking-test',
        providerVerificationStatus: i === 0 ? 'verified' : null,
        providerReviewAverage: i === 0 ? 4.5 : null,
        providerReviewCount: i === 0 ? 2 : 0,
        providerCompletedAgreementCount: i === 0 ? 2 : 0
      });
      expect(result.proposals[i]?.score).toEqual({
        totalScore: expected.totalScore, criteria: expected.criteria, risks: expected.risks
      });
    }
    expect(result.ranking).toEqual(rankProposalsForOpportunity(result.proposals.map((p) => ({
      proposalId: p.proposalId,
      providerName: p.providerName,
      priceAmount: p.priceAmount,
      currency: p.currency,
      deliveryTimeline: p.deliveryTimeline,
      summary: p.summary,
      score: p.score,
      categorySlug: 'ranking-test',
      providerVerificationStatus: p.providerVerificationStatus,
      providerReviewAverage: p.providerReviewAverage,
      providerReviewCount: p.providerReviewCount,
      providerCompletedAgreementCount: p.providerCompletedAgreementCount
    }))));

    for (const table of ['provider_profiles', 'provider_profile_categories', 'provider_reviews', 'agreements', 'proposal_evaluations']) {
      expect(queries.filter((q) => q.includes(`from "${table}"`))).toHaveLength(1);
    }

    await expect(rankOpportunityProposalsForOps(db, { userId: 'buyer', opportunityId: opportunity!.id }))
      .resolves.toEqual({ status: 'forbidden' });
    await expect(rankOpportunityProposalsForOps(db, { userId: 'ops', opportunityId: randomUUID() }))
      .resolves.toEqual({ status: 'not_found' });
    const emptyResult = await rankOpportunityProposalsForOps(db, { userId: 'ops', opportunityId: empty!.id });
    expect(emptyResult).toMatchObject({ status: 'ok', proposals: [] });
  });
});
