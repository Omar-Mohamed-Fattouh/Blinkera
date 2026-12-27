import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { syncCategoryCatalog, syncProviderTypeCatalog } from '../database/src/catalog';
import * as eco from '../database/src/provider-ecosystem';
import * as s from '../database/src/schema';
import { publishOpportunity } from '../database/src/opportunities';
import { getListedProviderBySlug } from '../database/src/provider-public';
import { createAgreementDraftForOps, getNegotiationForProposalOps, recordAgreementForOps } from '../database/src/negotiations';
import { submitProviderReviewForAgreement } from '../database/src/provider-reviews';
import { upsertProposalDraft } from '../database/src/proposals';
import { compareIntelligenceMatches, matchProviderIntelligence } from '../shared/domain/src/provider-intelligence';
import { capacityFieldsFor } from '../shared/domain/src/provider-ecosystem';
import { groundProviderAssistantOutput } from '../ai/src/provider-assistant';

const fixtures = [
  { key: 'apparel', type: 'manufacturer', category: 'apparel-manufacturing', capability: 'Apparel manufacturing', attr: ['productionLines', ['Cut and sew line']], service: false },
  { key: 'fabric', type: 'raw-material-supplier', category: 'raw-materials', capability: 'Fabric sourcing', attr: ['brands', ['Nile Cotton']], service: false },
  { key: 'branding', type: 'digital-agency', category: 'digital-marketing', capability: 'Brand strategy', attr: ['serviceSpecialties', ['Brand identity']], service: true },
  { key: 'software', type: 'software-company', category: 'software-development', capability: 'Web development', attr: ['frameworks', ['React']], service: true },
  { key: 'logistics', type: 'logistics', category: 'logistics', capability: 'Freight transport', attr: ['transportModes', ['Road']], service: true },
  { key: 'equipment', type: 'equipment-vendor', category: 'equipment', capability: 'Industrial equipment supply', attr: ['distributionRegions', ['Cairo']], service: false },
  { key: 'construction', type: 'contractor', category: 'construction', capability: 'Civil works', attr: ['constructionSpecialties', ['Concrete']], service: true },
  { key: 'consultant', type: 'consultant', category: 'consulting', capability: 'Business strategy', attr: ['tools', ['Process mapping']], service: true },
  { key: 'food', type: 'manufacturer', category: 'food-processing', capability: 'Food processing', attr: ['foodStorage', 'Dry storage'], service: false },
  { key: 'wholesale', type: 'wholesaler', category: 'suppliers', capability: 'Wholesale', attr: ['wholesale', 'Bulk orders for retailers'], service: false }
] as const;

