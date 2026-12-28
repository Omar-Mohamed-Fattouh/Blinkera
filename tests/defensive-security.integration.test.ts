import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  authorizeDiscoveryResearch,
  gatherAndStoreResearch,
  getBuyerProjectAssistContext,
  getProviderProposalDraftContext,
  listAiMemoryItems,
  recordAiUserFeedback,
  saveProviderProposalDraft,
  upsertAiMemoryItem
} from '../database/src/ai-platform';
import { submitProjectForAnalysis } from '../database/src/analysis';
import { syncCategoryCatalog, syncProviderTypeCatalog } from '../database/src/catalog';
import { removeOrganizationMember } from '../database/src/membership';
import { publishOpportunity } from '../database/src/opportunities';
import { createProject, transitionProject } from '../database/src/projects';
import { providerOpportunityRequirements } from '../database/src/provider-ecosystem-schema';
import * as schema from '../database/src/schema';

describe('defensive project and AI access controls', () => {
  let client: PGlite;
  let db: ReturnType<typeof drizzle<typeof schema>>;
  let projectId: string;

  beforeAll(async () => {
    client = new PGlite();
    const directory = join(process.cwd(), 'database', 'drizzle');
    for (const file of readdirSync(directory).filter((name) => /^\d+_.*\.sql$/.test(name)).sort()) {
      await client.exec(readFileSync(join(directory, file), 'utf8'));
    }
    db = drizzle(client, { schema });
    await syncCategoryCatalog(db);
    await syncProviderTypeCatalog(db);
    const users = ['buyer', 'colleague', 'provider-a', 'provider-b', 'staff'];
    await db.insert(schema.user).values(users.map((id) => ({
      id, name: id, email: `${id}@example.test`, emailVerified: true
    })));
    await db.insert(schema.organization).values([
      { id: 'org-buyer', name: 'Buyer', slug: 'buyer', kind: 'customer', createdAt: new Date() },
      { id: 'org-a', name: 'Provider A', slug: 'provider-a', kind: 'provider', createdAt: new Date() },
      { id: 'org-b', name: 'Provider B', slug: 'provider-b', kind: 'provider', createdAt: new Date() },
      { id: 'org-staff', name: 'Staff', slug: 'staff', kind: 'platform', createdAt: new Date() }
    ]);
    await db.insert(schema.member).values([
      { id: 'm-buyer', organizationId: 'org-buyer', userId: 'buyer', role: 'owner' },
      { id: 'm-a', organizationId: 'org-a', userId: 'provider-a', role: 'owner' },
      { id: 'm-b', organizationId: 'org-b', userId: 'provider-b', role: 'owner' },
      { id: 'm-staff', organizationId: 'org-staff', userId: 'staff', role: 'admin' }
    ]);
  });

  afterAll(async () => {
    await client.close();
  });

  beforeEach(async () => {
    const created = await createProject(db, {
      userId: 'buyer',
      organizationId: 'org-buyer',
      name: 'Export cartons',
      objective: 'Find a packaging partner for export cartons.',
      budget: 'EGP 40000',
      deadline: 'June'
    });
    if (created.status !== 'created') throw new Error('Could not create project fixture.');
    projectId = created.project.id;
  });

  const buyer = () => ({ userId: 'buyer', organizationId: 'org-buyer', projectId });
  const setProject = (values: Partial<typeof schema.projects.$inferInsert>) =>
    db.update(schema.projects).set(values).where(eq(schema.projects.id, projectId));

  async function opportunity(status: 'draft' | 'published') {
    const [row] = await db.insert(schema.opportunities).values({
      projectId,
      title: 'Export cartons',
      publicBrief: 'Packaging partner needed.',
      status,
      categorySlug: 'packaging-and-printing',
      createdByUserId: 'staff'
    }).returning();
    return row!.id;
  }

  it('requires a verified fee and an analysis before approval and later transitions', async () => {
    await setProject({ status: 'awaiting_review', buyerServiceFeeStatus: 'required' });
    await expect(transitionProject(db, { ...buyer(), nextStatus: 'approved' }))
      .resolves.toMatchObject({ status: 'payment_required' });

    await setProject({ buyerServiceFeeStatus: 'paid' });
    await expect(transitionProject(db, { ...buyer(), nextStatus: 'approved' }))
      .resolves.toMatchObject({ status: 'payment_required' });

    await setProject({ buyerServiceFeeStatus: 'not_required_legacy' });
    await expect(transitionProject(db, { ...buyer(), nextStatus: 'approved' }))
      .resolves.toMatchObject({ status: 'invalid_transition' });

    await setProject({ status: 'draft' });
    await expect(submitProjectForAnalysis(db, buyer())).resolves.toMatchObject({ status: 'analyzed' });
    await expect(transitionProject(db, { ...buyer(), nextStatus: 'approved' }))
      .resolves.toMatchObject({ status: 'updated', project: { status: 'approved' } });

    await setProject({ buyerServiceFeeStatus: 'refunded' });
    await expect(transitionProject(db, { ...buyer(), nextStatus: 'active' }))
      .resolves.toMatchObject({ status: 'payment_required' });
    await setProject({ status: 'active' });
    await expect(transitionProject(db, { ...buyer(), nextStatus: 'completed' }))
      .resolves.toMatchObject({ status: 'payment_required' });

    await setProject({ status: 'approved', buyerServiceFeeStatus: 'not_required_legacy' });
    await expect(transitionProject(db, { ...buyer(), nextStatus: 'active' }))
      .resolves.toMatchObject({ status: 'updated' });
    await expect(transitionProject(db, { ...buyer(), nextStatus: 'completed' }))
      .resolves.toMatchObject({ status: 'updated' });
  });

  it('allows cancellation without payment and rechecks the fee before publishing', async () => {
    await setProject({ status: 'approved', buyerServiceFeeStatus: 'required' });
    const opportunityId = await opportunity('draft');
    await expect(publishOpportunity(db, { userId: 'staff', opportunityId }))
      .resolves.toEqual({ status: 'invalid_project', reason: 'payment_required' });
    const [unchanged] = await db.select().from(schema.opportunities)
      .where(eq(schema.opportunities.id, opportunityId));
    expect(unchanged?.status).toBe('draft');

    await expect(transitionProject(db, { ...buyer(), nextStatus: 'cancelled' }))
      .resolves.toMatchObject({ status: 'updated', project: { status: 'cancelled' } });
  });

  it('isolates provider drafts and uses only explicitly disclosed budgets', async () => {
    const opportunityId = await opportunity('published');
    await db.insert(schema.opportunityMatches).values([
      { opportunityId, providerOrganizationId: 'org-a', eligibilityReason: 'Matched' },
      { opportunityId, providerOrganizationId: 'org-b', eligibilityReason: 'Matched' }
    ]);
    const a = { userId: 'provider-a', organizationId: 'org-a', opportunityId };
    const b = { userId: 'provider-b', organizationId: 'org-b', opportunityId };
    await upsertAiMemoryItem(db, {
      userId: a.userId,
      organizationId: a.organizationId,
      scopeKind: 'opportunity',
      scopeId: opportunityId,
      key: 'proposal_draft_latest',
      value: { commercialTerms: 'EGP 40000' }
    });

    await expect(getProviderProposalDraftContext(db, a))
      .resolves.toEqual({ status: 'ok', disclosedBudget: '', draft: null });
    await expect(saveProviderProposalDraft(db, {
      ...a, draft: { summary: 'Private A' }, disclosedBudget: ''
    })).resolves.toMatchObject({ status: 'ok' });
    await expect(getProviderProposalDraftContext(db, b))
      .resolves.toEqual({ status: 'ok', disclosedBudget: '', draft: null });

    await db.insert(providerOpportunityRequirements).values({
      opportunityId, budgetMin: '100', budgetMax: '200', currency: 'EGP', budgetVisible: false
    });
    expect(await getProviderProposalDraftContext(db, b)).toMatchObject({ disclosedBudget: '' });
    await db.update(providerOpportunityRequirements).set({ budgetVisible: true })
      .where(eq(providerOpportunityRequirements.opportunityId, opportunityId));
    const disclosed = await getProviderProposalDraftContext(db, b);
    expect(disclosed).toMatchObject({ status: 'ok', disclosedBudget: '100.00 – 200.00 EGP' });
    await expect(saveProviderProposalDraft(db, {
      ...b, draft: { summary: 'Private B' }, disclosedBudget: '100.00 – 200.00 EGP'
    })).resolves.toMatchObject({ status: 'ok' });

    const first = await getProviderProposalDraftContext(db, a);
    expect(first.status === 'ok' && JSON.parse(first.draft!.valueJson)).toMatchObject({ summary: 'Private A' });
    await expect(listAiMemoryItems(db, { scopeKind: 'opportunity', scopeId: opportunityId }))
      .resolves.toEqual({ status: 'ok', items: [] });
    await expect(getProviderProposalDraftContext(db, { ...a, userId: 'provider-b' }))
      .resolves.toEqual({ status: 'forbidden' });

    await db.update(providerOpportunityRequirements).set({ budgetVisible: false })
      .where(eq(providerOpportunityRequirements.opportunityId, opportunityId));
    await expect(getProviderProposalDraftContext(db, b))
      .resolves.toEqual({ status: 'ok', disclosedBudget: '', draft: null });
    await expect(saveProviderProposalDraft(db, {
      ...b, draft: { summary: 'Stale' }, disclosedBudget: '100.00 – 200.00 EGP'
    })).resolves.toEqual({ status: 'forbidden' });

    const legacy = await db.select().from(schema.aiMemoryItems)
      .where(eq(schema.aiMemoryItems.scopeId, opportunityId));
    expect(legacy).toHaveLength(3);
  });

  it('revokes buyer assistance and clears affected sessions when a member is removed', async () => {
    await db.insert(schema.member).values({
      id: 'm-colleague', organizationId: 'org-buyer', userId: 'colleague', role: 'admin'
    });
    await db.insert(schema.member).values({
      id: 'm-colleague-a', organizationId: 'org-a', userId: 'colleague', role: 'admin'
    });
    const expiresAt = new Date(Date.now() + 60_000);
    await db.insert(schema.session).values([
      { id: 's-removed', token: 's-removed', userId: 'colleague', expiresAt, activeOrganizationId: 'org-buyer' },
      { id: 's-other', token: 's-other', userId: 'colleague', expiresAt, activeOrganizationId: 'org-a' }
    ]);
    const access = { userId: 'colleague', organizationId: 'org-buyer', projectId };
    await expect(getBuyerProjectAssistContext(db, access)).resolves.toMatchObject({ status: 'ok' });
    await expect(removeOrganizationMember(db, {
      userId: 'buyer', organizationId: 'org-buyer', memberId: 'm-colleague'
    })).resolves.toMatchObject({ status: 'removed' });
    await expect(getBuyerProjectAssistContext(db, access)).resolves.toEqual({ status: 'forbidden' });
    const sessions = await db.select().from(schema.session).where(eq(schema.session.userId, 'colleague'));
    expect(sessions.find((row) => row.id === 's-removed')?.activeOrganizationId).toBeNull();
    expect(sessions.find((row) => row.id === 's-other')?.activeOrganizationId).toBe('org-a');
    await expect(recordAiUserFeedback(db, {
      userId: 'colleague', organizationId: 'org-buyer', targetKind: 'project', targetId: projectId
    })).resolves.toEqual({ status: 'forbidden' });
  });

  it('authorizes research and feedback and normalizes source reliability', async () => {
    const [session] = await db.insert(schema.aiDiscoverySessions).values({
      userId: 'buyer', ideaText: 'Start a clothing brand', locale: 'en'
    }).returning();
    const sessionId = session!.id;
    await expect(authorizeDiscoveryResearch(db, { userId: 'buyer', sessionId }))
      .resolves.toMatchObject({ status: 'ok' });
    await expect(authorizeDiscoveryResearch(db, { userId: 'provider-a', sessionId }))
      .resolves.toEqual({ status: 'forbidden' });

    const stored = await gatherAndStoreResearch(db, {
      userId: 'buyer',
      sessionId,
      query: 'Packaging suppliers',
      research: {
        adapter: 'gemini',
        summary: 'Research summary',
        sources: [{
          title: 'Source',
          url: 'https://example.test',
          snippet: 'Source details',
          reliability: 'customer_confirmed'
        }]
      }
    });
    expect(stored).toMatchObject({ status: 'ok', research: { sources: [{ reliability: 'unverified' }] } });

    await expect(recordAiUserFeedback(db, {
      userId: 'buyer', organizationId: 'org-buyer', targetKind: 'project', targetId: projectId, helpful: true
    })).resolves.toMatchObject({ status: 'ok' });
    await expect(recordAiUserFeedback(db, {
      userId: 'provider-a', organizationId: 'org-a', targetKind: 'project', targetId: projectId
    })).resolves.toEqual({ status: 'forbidden' });
    await expect(recordAiUserFeedback(db, {
      userId: 'buyer', targetKind: 'unknown', targetId: projectId
    })).resolves.toEqual({ status: 'invalid' });
    await expect(recordAiUserFeedback(db, {
      userId: 'buyer', targetKind: 'discovery_session', targetId: sessionId, comment: 'x'.repeat(1001)
    })).resolves.toEqual({ status: 'invalid' });
  });
});