const png = new Uint8Array(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPh8CQAAAABJRU5ErkJggg==', 'base64'));
const pdf = new Uint8Array(Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF'));
const future = (days: number) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);

describe('provider intelligence ecosystem', () => {
  let client: PGlite;
  let db: eco.EcoDb;
  const actors: Record<string, eco.EcoActor> = {};
  const buyer: eco.EcoActor = { userId: 'buyer', organizationId: 'buyer-org' };
  const otherBuyer: eco.EcoActor = { userId: 'other-buyer', organizationId: 'other-buyer-org' };
  const ops: eco.EcoActor = { userId: 'ops', organizationId: 'platform-org' };
  let opportunityId = '';
  let proposalId = '';
  let agreementId = '';
  let privateFile = '';
  let documentId = '';
  const oldSecret = process.env.BETTER_AUTH_SECRET;

  beforeAll(async () => {
    process.env.BETTER_AUTH_SECRET = 'integration-test-secret-with-at-least-32-characters';
    client = new PGlite();
    const dir = join(process.cwd(), 'database', 'drizzle');
    for (const file of readdirSync(dir).filter((n) => /^\d+_.*\.sql$/.test(n)).sort()) {
      await client.exec(readFileSync(join(dir, file), 'utf8'));
    }
    const database = drizzle(client, { schema: s });
    db = database as unknown as eco.EcoDb;
    await syncCategoryCatalog(database);
    await syncProviderTypeCatalog(database);

    const people = [
      { user: 'buyer', org: 'buyer-org', kind: 'customer' },
      { user: 'other-buyer', org: 'other-buyer-org', kind: 'customer' },
      { user: 'ops', org: 'platform-org', kind: 'platform' },
      ...fixtures.map((f) => ({ user: `u-${f.key}`, org: `org-${f.key}`, kind: 'provider' }))
    ];
    await db.insert(s.user).values([
      ...people.map((p) => ({ id: p.user, name: p.user, email: `${p.user}@example.test`, emailVerified: true })),
      { id: 'teammate', name: 'Teammate', email: 'teammate@example.test', emailVerified: true }
    ]);
    await db.insert(s.organization).values(people.map((p) => ({
      id: p.org, name: p.org, slug: p.org, kind: p.kind, createdAt: new Date()
    })));
    await db.insert(s.member).values(people.map((p) => ({
      id: `m-${p.user}`, organizationId: p.org, userId: p.user, role: 'owner'
    })));
    for (const f of fixtures) actors[f.key] = { userId: `u-${f.key}`, organizationId: `org-${f.key}` };
  }, 120000);

  afterAll(async () => {
    await client?.close();
    if (oldSecret === undefined) delete process.env.BETTER_AUTH_SECRET;
    else process.env.BETTER_AUTH_SECRET = oldSecret;
  });

  it('onboards ten representative individual and organization providers', async () => {
    for (const f of fixtures) {
      const actor = actors[f.key]!;
      const individual = f.key === 'consultant';
      await eco.initializeEcoProvider(db, actor.userId, actor.organizationId!, individual ? 'individual' : 'organization');
      await eco.saveProviderRecord(db, actor, 'identity', {
        data: {
          entityKind: individual ? 'individual' : 'organization',
          displayName: `${f.key} business`,
          providerTypeSlug: f.type,
          hqCountry: 'Egypt',
          hqCity: 'Cairo',
          serviceArea: 'Cairo, Egypt',
          operatingCountries: ['Egypt'],
          ...(individual ? {} : { registrationNumber: `REG-SECRET-${f.key}`, legalName: `${f.key} legal company` })
        }
      });
      await eco.saveProviderRecord(db, actor, 'specializations', { data: { primaryCategories: [f.category] } });
      await eco.saveProviderRecord(db, actor, 'overview', {
        data: { summary: `We provide ${f.capability.toLowerCase()} for businesses in Cairo and across Egypt.`, industries: ['Retail'] }
      });
      await eco.saveProviderRecord(db, actor, 'capabilities', {
        data: { title: f.capability, category: f.category, visibility: 'public' }
      });
      await eco.saveProviderRecord(db, actor, 'offerings', {
        data: {
          kind: f.service ? 'service' : 'product',
          title: `${f.capability} offering`,
          category: f.category,
          description: `Detailed description of ${f.capability.toLowerCase()} delivered to business customers.`,
          visibility: 'public',
          ...(f.service ? { minimumEngagement: 'Two weeks' } : { moq: '100', unit: 'units' })
        }
      });
      await eco.saveProviderRecord(db, actor, 'capacity', {
        data: { capacityAmount: '5000', capacityPeriod: 'month', capacityUnit: 'units', moq: '100', maxOrder: '10000', leadTimeDays: '14' },
        attributes: { [f.attr[0]]: Array.isArray(f.attr[1]) ? [...f.attr[1]] : f.attr[1] }
      });
      await eco.saveProviderRecord(db, actor, 'availability', { data: { status: 'available' } });
      await eco.saveEcoOnboarding(db, actor, 'review', true);
      await eco.setEcoListing(db, actor, true);
      const workspace = await eco.getProviderEcoWorkspace(db, actor);
      expect(workspace.bundle.state.onboardingCompletedAt).toBeTruthy();
      expect(workspace.bundle.records.offerings).toHaveLength(1);
      expect(workspace.quality.score).toBeGreaterThan(0);
    }
    const factory = capacityFieldsFor({ providerType: 'manufacturer' }).map((f) => f.key);
    const software = capacityFieldsFor({ providerType: 'software-company' }).map((f) => f.key);
    expect(factory).toContain('productionLines');
    expect(software).not.toContain('productionLines');
  }, 120000);

  it('rejects inconsistent, unauthorized, and self-verified data', async () => {
    const actor = actors.apparel!;
    await expect(eco.saveProviderRecord(db, actors.consultant!, 'identity', {
      data: { registrationNumber: '12345' }
    })).rejects.toThrow();
    await expect(eco.saveProviderRecord(db, actor, 'capacity', {
      data: { moq: '500', maxOrder: '100' }
    })).rejects.toThrow();
    await expect(eco.saveProviderRecord(db, actor, 'capacity', {
      attributes: { frameworks: ['React'] }, data: {}
    })).rejects.toThrow();
    await expect(eco.saveProviderRecord(db, actor, 'experience', {
      data: { title: 'Claimed project', description: 'A project description.', verificationStatus: 'platform_verified' }
    })).rejects.toThrow();
    await expect(eco.saveProviderRecord(db, { userId: actors.fabric!.userId, organizationId: actor.organizationId }, 'overview', {
      data: { summary: 'Unauthorized change' }
    })).rejects.toThrow();
    await expect(eco.uploadProviderFile(db, actor, {
      entityType: 'identity', entityId: actor.organizationId, purpose: 'logo', visibility: 'public'
    }, { name: 'fake.png', bytes: new Uint8Array(Buffer.from('<script>alert(1)</script>')) })).rejects.toThrow();
  });

  it('stores confidential work, portfolio files, and encrypted identifiers', async () => {
    const actor = actors.apparel!;
    const work = await eco.saveProviderRecord(db, actor, 'experience', {
      data: {
        title: 'Secret brand cotton shirts',
        projectType: 'manufacturing',
        category: 'apparel-manufacturing',
        description: 'Manufactured cotton shirts for a confidential retail client.',
        clientName: 'Confidential Client Ltd',
        clientIndustry: 'Retail',
        confidentiality: 'confidential',
        publicSummary: 'Produced cotton shirts for a retail brand.',
        visibility: 'public',
        startDate: '2025-01-01',
        completionDate: '2025-03-01'
      }
    });
    expect(work.id).toBeTruthy();
    const portfolio = await eco.saveProviderRecord(db, actor, 'portfolio', {
      data: { title: 'Cotton shirt samples', kind: 'product_sample', description: 'Samples of cotton shirts produced in Cairo.', visibility: 'public' }
    });
    const publicFile = await eco.uploadProviderFile(db, actor, {
      entityType: 'portfolio', entityId: portfolio.id, purpose: 'image', visibility: 'public'
    }, { name: 'sample.png', bytes: png });
    privateFile = (await eco.uploadProviderFile(db, actor, {
      entityType: 'portfolio', entityId: portfolio.id, purpose: 'document', visibility: 'private'
    }, { name: 'private.pdf', bytes: pdf })).id;

    const [identity] = await db.select().from(s.providerBusinessIdentity).where(eq(s.providerBusinessIdentity.organizationId, actor.organizationId!));
    expect(identity!.registrationNumberEncrypted).toBeTruthy();
    expect(identity!.registrationNumberEncrypted).not.toContain('REG-SECRET');
    const [content] = await db.select().from(s.providerFileContents).where(eq(s.providerFileContents.fileId, privateFile));
    expect(Buffer.from(content!.content).toString('latin1')).not.toContain('%PDF');

    const profile = await eco.getEcoPublicProfile(db, actor.organizationId!, buyer, true);
    const serialized = JSON.stringify(profile);
    expect(serialized).not.toContain('REG-SECRET');
    expect(serialized).not.toContain('Confidential Client Ltd');
    expect(serialized).not.toContain('Secret brand cotton shirts');
    expect(serialized).toContain('Produced cotton shirts for a retail brand.');
    expect((await eco.readProviderFile(db, null, publicFile.id)).mimeType).toBe('image/png');
    await expect(eco.readProviderFile(db, null, privateFile)).rejects.toThrow();
    await expect(eco.readProviderFile(db, actors.fabric!, privateFile)).rejects.toThrow();
    expect((await eco.readProviderFile(db, ops, privateFile)).mimeType).toBe('application/pdf');

    const legacy = await getListedProviderBySlug(db, { slug: actor.organizationId! });
    expect(legacy.status).toBe('ok');
    expect(JSON.stringify(legacy)).not.toContain('apparel legal company');
  });

  it('requires an actual Operations review before verification', async () => {
    const actor = actors.apparel!;
    const doc = await eco.saveProviderRecord(db, actor, 'documents', {
      data: {
        title: 'ISO 9001', documentKind: 'iso_certificate', issuingAuthority: 'Certification body',
        documentNumber: 'CERT-123', issueDate: '2026-01-01', expirationDate: future(365)
      }
    });
    documentId = doc.id;
    await expect(eco.submitEcoVerification(db, actor)).rejects.toThrow();
    await eco.uploadProviderFile(db, actor, {
      entityType: 'documents', entityId: doc.id, purpose: 'certificate', visibility: 'private'
    }, { name: 'iso.pdf', bytes: pdf });
    await eco.submitEcoVerification(db, actor);
    expect((await eco.getEcoPublicProfile(db, actor.organizationId!)).verified).toBe(false);

    const reviews = [
      { organizationId: actor.organizationId!, entity: 'documents', id: doc.id, decision: 'verified', reason: 'Certificate checked with issuer.' },
      { organizationId: actor.organizationId!, entity: 'profile', id: actor.organizationId!, decision: 'verified', reason: 'Business documents verified.' }
    ];
    await expect(eco.reviewEcoProviderItems(db, actor, reviews)).rejects.toThrow();
    await eco.reviewEcoProviderItems(db, ops, reviews);
    const profile = await eco.getEcoPublicProfile(db, actor.organizationId!);
    expect(profile.verified).toBe(true);
    expect(profile.records.documents).toHaveLength(1);
    expect(JSON.stringify(profile.records.documents)).not.toContain('CERT-123');

    const inspected = await eco.getEcoOpsProvider(db, ops, actor.organizationId!);
    expect(inspected.provenance.length).toBeGreaterThan(0);
    expect(inspected.history.some((h) => h.action === 'review_decision.verified')).toBe(true);
  });

  it('persists onboarding position separately from completed and skipped steps', async () => {
    const actor = actors.food!;
    const before = (await eco.getProviderEcoWorkspace(db, actor)).bundle.state;
    try {
      await db.update(s.providerEcosystemState).set({ completedSteps: [], onboardingStep: 'identity' })
        .where(eq(s.providerEcosystemState.organizationId, actor.organizationId!));
      await eco.saveEcoOnboarding(db, actor, 'identity', false, { action: 'complete', current: 'categories' });
      await eco.saveEcoOnboarding(db, actor, 'offerings', false, { action: 'skip', current: 'capabilities' });
      await eco.saveEcoOnboarding(db, actor, 'documents', false, { action: 'position', current: 'documents' });
      let state = (await eco.getProviderEcoWorkspace(db, actor)).bundle.state;
      expect(state.onboardingStep).toBe('current:documents');
      expect(state.completedSteps).toEqual(['identity', 'skipped:offerings']);
      await expect(eco.saveEcoOnboarding(db, actor, 'identity', false, { action: 'skip' })).rejects.toThrow();
      await expect(eco.saveEcoOnboarding(db, actor, 'identity', false, { action: 'position', current: 'unknown' })).rejects.toThrow();
      await expect(eco.saveEcoOnboarding(db, buyer, 'identity', false, { action: 'position' })).rejects.toThrow();
      await eco.saveEcoOnboarding(db, actor, 'offerings', false, { action: 'complete', current: 'review' });
      state = (await eco.getProviderEcoWorkspace(db, actor)).bundle.state;
      expect(state.completedSteps).toEqual(['identity', 'offerings']);
    } finally {
      await db.update(s.providerEcosystemState).set({ completedSteps: before.completedSteps, onboardingStep: before.onboardingStep })
        .where(eq(s.providerEcosystemState.organizationId, actor.organizationId!));
    }
  });

  it('respects hidden profile names and credential fields', async () => {
    const actor = actors.apparel!;
    const original = (await eco.getProviderEcoWorkspace(db, actor)).bundle;
    const identity = original.records.identity[0]!;
    const doc = original.records.documents.find((d) => d.id === documentId)!;
    try {
      await eco.saveProviderRecord(db, actor, 'identity', { data: {}, publicFields: [...identity.publicFields, '-displayName'] });
      await eco.saveProviderRecord(db, actor, 'documents', {
        id: documentId, data: {}, publicFields: ['-issuingAuthority', '-expirationDate']
      });
      const profile = await eco.getEcoPublicProfile(db, actor.organizationId!);
      expect(profile.name).toBe('');
      expect(JSON.stringify(profile)).not.toContain('apparel business');
      expect(profile.records.documents[0]!.data.title).toBe('ISO 9001');
      expect(profile.records.documents[0]!.data).not.toHaveProperty('issuingAuthority');
      expect(profile.records.documents[0]!.data).not.toHaveProperty('expirationDate');
      expect(profile.records.documents[0]!.verificationStatus).toBe('verified');
      const legacy = await getListedProviderBySlug(db, { slug: actor.organizationId! });
      expect(legacy.status).toBe('ok');
      if (legacy.status === 'ok') expect(legacy.name).toBe('');
    } finally {
      await eco.saveProviderRecord(db, actor, 'identity', { data: {}, publicFields: identity.publicFields });
      await eco.saveProviderRecord(db, actor, 'documents', { id: documentId, data: {}, publicFields: doc.publicFields });
    }
    const restored = await eco.getEcoPublicProfile(db, actor.organizationId!);
    expect(restored.name).toBe('apparel business');
    expect(restored.records.documents[0]!.data.issuingAuthority).toBe('Certification body');
  });

  it('retains company details privately when switching to an individual account', async () => {
    const actor = actors.food!;
    const original = (await eco.getProviderEcoWorkspace(db, actor)).bundle.records.identity[0]!;
    try {
      await eco.saveProviderRecord(db, actor, 'identity', {
        data: { employeeBand: '6-20', legalEntityType: 'llc', registrationStatus: 'registered' },
        publicFields: ['legalName']
      });
      await eco.saveProviderRecord(db, actor, 'identity', { data: { entityKind: 'individual' } });
      await eco.saveProviderRecord(db, actor, 'identity', { data: { valueProposition: 'Independent food production services.' } });
      const stored = await eco.loadProviderBundle(db, actor.organizationId!, true);
      expect(stored.records.identity[0]!.data).toMatchObject({
        entityKind: 'individual',
        legalName: 'food legal company',
        registrationNumber: 'REG-SECRET-food',
        employeeBand: '6-20',
        legalEntityType: 'llc',
        registrationStatus: 'registered'
      });
      const profile = await eco.getEcoPublicProfile(db, actor.organizationId!);
      for (const key of ['legalName', 'registrationNumber', 'employeeBand', 'legalEntityType', 'registrationStatus']) {
        expect(profile.records.identity[0]!.data).not.toHaveProperty(key);
      }
      const legacy = await getListedProviderBySlug(db, { slug: actor.organizationId! });
      expect(legacy.status).toBe('ok');
      if (legacy.status === 'ok') {
        expect(legacy.profile.legalName).toBe('');
        expect(legacy.profile.employeeBand).toBe('');
      }
      await expect(eco.saveProviderRecord(db, actor, 'identity', { data: { legalName: 'Another company' } })).rejects.toThrow();
      await eco.saveProviderRecord(db, actor, 'identity', { data: { entityKind: 'organization' } });
      expect((await eco.getEcoPublicProfile(db, actor.organizationId!)).records.identity[0]!.data.legalName).toBe('food legal company');
    } finally {
      await eco.saveProviderRecord(db, actor, 'identity', {
        data: {
          entityKind: 'organization',
          employeeBand: original.data.employeeBand ?? null,
          legalEntityType: original.data.legalEntityType ?? null,
          registrationStatus: original.data.registrationStatus ?? null,
          valueProposition: original.data.valueProposition ?? null
        },
        publicFields: original.publicFields
      });
    }
  });

  it('lets organization members join only through their own invitation', async () => {
    const invitation = await eco.createEcoTeamInvitation(db, actors.apparel!, 'teammate@example.test', 'member');
    await expect(eco.acceptEcoProviderInvitation(db, 'other-buyer', invitation.id)).rejects.toThrow();
    await eco.acceptEcoProviderInvitation(db, 'teammate', invitation.id);
    const teammate = { userId: 'teammate', organizationId: 'org-apparel' };
    const workspace = await eco.getProviderEcoWorkspace(db, teammate);
    expect(workspace.manager).toBe(false);
    expect(workspace.bundle.records.documents).toHaveLength(0);
    await expect(eco.saveProviderRecord(db, teammate, 'overview', { data: { summary: 'Changed by member' } })).rejects.toThrow();
  });

  it('publishes relevant opportunities and protects buyer information', async () => {
    const [project] = await db.insert(s.projects).values({
      organizationId: buyer.organizationId!, createdByUserId: buyer.userId,
      name: 'Cotton shirts', objective: 'Manufacture cotton shirts for retail stores.', status: 'approved',
      buyerServiceFeeStatus: 'not_required_legacy'
    }).returning();
    const [opportunity] = await db.insert(s.opportunities).values({
      projectId: project!.id, title: 'Cotton shirt manufacturing',
      publicBrief: 'Manufacture cotton shirts.\nContact buyer@example.test\nBudget: 90000 EGP',
      categorySlug: 'apparel-manufacturing', createdByUserId: ops.userId
    }).returning();
    opportunityId = opportunity!.id;
    await eco.saveEcoOpportunityRequirements(db, buyer, opportunityId, {
      buyerIndustry: 'Retail',
      requiredCapabilities: ['Apparel manufacturing'],
      requiredProducts: ['Cotton shirts'],
      quantity: '1000', quantityUnit: 'units',
      location: 'Cairo', country: 'Egypt',
      requiredCertifications: ['ISO 9001'],
      maxLeadTimeDays: 30,
      budgetMin: '50000', budgetMax: '90000', currency: 'EGP', budgetVisible: false,
      proposalDeadline: new Date(Date.now() + 14 * 86400000).toISOString()
    });
    await expect(publishOpportunity(db, { userId: ops.userId, opportunityId })).resolves.toMatchObject({ status: 'published' });

    const list = await eco.listEcoOpportunities(db, actors.apparel!);
    const found = list.find((o) => o.id === opportunityId);
    expect(found).toBeTruthy();
    expect(found!.match.eligibility).not.toBe('ineligible');
    expect(found!.match.algorithmVersion).toBeTruthy();
    const text = JSON.stringify(found);
    expect(text).not.toContain('buyer@example.test');
    expect(found!.criteria.budgetMax ?? null).toBeNull();
    expect(await eco.listEcoOpportunities(db, actors.software!)).toHaveLength(0);

    await eco.setEcoOpportunityState(db, actors.apparel!, opportunityId, 'save');
    await eco.setEcoOpportunityState(db, actors.apparel!, opportunityId, 'view');
    expect((await eco.listEcoOpportunities(db, actors.apparel!))[0]!.saved).toBe(true);
    await eco.setEcoOpportunityState(db, actors.apparel!, opportunityId, 'dismiss', 'Timing');
    expect((await eco.listEcoOpportunities(db, actors.apparel!))[0]!.dismissed).toBe(true);
    await eco.setEcoOpportunityState(db, actors.apparel!, opportunityId, 'restore');

    const row = await eco.loadOpportunity(db, opportunityId);
    const matchOpportunity = eco.toMatchOpportunity(row);
    const apparel = matchProviderIntelligence(eco.toIntelligence(await eco.loadProviderBundle(db, 'org-apparel')), matchOpportunity);
    const rich = await eco.loadProviderBundle(db, 'org-software');
    rich.records.experience = Array.from({ length: 20 }, (_, i) => ({
      ...rich.records.offerings[0]!,
      id: `rich-${i}`,
      data: { title: `Software project ${i}`, category: 'software-development', description: 'Large software implementation.' }
    }));
    const irrelevant = matchProviderIntelligence(eco.toIntelligence(rich), matchOpportunity);
    expect(irrelevant.eligibility).toBe('ineligible');
    expect([irrelevant, apparel].sort(compareIntelligenceMatches)[0]).toBe(apparel);

    const fabric = await eco.loadProviderBundle(db, 'org-fabric');
    const unknown = matchProviderIntelligence(eco.toIntelligence(fabric), {
      ...matchOpportunity,
      category: 'raw-materials',
      criteria: { ...matchOpportunity.criteria, requiredCertifications: ['ISO 14001'] }
    });
    expect(unknown.eligibility).not.toBe('eligible');
  });

  it('keeps provider billing disabled until approved and separate from projects', async () => {
    expect((await eco.getEcoProviderBilling(db, actors.apparel!)).plans).toHaveLength(0);
    const plan = await eco.createEcoFeePlan(db, ops, {
      name: 'Qualified access', model: 'qualified_access', amount: '100.00', currency: 'EGP',
      categorySlug: 'apparel-manufacturing'
    });
    await expect(eco.setEcoFeePlanActive(db, ops, plan.id, true, false)).rejects.toThrow();
    await expect(eco.setEcoFeePlanActive(db, actors.apparel!, plan.id, true, true)).rejects.toThrow();
    await eco.setEcoFeePlanActive(db, ops, plan.id, true, true);
    await expect(eco.assertProviderFees(db, 'org-apparel', opportunityId, 'apparel-manufacturing', 'proposal')).rejects.toThrow();
    const charge = await eco.confirmEcoProviderFee(db, actors.apparel!, {
      planId: plan.id, opportunityId, confirmed: true, expectedAmount: '100.00', expectedCurrency: 'EGP'
    });
    const [invoice] = await db.select().from(s.platformInvoices).where(eq(s.platformInvoices.id, charge.invoiceId));
    expect(invoice!.projectId).toBeNull();
    expect(invoice!.status).toBe('issued');
    expect(invoice!.purpose).toBe('PROVIDER_OPPORTUNITY_ACCESS');
    await eco.setEcoFeePlanActive(db, ops, plan.id, false, false);
  });

  it('submits, revises, and shortlists structured proposals', async () => {
    const actor = actors.apparel!;
    const question = await eco.postEcoQuestion(db, actor, { opportunityId, body: 'Which cotton weight is required?' });
    await eco.postEcoQuestion(db, ops, {
      opportunityId, providerOrganizationId: 'org-apparel', kind: 'response',
      body: 'Use 180 gsm cotton.', parentId: question.id
    });
    const input = {
      opportunityId,
      title: 'Cotton shirt production',
      summary: 'Production of one thousand cotton shirts.',
      understanding: 'The buyer needs cotton shirts delivered in Cairo.',
      solution: 'Cut and sew production with inspection before delivery.',
      lines: [{ description: 'Cotton shirts', quantity: '1000', unit: 'units', unitPrice: '50.25' }],
      currency: 'EGP', deliveryCost: '500.00', taxAmount: '0.00',
      leadTimeDays: 14, deliverySchedule: 'Single delivery after production',
      paymentTerms: '30% advance, remainder on delivery, paid directly to provider',
      validUntil: future(30), submit: true
    };
    const first = await eco.saveEcoProposal(db, actor, input);
    proposalId = first.proposalId;
    expect(first.totals.total).toBe('50750.00');
    await expect(eco.getEcoDeal(db, buyer, proposalId)).rejects.toThrow();

    const second = await eco.saveEcoProposal(db, actor, {
      ...input, expectedVersion: first.versionNumber, revisionReason: 'Reduced delivery cost', deliveryCost: '300.00'
    });
    expect(second.versionNumber).toBe(2);
    await expect(eco.saveEcoProposal(db, actor, { ...input, expectedVersion: 1 })).rejects.toThrow();
    await expect(upsertProposalDraft(db, {
      userId: actor.userId, organizationId: actor.organizationId!, opportunityId,
      title: 'Legacy overwrite', summary: 'Legacy overwrite attempt', priceAmount: '1.00',
      currency: 'EGP', deliveryTimeline: '1 day', commercialTerms: 'None'
    })).resolves.toMatchObject({ status: 'invalid_transition' });

    await eco.operateEcoProposal(db, ops, proposalId, 'shortlist', 'Relevant manufacturing capability and verified certificate.');
    expect(await eco.getEcoDeal(db, buyer, proposalId)).toBeTruthy();
    await expect(eco.getEcoDeal(db, otherBuyer, proposalId)).rejects.toThrow();
    await expect(eco.getEcoDeal(db, actors.fabric!, proposalId)).rejects.toThrow();
  });

  it('sends legacy Operations agreements to both parties instead of recording them', async () => {
    const [original] = await db.select().from(s.proposals).where(eq(s.proposals.id, proposalId));
    const [opportunity] = await db.select().from(s.opportunities).where(eq(s.opportunities.id, opportunityId));
    const [separate] = await db.insert(s.opportunities).values({
      projectId: opportunity!.projectId, title: 'Additional cotton shirts',
      publicBrief: 'Additional cotton shirts for retail stores.',
      categorySlug: 'apparel-manufacturing', createdByUserId: ops.userId, status: 'published'
    }).returning();
    const legacyProposalId = '11111111-2222-4333-8444-555555555555';
    await db.insert(s.proposals).values({ ...original!, id: legacyProposalId, opportunityId: separate!.id, status: 'shortlisted' });
    const draft = await createAgreementDraftForOps(db, {
      userId: ops.userId, proposalId: legacyProposalId, title: 'Additional shirt agreement',
      scopeSummary: 'Manufacture and deliver additional cotton shirts.',
      commercialTerms: 'Buyer pays the provider directly according to the agreed terms.'
    });
    expect(draft.status).toBe('created');
    if (draft.status !== 'created') throw new Error('Draft was not created');
    await expect(getNegotiationForProposalOps(db, { userId: ops.userId, proposalId: legacyProposalId }))
      .resolves.toMatchObject({
        status: 'ok', thread: null, messages: [],
        agreements: [expect.objectContaining({ id: draft.agreementId, status: 'draft' })]
      });
    await expect(getNegotiationForProposalOps(db, { userId: buyer.userId, proposalId: legacyProposalId }))
      .resolves.toMatchObject({ status: 'forbidden' });
    await expect(recordAgreementForOps(db, { userId: buyer.userId, agreementId: draft.agreementId }))
      .resolves.toMatchObject({ status: 'forbidden' });
    await expect(recordAgreementForOps(db, { userId: ops.userId, agreementId: draft.agreementId }))
      .resolves.toMatchObject({ status: 'pending_review' });
    const [agreement] = await db.select().from(s.agreements).where(eq(s.agreements.id, draft.agreementId));
    expect(agreement!.status).toBe('pending_review');
    expect(agreement!.recordedAt).toBeNull();
    await expect(recordAgreementForOps(db, { userId: ops.userId, agreementId: draft.agreementId }))
      .resolves.toMatchObject({ status: 'invalid_transition' });
    await eco.actOnEcoAgreement(db, buyer, {
      proposalId: legacyProposalId, agreementId: draft.agreementId, action: 'accept', confirmed: true
    });
    await eco.actOnEcoAgreement(db, actors.apparel!, {
      proposalId: legacyProposalId, agreementId: draft.agreementId, action: 'accept', confirmed: true
    });
    expect((await db.select().from(s.agreements).where(eq(s.agreements.id, draft.agreementId)))[0]!.status).toBe('recorded');
    // Keep the separate opportunity out of the main project's completion calculation.
    await db.update(s.opportunities).set({ status: 'cancelled' }).where(eq(s.opportunities.id, separate!.id));
  });

  it('negotiates, accepts an agreement bilaterally, and completes the engagement', async () => {
    const message = await eco.postEcoNegotiation(db, buyer, proposalId, 'Can you include packaging?');
    expect(message.conversationId).toBeTruthy();
    await eco.postEcoNegotiation(db, actors.apparel!, proposalId, 'Yes, packaging is included.');

    const agreement = await eco.createEcoAgreement(db, buyer, {
      proposalId, title: 'Cotton shirt agreement',
      scopeSummary: 'Manufacture and deliver one thousand cotton shirts.',
      commercialTerms: 'Buyer pays the provider directly according to the agreed terms.',
      expectedCompletion: future(30)
    });
    agreementId = agreement.agreementId;
    await expect(recordAgreementForOps(db, { userId: ops.userId, agreementId })).resolves.toMatchObject({ status: 'invalid_transition' });
    await expect(eco.actOnEcoAgreement(db, ops, { proposalId, agreementId, action: 'accept', confirmed: true })).rejects.toThrow();
    await eco.actOnEcoAgreement(db, buyer, { proposalId, agreementId, action: 'accept', confirmed: true });
    await expect(eco.createEcoReview(db, buyer, {
      proposalId, rating: 5, qualityRating: 5, communicationRating: 5, responsivenessRating: 5,
      professionalismRating: 5, timelinessRating: 5, specificationRating: 5, body: 'Premature review before completion.'
    })).rejects.toThrow();
    await eco.actOnEcoAgreement(db, actors.apparel!, { proposalId, agreementId, action: 'accept', confirmed: true });
    expect((await db.select().from(s.opportunities).where(eq(s.opportunities.id, opportunityId)))[0]!.status).toBe('closed');

    const before = await db.select().from(s.providerWorkHistory).where(eq(s.providerWorkHistory.sourceAgreementId, agreementId));
    expect(before).toHaveLength(0);
    await expect(eco.addEcoEngagementToHistory(db, actors.apparel!, proposalId, {
      title: 'Cotton shirts', description: 'Manufactured cotton shirts for retail.'
    })).rejects.toThrow();

    const [awarded] = await db.select().from(s.opportunities).where(eq(s.opportunities.id, opportunityId));
    await db.update(s.projects).set({ status: 'active' }).where(eq(s.projects.id, awarded!.projectId));
    await eco.actOnEcoAgreement(db, actors.apparel!, { proposalId, agreementId, action: 'complete', confirmed: true });
    expect((await db.select().from(s.projects).where(eq(s.projects.id, awarded!.projectId)))[0]!.status).toBe('active');
    await eco.actOnEcoAgreement(db, buyer, { proposalId, agreementId, action: 'complete', confirmed: true });
    expect((await db.select().from(s.projects).where(eq(s.projects.id, awarded!.projectId)))[0]!.status).toBe('completed');
    const history = await eco.addEcoEngagementToHistory(db, actors.apparel!, proposalId, {
      title: 'Retail cotton shirt production', description: 'Manufactured cotton shirts for a retail business.'
    });
    let workspace = await eco.getProviderEcoWorkspace(db, actors.apparel!);
    let record = workspace.bundle.records.experience.find((r) => r.id === history.id)!;
    expect(record.data.visibility).toBe('private');
    expect(record.verificationStatus).toBe('platform_verified');
    await eco.confirmEcoEngagementHistory(db, buyer, proposalId);
    workspace = await eco.getProviderEcoWorkspace(db, actors.apparel!);
    record = workspace.bundle.records.experience.find((r) => r.id === history.id)!;
    expect(record.verificationStatus).toBe('client_confirmed');
  });

  it('records one eligible review and moderates it with an audit trail', async () => {
    const review = {
      proposalId, rating: 5, qualityRating: 5, communicationRating: 4, responsivenessRating: 4,
      professionalismRating: 5, timelinessRating: 5, specificationRating: 5,
      body: 'The delivered shirts matched the agreed specifications.'
    };
    await expect(eco.createEcoReview(db, actors.apparel!, review)).rejects.toThrow();
    await expect(eco.createEcoReview(db, otherBuyer, review)).rejects.toThrow();
    const created = await eco.createEcoReview(db, buyer, review);
    await expect(eco.createEcoReview(db, buyer, review)).rejects.toThrow();
    await expect(submitProviderReviewForAgreement(db, {
      userId: buyer.userId, organizationId: buyer.organizationId!, agreementId, rating: 1, body: 'Duplicate review'
    })).resolves.toMatchObject({ status: 'conflict' });

    const reputation = await eco.getEcoReputation(db, actors.apparel!);
    expect(reputation.reviews).toHaveLength(1);
    const reviewId = reputation.reviews[0]!.id;
    expect(created).toBeTruthy();
    await eco.respondEcoReview(db, actors.apparel!, reviewId, 'Thank you for working with us.');
    await eco.reportEcoReview(db, actors.apparel!, reviewId, 'Please review the wording of this feedback.');
    await eco.moderateEcoReview(db, ops, reviewId, 'hidden', 'Hidden while Operations reviews the report.');
    expect((await eco.getEcoPublicProfile(db, 'org-apparel')).reviews).toHaveLength(0);
    await eco.moderateEcoReview(db, ops, reviewId, 'published', 'Review confirmed as legitimate feedback.');
    expect((await eco.getEcoPublicProfile(db, 'org-apparel')).reviews).toHaveLength(1);

    const dashboard = await eco.getEcoDashboard(db, actors.apparel!);
    expect(dashboard).toBeTruthy();
    const opsList = await eco.listEcoOpsProviders(db, ops, { category: 'apparel-manufacturing' });
    expect(opsList.map((p) => p.organizationId)).toEqual(['org-apparel']);
  });

  it('requires confirmation for AI suggestions and rejects unsupported output', async () => {
    const sources = [{ id: 'provider-input', label: 'Input', text: 'We manufacture cotton shirts in Cairo.' }];
    const grounded = groundProviderAssistantOutput({
      answer: 'You are ISO 9001 certified.',
      suggestions: [
        { entity: 'overview', recordId: null, fields: [
          { field: 'summary', value: 'We manufacture cotton shirts in Cairo.', sourceId: 'provider-input', quote: 'We manufacture cotton shirts in Cairo.', confidence: 90 },
          { field: 'strengths', value: 'ISO 9001 certified factory', sourceId: 'provider-input', quote: 'We manufacture cotton shirts in Cairo.', confidence: 80 }
        ] }
      ],
      questions: []
    }, sources);
    expect(grounded.output.suggestions[0]!.fields).toHaveLength(1);
    expect(grounded.rejected.length).toBeGreaterThan(0);

    const stored = await eco.storeEcoAiSuggestion(db, actors.apparel!, {
      task: 'improve_description', promptVersion: 'provider-assistant-v1', model: 'test', output: grounded.output
    });
    await expect(eco.decideEcoAiSuggestion(db, actors.apparel!, { id: stored.id, decision: 'apply' })).rejects.toThrow();
    await eco.decideEcoAiSuggestion(db, actors.apparel!, {
      id: stored.id, decision: 'apply', confirmed: true,
      corrections: { summary: 'We manufacture cotton shirts and knitwear in Cairo.' }
    });
    const workspace = await eco.getProviderEcoWorkspace(db, actors.apparel!);
    expect(workspace.bundle.records.overview[0]!.data.summary).toBe('We manufacture cotton shirts and knitwear in Cairo.');
  });

  it('normalizes numeric AI extraction and grounds combined descriptions', () => {
    const sources = [
      { id: 'overview:one', label: 'Overview', text: JSON.stringify({
        entity: 'overview', recordId: 'one', data: { summary: 'We manufacture cotton shirts in Cairo.' },
        attributes: {}, updatedAt: '2026-12-26'
      }) },
      { id: 'capacity:one', label: 'Capacity', text: JSON.stringify({
        entity: 'capacity', recordId: 'one', data: { capacityAmount: '5000.000' }, attributes: {}
      }) },
      { id: 'experience:private', label: 'Private work', text: JSON.stringify({
        entity: 'experience', recordId: 'private', data: { quantity: '777', confidentiality: 'confidential' }, attributes: {}
      }) },
      { id: 'file:one', label: 'Catalog', text: 'Minimum order quantity: 200 units.' }
    ];
    const run = (entity: string, field: string, value: string | number, sourceId: string, quote: string) =>
      groundProviderAssistantOutput({
        answer: '', questions: [],
        suggestions: [{ entity, recordId: null, fields: [{ field, value, sourceId, quote, confidence: 0.9 }] }]
      }, sources);
    const quote = 'We manufacture cotton shirts in Cairo.';
    expect(run('overview', 'summary', 'We manufacture cotton shirts in Cairo with a monthly capacity of 5000 units.', 'overview:one', quote)
      .output.suggestions).toHaveLength(1);
    expect(run('overview', 'summary', 'We manufacture 777 cotton shirts.', 'overview:one', quote).output.suggestions).toHaveLength(0);
    expect(run('overview', 'summary', 'We have manufactured cotton shirts since 2026.', 'overview:one', quote).output.suggestions).toHaveLength(0);
    const extracted = run('offerings', 'moq', 200, 'file:one', 'Minimum order quantity: 200 units.');
    expect(extracted.output.suggestions[0]!.fields[0]).toMatchObject({ value: '200', confidence: 90, sourceId: 'file:one' });
    expect(run('offerings', 'moq', 5000, 'file:one', 'Minimum order quantity: 200 units.').output.suggestions).toHaveLength(0);
  });

  it('protects buyer data, transactions, fee terms, and messages in shared legacy workflows', async () => {
    const fees = await import('../database/src/fee-terms');
    const commerce = await import('../database/src/commerce-transactions');
    const chat = await import('../database/src/conversations');
    const billing = await import('../database/src/platform-billing');
    const recommendations = await import('../database/src/provider-recommendations');
    const provider = { userId: actors.apparel!.userId, organizationId: 'org-apparel' };
    const buyerActor = { userId: buyer.userId, organizationId: 'buyer-org' };
    const outsider = { userId: otherBuyer.userId, organizationId: 'other-buyer-org' };
    const [opportunity] = await db.select().from(s.opportunities).where(eq(s.opportunities.id, opportunityId));
    const projectId = opportunity!.projectId;
    await db.update(s.projects).set({ budget: '98765 EGP' }).where(eq(s.projects.id, projectId));

    await expect(fees.acceptFeeTermsForAgreement(db, { ...outsider, agreementId, feeSummary: 'Unauthorized fee' }))
      .resolves.toMatchObject({ status: 'not_found' });
    await expect(fees.acceptFeeTermsForAgreement(db, { userId: 'teammate', organizationId: 'org-apparel', agreementId, feeSummary: 'Member fee' }))
      .resolves.toMatchObject({ status: 'forbidden' });
    await expect(fees.acceptFeeTermsForAgreement(db, { ...buyerActor, agreementId, feeSummary: 'Buyer service fee' }))
      .resolves.toMatchObject({ status: 'ok' });
    await expect(fees.acceptFeeTermsForAgreement(db, { ...provider, agreementId, feeSummary: 'Provider access fee' }))
      .resolves.toMatchObject({ status: 'ok' });
    await expect(fees.listFeeTermAcceptancesForAgreement(db, { ...outsider, agreementId }))
      .resolves.toMatchObject({ status: 'not_found' });
    const buyerFees = await fees.listFeeTermAcceptancesForAgreement(db, { ...buyerActor, agreementId });
    expect(buyerFees.status).toBe('ok');
    if (buyerFees.status === 'ok') expect(buyerFees.rows.map((r) => r.feeSummary)).toEqual(['Buyer service fee']);

    const [transaction] = await db.insert(s.commerceTransactions).values({
      agreementId, proposalId, projectId, opportunityId,
      buyerOrganizationId: 'buyer-org', providerOrganizationId: 'org-apparel',
      agreedAmount: '50750.00', currency: 'EGP', createdByUserId: ops.userId
    }).returning();
    const transactionId = transaction!.id;
    await expect(commerce.getCommerceTransactionDetail(db, { ...provider, transactionId }))
      .resolves.toMatchObject({ status: 'ok' });
    await expect(commerce.getCommerceTransactionDetail(db, { userId: otherBuyer.userId, organizationId: 'org-apparel', transactionId }))
      .resolves.toMatchObject({ status: 'forbidden' });
    const [teamMember] = await db.select().from(s.member).where(eq(s.member.userId, 'teammate'));
    await db.update(s.member).set({ role: 'support' }).where(eq(s.member.id, teamMember!.id));
    await expect(commerce.getCommerceTransactionDetail(db, { userId: 'teammate', organizationId: 'org-apparel', transactionId }))
      .resolves.toMatchObject({ status: 'forbidden' });
    await db.update(s.member).set({ role: 'member' }).where(eq(s.member.id, teamMember!.id));

    const [linked, unlinked] = await db.insert(s.conversations).values([
      {
        type: 'PROJECT_PROVIDER_OPERATIONS', status: 'open', subject: 'Linked project',
        organizationId: 'org-apparel', counterpartyOrganizationId: 'buyer-org',
        projectId, opportunityId, proposalId, createdByUserId: ops.userId
      },
      {
        type: 'SUPPORT_TICKET', status: 'open', subject: 'General support',
        organizationId: 'buyer-org', createdByUserId: buyer.userId
      }
    ]).returning();
    const providerThread = await chat.getMessagingThread(db, { ...provider, conversationId: linked!.id });
    expect(providerThread.status).toBe('ok');
    if (providerThread.status === 'ok') {
      expect(providerThread.thread.dealContext.project).toMatchObject({
        title: 'Cotton shirt manufacturing', budget: null, buyerServiceFeeStatus: null
      });
    }
    const buyerThread = await chat.getMessagingThread(db, { ...buyerActor, conversationId: linked!.id });
    expect(buyerThread.status).toBe('ok');
    if (buyerThread.status === 'ok') {
      expect(buyerThread.thread.dealContext.project?.budget).toBe('98765 EGP');
    }
    const general = await chat.getMessagingThread(db, { ...buyerActor, conversationId: unlinked!.id });
    expect(general.status).toBe('ok');
    if (general.status === 'ok') expect(general.thread.dealContext.project).toBeNull();

    await db.update(s.providerOpportunityRequirements).set({ budgetVisible: true })
      .where(eq(s.providerOpportunityRequirements.opportunityId, opportunityId));
    const disclosed = await chat.getMessagingThread(db, { ...provider, conversationId: linked!.id });
    if (disclosed.status !== 'ok') throw new Error('Expected conversation access');
    expect(disclosed.thread.dealContext.project?.budget).toContain('50000');
    expect(disclosed.thread.dealContext.project?.budget).not.toContain('98765');
    await db.update(s.providerOpportunityRequirements).set({ budgetVisible: false })
      .where(eq(s.providerOpportunityRequirements.opportunityId, opportunityId));

    const [internal, visible] = await db.insert(s.conversationMessages).values([
      { conversationId: linked!.id, authorUserId: ops.userId, visibility: 'internal', body: 'Internal operations note' },
      { conversationId: linked!.id, authorUserId: provider.userId, visibility: 'customer_visible', body: 'Provider message' }
    ]).returning();
    const forwarded = await chat.forwardConversationMessage(db, {
      userId: ops.userId, organizationId: ops.organizationId,
      sourceConversationId: linked!.id, messageId: internal!.id, targetConversationId: unlinked!.id
    });
    expect(forwarded.status).toBe('ok');
    if (forwarded.status === 'ok') expect(forwarded.message.visibility).toBe('internal');
    const support = await chat.getMessagingThread(db, { ...buyerActor, conversationId: unlinked!.id });
    expect(JSON.stringify(support)).not.toContain('Internal operations note');

    const [attachment] = await db.insert(s.messageAttachments).values({
      messageId: visible!.id, storageKey: 'test/private-message.pdf', fileName: 'private.pdf',
      mimeType: 'application/pdf', sizeBytes: 10
    }).returning();
    await expect(chat.getMessageAttachmentForDownload(db, { ...provider, attachmentId: attachment!.id }))
      .resolves.toMatchObject({ status: 'ok' });
    await db.update(s.conversations).set({ status: 'closed' }).where(eq(s.conversations.id, linked!.id));
    await expect(chat.editConversationMessage(db, {
      ...provider, conversationId: linked!.id, messageId: visible!.id, body: 'Changed after closing'
    })).resolves.toMatchObject({ status: 'forbidden' });
    await expect(chat.deleteConversationMessage(db, {
      ...provider, conversationId: linked!.id, messageId: visible!.id
    })).resolves.toMatchObject({ status: 'forbidden' });
    await db.update(s.conversations).set({ status: 'open' }).where(eq(s.conversations.id, linked!.id));
    await expect(chat.deleteConversationMessage(db, {
      ...provider, conversationId: linked!.id, messageId: visible!.id
    })).resolves.toMatchObject({ status: 'ok' });
    await expect(chat.getMessageAttachmentForDownload(db, { ...provider, attachmentId: attachment!.id }))
      .resolves.toMatchObject({ status: 'not_found' });

    const recs = await recommendations.listAiOpportunityRecommendationsForProvider(db, { ...provider, limit: 10 });
    expect(JSON.stringify(recs)).not.toContain('98765');
    if (recs.status === 'ok') {
      for (const rec of recs.recommendations) {
        expect(rec.customerOrganizationId).toBeNull();
        expect(rec.projectBudget).toBeNull();
      }
    }

    const previousKey = process.env.STRIPE_SECRET_KEY;
    const previousReadiness = process.env.BLINKERA_STRIPE_LIVE_READINESS;
    try {
      process.env.STRIPE_SECRET_KEY = 'sk_test_local_validation_only';
      process.env.BLINKERA_STRIPE_LIVE_READINESS = 'LIVE_NOT_CONFIGURED';
      const [fixed, percentage] = await db.insert(s.platformPricingRules).values([
        { code: 'TEST_PROVIDER_FIXED', purpose: 'PROVIDER_OPPORTUNITY_ACCESS', method: 'FIXED_AMOUNT', currency: 'USD', fixedAmount: '10.00', active: true },
        { code: 'TEST_BUYER_PERCENT', purpose: 'BUYER_SERVICE_FEE', method: 'PERCENTAGE_OF_REFERENCE', currency: 'USD', percentageRate: '2', active: true }
      ]).returning();
      const checkout = { ...provider, locale: 'en' };
      await expect(billing.createPlatformFeeCheckout(db, {
        ...checkout, purpose: 'PROVIDER_SUBSCRIPTION', pricingRuleId: fixed!.id
      })).resolves.toMatchObject({ status: 'invalid', reason: 'The pricing rule does not match the payment purpose.' });
      await expect(billing.createPlatformFeeCheckout(db, {
        ...buyerActor, locale: 'en', purpose: 'PROVIDER_OPPORTUNITY_ACCESS', pricingRuleId: fixed!.id
      })).resolves.toMatchObject({ status: 'forbidden' });
      await expect(billing.createPlatformFeeCheckout(db, {
        userId: 'teammate', organizationId: 'org-apparel', locale: 'en',
        purpose: 'PROVIDER_OPPORTUNITY_ACCESS', pricingRuleId: fixed!.id
      })).resolves.toMatchObject({ status: 'forbidden' });
      await expect(billing.createPlatformFeeCheckout(db, {
        ...buyerActor, locale: 'en', purpose: 'BUYER_SERVICE_FEE', pricingRuleId: percentage!.id, referenceAmount: '1.00'
      })).resolves.toMatchObject({ status: 'invalid' });
    } finally {
      if (previousKey === undefined) delete process.env.STRIPE_SECRET_KEY;
      else process.env.STRIPE_SECRET_KEY = previousKey;
      if (previousReadiness === undefined) delete process.env.BLINKERA_STRIPE_LIVE_READINESS;
      else process.env.BLINKERA_STRIPE_LIVE_READINESS = previousReadiness;
    }
  }, 60000);

  it('records Operations corrections, preserves matching history, and supports finance members', async () => {
    const actor = actors.apparel!;
    const before = await eco.loadProviderBundle(db, 'org-apparel', true);
    const capability = before.records.capabilities[0]!;
    const table = s.providerCapabilityDetails;
    await db.update(table).set({ verificationStatus: 'platform_verified', verifiedBy: ops.userId, verifiedAt: new Date() })
      .where(eq(table.id, capability.id));

    const correction = {
      organizationId: 'org-apparel', entity: 'capabilities' as const, id: capability.id,
      field: 'title', value: 'Apparel manufacturing and cutting', reason: 'Corrected after reviewing the production catalog.'
    };
    await expect(eco.correctEcoProviderField(db, actor, correction)).rejects.toThrow();
    await expect(eco.correctEcoProviderField(db, ops, { ...correction, organizationId: 'org-fabric' })).rejects.toThrow();
    await expect(eco.correctEcoProviderField(db, ops, { ...correction, reason: '' })).rejects.toThrow();
    await expect(eco.correctEcoProviderField(db, ops, { ...correction, field: 'verificationStatus', value: 'verified' })).rejects.toThrow();
    const privateOffering = await eco.saveProviderRecord(db, actor, 'offerings', {
      data: { kind: 'product', title: 'Private shirt line', category: 'apparel-manufacturing', description: 'Private line used for internal matching.', visibility: 'private' }
    });
    await expect(eco.correctEcoProviderField(db, ops, {
      organizationId: 'org-apparel', entity: 'offerings', id: privateOffering.id,
      field: 'visibility', value: 'public', reason: 'Attempt to publish private offering.'
    })).rejects.toThrow();

    await expect(eco.correctEcoProviderField(db, ops, correction)).resolves.toMatchObject({ id: capability.id });
    const detail = await eco.getEcoOpsProvider(db, ops, 'org-apparel');
    const corrected = detail.bundle.records.capabilities.find((r) => r.id === capability.id)!;
    expect(corrected.data.title).toBe(correction.value);
    expect(corrected.verificationStatus).toBe('provider_reported');
    expect(detail.provenance.some((p) => p.entityId === capability.id && p.source === 'operations_correction' && p.actorUserId === ops.userId)).toBe(true);
    const event = detail.history.find((h) => h.action === 'operations.field_corrected');
    expect(event).toMatchObject({ actorUserId: ops.userId, reason: correction.reason });
    expect(JSON.stringify(event?.details)).toContain('Apparel manufacturing');

    await eco.correctEcoProviderField(db, ops, {
      organizationId: 'org-apparel', entity: 'identity', id: 'org-apparel',
      field: 'registrationNumber', value: 'REG-CORRECTED-123', reason: 'Corrected against the uploaded registration.'
    });
    const storedAudit = await db.select().from(s.providerEcosystemAudit)
      .where(eq(s.providerEcosystemAudit.action, 'operations.field_corrected'));
    expect(JSON.stringify(storedAudit)).not.toContain('REG-CORRECTED-123');
    expect(JSON.stringify(storedAudit)).not.toContain('REG-SECRET-apparel');
    const afterSecret = await eco.getEcoOpsProvider(db, ops, 'org-apparel');
    expect(JSON.stringify(afterSecret.history)).toContain('REG-CORRECTED-123');

    await eco.correctEcoProviderField(db, ops, {
      organizationId: 'org-apparel', entity: 'capacity', id: 'org-apparel',
      field: 'attributes.productionLines', value: ['Cut and sew line', 'Packing line'], reason: 'Added the packing line shown in the catalog.'
    });

    await db.insert(s.organization).values({
      id: 'org-uninitialized', name: 'New provider', slug: 'org-uninitialized', kind: 'provider', createdAt: new Date()
    });
    const matching = await eco.getEcoOpsOpportunity(db, ops, opportunityId);
    expect(matching.providers.some((p) => p.organizationId === 'org-uninitialized')).toBe(true);
    expect(matching.history.length).toBeGreaterThan(0);
    expect(matching.history[0]!.evidence).toHaveProperty('explanation');
    expect(matching.history[0]!.providerName).toBeTruthy();

    await db.insert(s.user).values({ id: 'finance-user', name: 'Finance user', email: 'finance@example.test', emailVerified: true });
    await db.insert(s.member).values({ id: 'm-finance', organizationId: 'org-apparel', userId: 'finance-user', role: 'finance' });
    const finance = { userId: 'finance-user', organizationId: 'org-apparel' };
    const team = await eco.getEcoTeam(db, finance);
    expect(team.members.length).toBeGreaterThan(0);
    const financeOpportunities = await eco.listEcoBillingOpportunities(db, finance);
    expect(financeOpportunities.map((o) => o.id)).toContain(opportunityId);
    expect(JSON.stringify(financeOpportunities)).not.toContain('90000');
    await expect(eco.listEcoOpportunities(db, finance)).rejects.toThrow();
    await expect(eco.getProviderEcoWorkspace(db, finance)).rejects.toThrow();
    await expect(eco.listEcoBillingOpportunities(db, buyer)).rejects.toThrow();

    const suggestion = (title: string) => ({
      entity: 'capabilities', recordId: null,
      fields: [{ field: 'title', value: title, sourceId: 'provider-input', quote: title, confidence: 90 }]
    });
    const ai = await eco.storeEcoAiSuggestion(db, actor, {
      task: 'suggest_capabilities', promptVersion: 'provider-assistant-v2', model: 'test',
      output: { answer: '', suggestions: [suggestion('First suggestion'), suggestion('Second suggestion')], questions: [] }
    });
    await expect(eco.decideEcoAiSuggestion(db, actor, { id: ai.id, decision: 'dismiss', suggestionIndex: 5 })).rejects.toThrow();
    await expect(eco.decideEcoAiSuggestion(db, actor, { id: ai.id, decision: 'dismiss', suggestionIndex: 0 }))
      .resolves.toMatchObject({ status: 'pending' });
    const [remaining] = await db.select().from(s.providerAiSuggestions).where(eq(s.providerAiSuggestions.id, ai.id));
    expect(remaining!.status).toBe('pending');
    expect((remaining!.output as { suggestions: Array<{ fields: Array<{ value: string }> }> }).suggestions.map((x) => x.fields[0]!.value))
      .toEqual(['Second suggestion']);
    await expect(eco.decideEcoAiSuggestion(db, actor, { id: ai.id, decision: 'dismiss', suggestionIndex: 0 }))
      .resolves.toMatchObject({ status: 'dismissed' });
  }, 60000);

  it('protects proposal drafts and private attachments and supports early buyer clarifications', async () => {
    const actor = actors.apparel!;
    const [original] = await db.select().from(s.opportunities).where(eq(s.opportunities.id, opportunityId));
    const [opp] = await db.insert(s.opportunities).values({
      projectId: original!.projectId, title: 'Additional cotton shirt order',
      publicBrief: 'Manufacture additional cotton shirts.', categorySlug: 'apparel-manufacturing',
      createdByUserId: ops.userId, status: 'published', publishedAt: new Date()
    }).returning();
    const oid = opp!.id;
    await db.insert(s.opportunityMatches).values({
      opportunityId: oid, providerOrganizationId: actor.organizationId!, eligibilityReason: 'Apparel manufacturing'
    });

    const question = await eco.postEcoQuestion(db, actor, { opportunityId: oid, body: 'What packaging is required?' });
    expect(await eco.listEcoBuyerClarifications(db, buyer, oid)).toEqual([
      { id: actor.organizationId, released: false }
    ]);
    await expect(eco.listEcoBuyerClarifications(db, otherBuyer, oid)).rejects.toThrow();
    await expect(eco.postEcoQuestion(db, buyer, {
      opportunityId: oid, providerOrganizationId: actor.organizationId!, body: 'Starting a new conversation'
    })).rejects.toThrow();
    await eco.postEcoQuestion(db, buyer, {
      opportunityId: oid, providerOrganizationId: actor.organizationId!,
      kind: 'response', body: 'Use recyclable cartons.', parentId: question.id
    });
    expect((await eco.listEcoQuestions(db, actor, oid)).questions.map((q) => q.body)).toContain('Use recyclable cartons.');

    const draft = await eco.saveEcoProposal(db, actor, {
      opportunityId: oid, title: 'Initial', lines: [{ description: 'Cotton', quantity: '', unitPrice: '' }], submit: false
    });
    expect(draft.status).toBe('draft');
    const savedDraft = await eco.getEcoDeal(db, actor, draft.proposalId);
    expect(savedDraft.versions[0]!.detail!.validUntil).toBeNull();
    expect(savedDraft.versions[0]!.detail!.details).toMatchObject({ title: 'Initial', currency: '' });

    const full = {
      opportunityId: oid, title: 'Additional shirts',
      summary: 'Production of additional cotton shirts.',
      understanding: 'The buyer needs additional cotton shirts.',
      solution: 'Cut and sew production with inspection.',
      lines: [{ description: 'Cotton shirts', quantity: '100', unit: 'units', unitPrice: '50.00' }],
      currency: 'EGP', leadTimeDays: 10, deliverySchedule: 'Single delivery',
      paymentTerms: 'Paid directly to provider', validUntil: future(30), submit: true
    };
    await expect(eco.saveEcoProposal(db, actor, { opportunityId: oid, title: 'Incomplete', submit: true })).rejects.toThrow();

    const privateFile = await eco.uploadProviderFile(db, actor, {
      entityType: 'proposal', entityId: draft.proposalId, purpose: 'document', visibility: 'private'
    }, { name: 'private-costing.pdf', bytes: pdf });
    const sharedFile = await eco.uploadProviderFile(db, actor, {
      entityType: 'proposal', entityId: draft.proposalId, purpose: 'document', visibility: 'shared',
      sharedOrganizationIds: [buyer.organizationId!]
    }, { name: 'shared-specification.pdf', bytes: pdf });

    const submitted = await eco.saveEcoProposal(db, actor, { ...full, expectedVersion: draft.versionNumber });
    await eco.operateEcoProposal(db, ops, draft.proposalId, 'review', '');
    await expect(eco.postEcoNegotiation(db, actor, draft.proposalId, 'Early negotiation')).rejects.toThrow();
    await eco.operateEcoProposal(db, ops, draft.proposalId, 'shortlist', 'Relevant apparel manufacturing proposal.');

    const revision = await eco.saveEcoProposal(db, actor, {
      opportunityId: oid, title: 'Private revision draft', submit: false,
      expectedVersion: submitted.versionNumber, revisionReason: 'Private revision reason'
    });
    expect(revision.status).toBe('shortlisted');
    expect(revision.versionNumber).toBe(submitted.versionNumber);
    await expect(eco.saveEcoProposal(db, actor, {
      ...full, expectedVersion: submitted.versionNumber, expectedLatestVersion: submitted.versionNumber
    })).rejects.toThrow();

    const buyerDeal = await eco.getEcoDeal(db, buyer, draft.proposalId);
    const serialized = JSON.stringify(buyerDeal);
    expect(serialized).not.toContain('Private revision');
    expect(serialized).not.toContain('private-costing.pdf');
    expect(buyerDeal.files.map((f) => f.id)).toEqual([sharedFile.id]);
    await expect(eco.readProviderFile(db, buyer, privateFile.id)).rejects.toThrow();
    expect((await eco.readProviderFile(db, buyer, sharedFile.id)).mimeType).toBe('application/pdf');
    await expect(eco.postEcoNegotiation(db, actor, draft.proposalId, 'Private file', [privateFile.id])).rejects.toThrow();
    await eco.postEcoNegotiation(db, actor, draft.proposalId, 'Shared specification', [sharedFile.id]);

    await eco.createEcoAgreement(db, buyer, {
      proposalId: draft.proposalId, title: 'Additional shirt agreement',
      scopeSummary: 'Manufacture additional cotton shirts.',
      commercialTerms: 'Buyer pays the provider directly.'
    });
    await eco.saveEcoProposal(db, actor, {
      ...full, title: 'Unreviewed revised offer', expectedVersion: submitted.versionNumber,
      expectedLatestVersion: revision.latestVersion, revisionReason: 'Submitted revision'
    });
    const afterRevision = await eco.getEcoDeal(db, buyer, draft.proposalId);
    expect(JSON.stringify(afterRevision)).not.toContain('Unreviewed revised offer');
    const listed = (await eco.listEcoDeals(db, buyer)).find((d) => d.id === draft.proposalId);
    expect(listed?.title).toBe('Additional shirts');

    await eco.updateProviderFile(db, actor, privateFile.id, {
      visibility: 'shared', sharedOrganizationIds: [buyer.organizationId!]
    });
    const latest = await eco.getEcoDeal(db, actor, draft.proposalId);
    await eco.operateEcoProposal(db, ops, draft.proposalId, 'shortlist', 'Revised proposal reviewed and approved.');
    expect((await eco.getEcoDeal(db, buyer, draft.proposalId)).versions[0]!.versionNumber).toBe(latest.proposal.currentVersion);
    expect((await eco.readProviderFile(db, buyer, privateFile.id)).mimeType).toBe('application/pdf');
  });

  it('separates hybrid fees and allows connection fees for closed shortlisted opportunities', async () => {
    const actor = actors.apparel!;
    const [original] = await db.select().from(s.opportunities).where(eq(s.opportunities.id, opportunityId));
    const [opp] = await db.insert(s.opportunities).values({
      projectId: original!.projectId, title: 'Hybrid fee opportunity',
      publicBrief: 'Manufacture cotton shirts.', categorySlug: 'apparel-manufacturing',
      createdByUserId: ops.userId, status: 'published', publishedAt: new Date()
    }).returning();
    const oid = opp!.id;
    await db.insert(s.opportunityMatches).values({
      opportunityId: oid, providerOrganizationId: actor.organizationId!, eligibilityReason: 'Apparel manufacturing'
    });
    const plan = await eco.createEcoFeePlan(db, ops, {
      name: 'Hybrid test plan', model: 'hybrid', amount: '200.00', currency: 'EGP',
      billingPeriod: 'monthly', categorySlug: 'apparel-manufacturing',
      components: [{ kind: 'qualified_access', amount: '20.00' }, { kind: 'connection', amount: '30.00' }]
    });
    await eco.setEcoFeePlanActive(db, ops, plan.id, true, true);
    try {
      const fees = await eco.applicableProviderFees(db, actor.organizationId!, oid, 'apparel-manufacturing');
      expect(fees.map((f) => [f.component, f.amount])).toEqual([['qualified_access', '20.00'], ['connection', '30.00']]);
      const access = await eco.confirmEcoProviderFee(db, actor, {
        planId: plan.id, opportunityId: oid, component: 'qualified_access',
        confirmed: true, expectedAmount: '20.00', expectedCurrency: 'EGP'
      });
      await db.update(s.platformInvoices).set({ status: 'paid' }).where(eq(s.platformInvoices.id, access.invoiceId));
      await expect(eco.assertProviderFees(db, actor.organizationId!, oid, 'apparel-manufacturing', 'proposal')).resolves.toBeUndefined();
      await expect(eco.assertProviderFees(db, actor.organizationId!, oid, 'apparel-manufacturing', 'connection')).rejects.toThrow();

      const proposal = await eco.saveEcoProposal(db, actor, {
        opportunityId: oid, title: 'Hybrid fee proposal',
        summary: 'Production of cotton shirts for this order.',
        understanding: 'The buyer needs cotton shirts delivered.',
        solution: 'Cut and sew production with inspection.',
        lines: [{ description: 'Cotton shirts', quantity: '100', unitPrice: '50.00' }],
        currency: 'EGP', leadTimeDays: 10, deliverySchedule: 'Single delivery',
        paymentTerms: 'Paid directly to provider', validUntil: future(30), submit: true
      });
      await db.update(s.opportunities).set({ status: 'closed' }).where(eq(s.opportunities.id, oid));
      const connection = {
        planId: plan.id, opportunityId: oid, component: 'connection' as const,
        confirmed: true, expectedAmount: '30.00', expectedCurrency: 'EGP'
      };
      await expect(eco.confirmEcoProviderFee(db, actor, connection)).rejects.toThrow();
      await eco.operateEcoProposal(db, ops, proposal.proposalId, 'shortlist', 'Relevant apparel manufacturing proposal.');
      expect((await eco.listEcoBillingOpportunities(db, actor)).find((o) => o.id === oid)?.connectionAvailable).toBe(true);
      await expect(eco.confirmEcoProviderFee(db, actor, {
        ...connection, component: 'qualified_access', expectedAmount: '20.00'
      })).rejects.toThrow();
      const charge = await eco.confirmEcoProviderFee(db, actor, connection);
      expect(charge.invoiceId).not.toBe(access.invoiceId);
      expect((await eco.confirmEcoProviderFee(db, actor, connection)).existing).toBe(true);
      await db.update(s.opportunities).set({ status: 'cancelled' }).where(eq(s.opportunities.id, oid));
      await expect(eco.confirmEcoProviderFee(db, actor, connection)).rejects.toThrow();
    } finally {
      await eco.setEcoFeePlanActive(db, ops, plan.id, false, false);
    }
  });

  it('enforces expiration and account suspension', async () => {
    await db.update(s.providerDocumentDetails).set({ expirationDate: '2026-01-02' })
      .where(eq(s.providerDocumentDetails.id, documentId));
    await db.update(s.providerVerificationDocuments).set({ expiresAt: new Date('2026-01-02T00:00:00Z') })
      .where(eq(s.providerVerificationDocuments.id, documentId));
    const workspace = await eco.getProviderEcoWorkspace(db, actors.apparel!);
    expect(workspace.bundle.records.documents[0]!.verificationStatus).toBe('expired');
    expect((await eco.getEcoPublicProfile(db, 'org-apparel')).verified).toBe(false);

    await eco.setEcoProviderAccount(db, ops, 'org-apparel', 'suspended', 'Suspended for a documented compliance review.');
    await expect(eco.getEcoPublicProfile(db, 'org-apparel')).rejects.toThrow();
    await expect(eco.saveProviderRecord(db, actors.apparel!, 'availability', { data: { status: 'available' } })).rejects.toThrow();
    await eco.setEcoProviderAccount(db, ops, 'org-apparel', 'active', 'Compliance review completed successfully.');
    expect((await eco.getEcoPublicProfile(db, 'org-apparel')).organizationId).toBe('org-apparel');
  });
});
