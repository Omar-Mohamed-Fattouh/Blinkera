import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, inArray, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import { roleAllows } from '@blinkera/domain/authorization';
import { validDate } from '@blinkera/domain/provider-ecosystem';
import {
  compareIntelligenceMatches,
  matchProviderIntelligence,
  type IntelligenceMatch,
  type MatchOpportunity,
  type OpportunityCriteria
} from '@blinkera/domain/provider-intelligence';
import {
  calculateProposalTotals,
  opportunityCriteriaSchema,
  proposalDraftSchema,
  sanitizeOpportunityText,
  structuredProposalSchema
} from '@blinkera/domain/provider-commercial';
import { authorizePlatformAction } from './access';
import { syncPublishedMatchesForProvider } from './opportunities';
import * as s from './schema';
import {
  audit, conflict, createProviderBundleLoader, deny, hash, invalid, isOps, iso, loadProviderBundle, lockKey,
  membershipOf, missing, normalizeNumber, notifyOrg,
  type EcoActor, type EcoDb, type ProviderBundle
} from './provider-eco-core';
import { requireProvider } from './provider-eco-core';
import { buyerProposalRelease, proposalFileSharedWith, toIntelligence, wrapValidation } from './provider-eco-profile';

export function criteriaFromRow(row: typeof s.providerOpportunityRequirements.$inferSelect | null | undefined): OpportunityCriteria {
  if (!row) return {};
  const arr = (v: unknown) => Array.isArray(v) ? v as string[] : [];
  return {
    buyerIndustry: row.buyerIndustry,
    requiredProducts: arr(row.requiredProducts),
    requiredCapabilities: arr(row.requiredCapabilities),
    specifications: arr(row.specifications),
    quantity: row.quantity === null ? null : normalizeNumber(row.quantity),
    quantityUnit: row.quantityUnit,
    scope: row.scope,
    location: row.location,
    country: row.country,
    remote: row.remote,
    timeline: row.timeline,
    maxLeadTimeDays: row.maxLeadTimeDays,
    requiredCertifications: arr(row.requiredCertifications),
    deliveryRequirements: arr(row.deliveryRequirements),
    mandatoryConstraints: arr(row.mandatoryConstraints),
    budgetMin: row.budgetMin,
    budgetMax: row.budgetMax,
    currency: row.currency,
    urgent: row.urgent
  };
}

export async function loadOpportunity(db: EcoDb, opportunityId: string) {
  if (!z.uuid().safeParse(opportunityId).success) return missing('Opportunity not found.');
  const [row] = await db.select({
    opportunity: s.opportunities,
    buyerOrganizationId: s.projects.organizationId,
    projectName: s.projects.name,
    requirements: s.providerOpportunityRequirements
  }).from(s.opportunities)
    .innerJoin(s.projects, eq(s.projects.id, s.opportunities.projectId))
    .leftJoin(s.providerOpportunityRequirements, eq(s.providerOpportunityRequirements.opportunityId, s.opportunities.id))
    .where(eq(s.opportunities.id, opportunityId)).limit(1);
  if (!row) return missing('Opportunity not found.');
  return row;
}

export async function loadOpportunities(db: EcoDb, opportunityIds: string[]) {
  const ids = [...new Set(opportunityIds)].filter((id) => z.uuid().safeParse(id).success);
  const result = new Map<string, Awaited<ReturnType<typeof loadOpportunity>>>();
  for (let offset = 0; offset < ids.length; offset += 500) {
    const rows = await db.select({
      opportunity: s.opportunities,
      buyerOrganizationId: s.projects.organizationId,
      projectName: s.projects.name,
      requirements: s.providerOpportunityRequirements
    }).from(s.opportunities)
      .innerJoin(s.projects, eq(s.projects.id, s.opportunities.projectId))
      .leftJoin(s.providerOpportunityRequirements, eq(s.providerOpportunityRequirements.opportunityId, s.opportunities.id))
      .where(inArray(s.opportunities.id, ids.slice(offset, offset + 500)));
    for (const row of rows) result.set(row.opportunity.id, row);
  }
  return result;
}

export function toMatchOpportunity(row: Awaited<ReturnType<typeof loadOpportunity>>): MatchOpportunity {
  return {
    id: row.opportunity.id,
    title: sanitizeOpportunityText(row.opportunity.title),
    brief: sanitizeOpportunityText(row.requirements?.publicSummary || row.opportunity.publicBrief, { hideBudget: true }),
    category: row.opportunity.categorySlug,
    customerOrganizationId: row.buyerOrganizationId,
    criteria: criteriaFromRow(row.requirements)
  };
}

export async function providerResponseRate(db: EcoDb, organizationId: string): Promise<number | null> {
  const rows = await db.select().from(s.providerOpportunityQuestions)
    .where(eq(s.providerOpportunityQuestions.organizationId, organizationId));
  const incoming = rows.filter((r) => r.authorKind === 'customer');
  if (!incoming.length) return null;
  const answered = incoming.filter((q) => rows.some((r) => r.parentId === q.id && r.authorKind === 'provider')).length;
  return answered / incoming.length;
}

export async function persistMatch(
  db: EcoDb,
  bundle: ProviderBundle,
  opportunity: MatchOpportunity,
  responseRate?: number | null,
  batch?: MatchHistoryBatch
): Promise<IntelligenceMatch> {
  const match = matchProviderIntelligence(toIntelligence(bundle, responseRate), opportunity);
  const fingerprint = hash(JSON.stringify(match));
  let previous: string | undefined;
  if (batch) {
    previous = batch.latest.get(opportunity.id);
  } else {
    const [latest] = await db.select({ fingerprint: s.providerMatchHistory.fingerprint })
      .from(s.providerMatchHistory)
      .where(and(
        eq(s.providerMatchHistory.organizationId, bundle.organizationId),
        eq(s.providerMatchHistory.opportunityId, opportunity.id)
      ))
      .orderBy(desc(s.providerMatchHistory.createdAt)).limit(1);
    previous = latest?.fingerprint;
  }
  if (previous !== fingerprint) {
    const value = {
      organizationId: bundle.organizationId,
      opportunityId: opportunity.id,
      eligibility: match.eligibility,
      score: match.score,
      algorithmVersion: match.algorithmVersion,
      evidence: match,
      fingerprint
    };
    if (batch) {
      batch.pending.push(value);
      batch.latest.set(opportunity.id, fingerprint);
    } else {
      await db.insert(s.providerMatchHistory).values(value);
    }
  }
  return match;
}

export type MatchHistoryBatch = {
  latest: Map<string, string>;
  pending: Array<typeof s.providerMatchHistory.$inferInsert>;
};

export async function createProviderMatchHistoryBatch(
  db: EcoDb,
  organizationId: string,
  opportunityIds: string[]
): Promise<MatchHistoryBatch> {
  const batch: MatchHistoryBatch = { latest: new Map(), pending: [] };
  for (let offset = 0; offset < opportunityIds.length; offset += 500) {
    const history = await db.select({
      opportunityId: s.providerMatchHistory.opportunityId,
      fingerprint: s.providerMatchHistory.fingerprint
    }).from(s.providerMatchHistory)
      .where(and(
        eq(s.providerMatchHistory.organizationId, organizationId),
        inArray(s.providerMatchHistory.opportunityId, opportunityIds.slice(offset, offset + 500))
      ))
      .orderBy(desc(s.providerMatchHistory.createdAt));
    for (const item of history) {
      if (!batch.latest.has(item.opportunityId)) batch.latest.set(item.opportunityId, item.fingerprint);
    }
  }
  return batch;
}

export async function flushMatchHistoryBatch(db: EcoDb, batch: MatchHistoryBatch) {
  for (let offset = 0; offset < batch.pending.length; offset += 200) {
    await db.insert(s.providerMatchHistory).values(batch.pending.slice(offset, offset + 200));
  }
  batch.pending.length = 0;
}

export async function createMatchHistoryWriter(db: EcoDb, opportunity: MatchOpportunity) {
  const history = await db.select({
    organizationId: s.providerMatchHistory.organizationId,
    fingerprint: s.providerMatchHistory.fingerprint
  }).from(s.providerMatchHistory)
    .where(eq(s.providerMatchHistory.opportunityId, opportunity.id))
    .orderBy(desc(s.providerMatchHistory.createdAt));
  const latest = new Map<string, string>();
  for (const row of history) {
    if (!latest.has(row.organizationId)) latest.set(row.organizationId, row.fingerprint);
  }
  const pending: Array<typeof s.providerMatchHistory.$inferInsert> = [];
  return {
    record(bundle: ProviderBundle): IntelligenceMatch {
      const match = matchProviderIntelligence(toIntelligence(bundle), opportunity);
      const fingerprint = hash(JSON.stringify(match));
      if (latest.get(bundle.organizationId) !== fingerprint) {
        pending.push({
          organizationId: bundle.organizationId,
          opportunityId: opportunity.id,
          eligibility: match.eligibility,
          score: match.score,
          algorithmVersion: match.algorithmVersion,
          evidence: match,
          fingerprint
        });
        latest.set(bundle.organizationId, fingerprint);
      }
      return match;
    },
    async flush() {
      for (let offset = 0; offset < pending.length; offset += 200) {
        await db.insert(s.providerMatchHistory).values(pending.slice(offset, offset + 200));
      }
      pending.length = 0;
    }
  };
}

export async function requireProviderOpportunity(db: EcoDb, actor: EcoActor, opportunityId: string, write = false) {
  const access = await requireProvider(db, actor, write ? 'respond' : 'read');
  const row = await loadOpportunity(db, opportunityId);
  const [match] = await db.select().from(s.opportunityMatches).where(and(
    eq(s.opportunityMatches.opportunityId, opportunityId),
    eq(s.opportunityMatches.providerOrganizationId, access.organizationId)
  )).limit(1);
  if (!match || match.status === 'withdrawn') return missing('Opportunity not found.');
  if (row.opportunity.status === 'draft') return missing('Opportunity not found.');
  return { access, row, match };
}

// Partial refunds retain the entitlement; disputes suspend it.
const providerEntitlementStatus = sql<string>`case
  when exists (
    select 1 from ${s.paymentIntents}
    where ${s.paymentIntents.platformInvoiceId} = ${s.platformInvoices.id}
      and ${s.paymentIntents.status} = 'DISPUTED'
  ) then 'disputed'
  when ${s.platformInvoices.status} = 'partially_refunded' then 'paid'
  else ${s.platformInvoices.status}
end`;

type ProviderFeeCache = {
  plans?: Array<typeof s.providerFeePlans.$inferSelect>;
  charges?: Array<{
    charge: typeof s.providerFeeCharges.$inferSelect;
    invoiceStatus: typeof s.platformInvoices.$inferSelect.status;
  }>;
};

export async function applicableProviderFees(
  db: EcoDb,
  organizationId: string,
  opportunityId: string,
  category: string | null,
  cache?: ProviderFeeCache
) {
  const plans = cache?.plans ?? await db.select().from(s.providerFeePlans).where(eq(s.providerFeePlans.active, true));
  const charges = cache?.charges ?? await db.select({
    charge: s.providerFeeCharges,
    invoiceStatus: providerEntitlementStatus
  }).from(s.providerFeeCharges)
    .innerJoin(s.platformInvoices, eq(s.platformInvoices.id, s.providerFeeCharges.invoiceId))
    .where(eq(s.providerFeeCharges.organizationId, organizationId));
  if (cache) {
    cache.plans = plans;
    cache.charges = charges;
  }

  const now = new Date();
  const activeSubscription = charges.find((c) =>
    c.charge.opportunityId === null &&
    c.invoiceStatus === 'paid' &&
    c.charge.expiresAt && c.charge.expiresAt > now &&
    plans.some((p) => p.id === c.charge.planId && ['subscription', 'hybrid'].includes(p.model))
  );

  return plans
    .filter((p) => !p.categorySlug || p.categorySlug === category)
    .filter((p) => p.model !== 'subscription')
    .flatMap((p) => {
      const related = charges.filter((c) => c.charge.planId === p.id && c.charge.opportunityId === opportunityId);
      const baseKey = `${organizationId}:${p.id}:${opportunityId}`;
      if (p.model !== 'hybrid') {
        const charge = related.find((c) => c.charge.dedupeKey === baseKey) ?? related[0];
        return [{
          id: p.id,
          name: p.name,
          model: p.model,
          component: null as 'qualified_access' | 'connection' | null,
          amount: p.amount,
          currency: p.currency,
          components: p.components,
          status: charge ? charge.invoiceStatus : 'unpaid',
          invoiceId: charge?.charge.invoiceId ?? null
        }];
      }
      const components = p.components as Array<{ kind: 'qualified_access' | 'connection'; amount: string }>;
      const kinds = [...new Set(components.map((c) => c.kind))];
      const legacy = related.find((c) => c.charge.dedupeKey === baseKey);
      return kinds.map((kind) => {
        const selected = components.filter((c) => c.kind === kind);
        const sum = selected.reduce((total, c) => {
          const [whole = '0', fraction = ''] = c.amount.split('.');
          return total + BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0').slice(0, 2));
        }, 0n);
        const charge = legacy ?? related.find((c) => c.charge.dedupeKey === `${baseKey}:${kind}`);
        return {
          id: p.id,
          name: p.name,
          model: p.model,
          component: kind as 'qualified_access' | 'connection' | null,
          amount: `${sum / 100n}.${(sum % 100n).toString().padStart(2, '0')}`,
          currency: p.currency,
          components: selected as unknown,
          status: charge ? charge.invoiceStatus : activeSubscription ? 'covered' : 'unpaid',
          invoiceId: charge?.charge.invoiceId ?? null
        };
      });
    });
}

export async function listEcoBillingOpportunities(db: EcoDb, actor: EcoActor) {
  await requireProvider(db, actor, 'finance');
  const rows = await listEcoOpportunitiesInternal(db, actor, true);
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    category: row.category,
    status: row.status,
    closed: row.closed,
    expired: row.expired,
    connectionAvailable: row.status === 'closed' && ['shortlisted', 'accepted'].includes(row.proposalStatus ?? ''),
    match: { eligibility: row.match.eligibility }
  }));
}

export async function listEcoOpportunities(db: EcoDb, actor: EcoActor) {
  return listEcoOpportunitiesInternal(db, actor, false);
}

async function listEcoOpportunitiesInternal(db: EcoDb, actor: EcoActor, billing: boolean) {
  const access = await requireProvider(db, actor, billing ? 'finance' : 'read');
  const org = access.organizationId;
  const bundle = await loadProviderBundle(db, org);
  if (!billing && bundle.listingStatus === 'listed' && bundle.state.accountStatus === 'active') {
    await syncPublishedMatchesForProvider(db, { providerOrganizationId: org, actorUserId: actor.userId });
  }
  const matches = await db.select().from(s.opportunityMatches).where(and(
    eq(s.opportunityMatches.providerOrganizationId, org),
    ne(s.opportunityMatches.status, 'withdrawn')
  ));
  const states = await db.select().from(s.providerOpportunityStates).where(eq(s.providerOpportunityStates.organizationId, org));
  const proposals = await db.select().from(s.proposals).where(eq(s.proposals.providerOrganizationId, org));
  const responseRate = await providerResponseRate(db, org);
  const result = [];
  const opportunityIds = matches.map((m) => m.opportunityId);
  const opportunityRows = await loadOpportunities(db, opportunityIds);
  const historyBatch = billing ? undefined : await createProviderMatchHistoryBatch(db, org, opportunityIds);
  const feeCache: ProviderFeeCache = {};
  for (const m of matches) {
    const row = opportunityRows.get(m.opportunityId) ?? await loadOpportunity(db, m.opportunityId);
    if (row.opportunity.status === 'draft') continue;
    const opportunity = toMatchOpportunity(row);
    const match = billing
      ? matchProviderIntelligence(toIntelligence(bundle, responseRate), opportunity)
      : await persistMatch(db, bundle, opportunity, responseRate, historyBatch);
    const state = states.find((st) => st.opportunityId === m.opportunityId);
    const proposal = proposals.find((p) => p.opportunityId === m.opportunityId);
    const req = row.requirements;
    const expired = Boolean(req?.proposalDeadline && req.proposalDeadline.getTime() < Date.now());
    const closed = ['closed', 'cancelled'].includes(row.opportunity.status);
    const criteria = { ...opportunity.criteria };
    if (!req?.budgetVisible) {
      criteria.budgetMin = null;
      criteria.budgetMax = null;
    }
    // Matching itself must not reveal a hidden budget through its explanation.
    const safeMatch = redactMatchBudget(match);
    result.push({
      id: row.opportunity.id,
      title: opportunity.title,
      brief: opportunity.brief,
      category: row.opportunity.categorySlug,
      status: row.opportunity.status,
      publishedAt: iso(row.opportunity.publishedAt),
      invited: m.status === 'invited',
      saved: state?.saved ?? false,
      dismissed: state?.dismissed ?? false,
      viewed: Boolean(state?.firstViewedAt),
      expired,
      closed,
      proposalId: proposal?.id ?? null,
      proposalStatus: proposal?.status ?? null,
      criteria,
      budgetVisible: Boolean(req?.budgetVisible),
      proposalDeadline: iso(req?.proposalDeadline),
      constraints: Array.isArray(req?.constraints) ? req!.constraints as string[] : [],
      responseInformation: sanitizeOpportunityText(req?.responseInformation ?? ''),
      match: safeMatch,
      fees: match.eligibility === 'ineligible' ? [] : await applicableProviderFees(db, org, row.opportunity.id, row.opportunity.categorySlug, feeCache)
    });
  }
  if (historyBatch) await flushMatchHistoryBatch(db, historyBatch);
  return result.sort((a, b) => compareIntelligenceMatches(a.match, b.match));
}

function redactMatchBudget(match: IntelligenceMatch): IntelligenceMatch {
  // Commercial compatibility is numeric only; no budget values are stored in explanations.
  return match;
}

export async function setEcoOpportunityState(
  db: EcoDb,
  actor: EcoActor,
  opportunityId: string,
  action: 'save' | 'unsave' | 'dismiss' | 'restore' | 'view',
  reason = ''
) {
  return db.transaction(async (tx) => {
    const { access, row } = await requireProviderOpportunity(tx, actor, opportunityId, false);
    if (action !== 'view' && !roleAllows(access.role, 'opportunity:respond')) deny();
    const org = access.organizationId;
    await lockKey(tx, `opp-state:${org}:${opportunityId}`);
    const [existing] = await tx.select().from(s.providerOpportunityStates).where(and(
      eq(s.providerOpportunityStates.organizationId, org),
      eq(s.providerOpportunityStates.opportunityId, opportunityId)
    )).limit(1);
    const now = new Date();
    const patch: Partial<typeof s.providerOpportunityStates.$inferInsert> = { updatedAt: now };
    if (action === 'save') patch.saved = true;
    if (action === 'unsave') patch.saved = false;
    if (action === 'dismiss') {
      patch.dismissed = true;
      patch.dismissReason = reason.slice(0, 500);
    }
    if (action === 'restore') {
      patch.dismissed = false;
      patch.dismissReason = '';
    }
    if (action === 'view') {
      patch.firstViewedAt = existing?.firstViewedAt ?? now;
      patch.lastViewedAt = now;
    }
    if (existing) {
      await tx.update(s.providerOpportunityStates).set(patch).where(eq(s.providerOpportunityStates.id, existing.id));
    } else {
      await tx.insert(s.providerOpportunityStates).values({ organizationId: org, opportunityId, ...patch });
    }
    if (action === 'view') {
      const bundle = await loadProviderBundle(tx, org);
      const match = matchProviderIntelligence(toIntelligence(bundle), toMatchOpportunity(row));
      if (match.eligibility !== 'ineligible') {
        await tx.insert(s.providerActivity).values({
          organizationId: org,
          actorUserId: actor.userId,
          kind: 'qualified_opportunity_view',
          opportunityId,
          dedupeKey: `opportunity:${org}:${opportunityId}`
        }).onConflictDoNothing();
      }
    }
    return { ok: true };
  });
}

export async function saveEcoOpportunityRequirements(db: EcoDb, actor: EcoActor, opportunityId: string, raw: unknown) {
  try {
    const input = opportunityCriteriaSchema.parse(raw);
    return await db.transaction(async (tx) => {
      const row = await loadOpportunity(tx, opportunityId);
      const ops = await authorizePlatformAction(tx, { userId: actor.userId, permission: 'opportunity:prepare' });
      const buyer = await membershipOf(tx, actor.userId, actor.organizationId);
      const buyerAllowed = buyer?.kind === 'customer' &&
        actor.organizationId === row.buyerOrganizationId &&
        roleAllows(buyer.role, 'project:update');
      if (!ops && !buyerAllowed) deny();
      if (['closed', 'cancelled'].includes(row.opportunity.status)) conflict('This opportunity is closed.');

      // Only the buyer can authorize disclosure of its budget. Operations may hide it.
      if (input.budgetVisible && !buyerAllowed) {
        const previous = row.requirements;
        if (!previous?.budgetVisible || previous.budgetMin !== input.budgetMin && normalizeNullable(previous.budgetMin) !== normalizeNullable(input.budgetMin) ||
            normalizeNullable(previous.budgetMax) !== normalizeNullable(input.budgetMax) || previous.currency !== input.currency) {
          deny('Only the buyer can authorize disclosure of the budget.');
        }
      }

      const values = {
        ...input,
        proposalDeadline: input.proposalDeadline ? new Date(input.proposalDeadline) : null,
        updatedBy: actor.userId,
        updatedAt: new Date()
      };
      await tx.insert(s.providerOpportunityRequirements).values({ opportunityId, ...values })
        .onConflictDoUpdate({ target: s.providerOpportunityRequirements.opportunityId, set: values });
      await audit(tx, {
        organizationId: row.buyerOrganizationId,
        actorUserId: actor.userId,
        action: 'opportunity.requirements_updated',
        entityType: 'opportunity',
        entityId: opportunityId,
        details: { budgetVisible: input.budgetVisible }
      });
      return { opportunityId };
    });
  } catch (error) {
    return wrapValidation(error);
  }
}

function normalizeNullable(value: string | null | undefined) {
  return value == null ? null : normalizeNumber(value);
}

export async function saveEcoProposal(db: EcoDb, actor: EcoActor, raw: unknown) {
  try {
    const submitting = typeof raw === 'object' && raw !== null && 'submit' in raw && raw.submit === true;
    const input = submitting ? structuredProposalSchema.parse(raw) : proposalDraftSchema.parse(raw);
    return await db.transaction(async (tx) => {
      const { access, row } = await requireProviderOpportunity(tx, actor, input.opportunityId, true);
      const org = access.organizationId;
      await lockKey(tx, `proposal:${org}:${input.opportunityId}`);
      if (row.opportunity.status !== 'published') conflict('This opportunity is no longer open.');
      if (row.requirements?.proposalDeadline && row.requirements.proposalDeadline.getTime() < Date.now()) {
        conflict('The proposal deadline has passed.');
      }
      if ((input.submit || input.validUntil) && !validDate(input.validUntil)) invalid('Enter a valid proposal validity date.', 'validUntil');
      const validUntil = input.validUntil ? new Date(`${input.validUntil}T23:59:59Z`) : null;
      if (input.submit && (!validUntil || validUntil.getTime() <= Date.now())) {
        invalid('Proposal validity must end in the future.', 'validUntil');
      }

      const bundle = await loadProviderBundle(tx, org);
      const match = await persistMatch(tx, bundle, toMatchOpportunity(row));
      if (match.eligibility === 'ineligible') {
        const failed = match.constraints.filter((c) => c.status === 'failed').map((c) => c.en).join(' ');
        invalid(`Your profile does not meet the mandatory requirements. ${failed}`);
      }
      for (const line of input.lines) {
        if (line.offeringId && !bundle.records.offerings.some((o) => o.id === line.offeringId)) {
          invalid('A selected offering does not belong to your provider profile.', 'lines');
        }
      }

      const totals = calculateProposalTotals({
        lines: input.lines.map((line) => ({ quantity: line.quantity || '0', unitPrice: line.unitPrice || '0' })),
        deliveryCost: input.deliveryCost || '0',
        taxAmount: input.taxAmount || '0'
      });
      const [existing] = await tx.select().from(s.proposals).where(and(
        eq(s.proposals.opportunityId, input.opportunityId),
        eq(s.proposals.providerOrganizationId, org)
      )).limit(1);

      if (existing) {
        if (input.expectedVersion !== undefined && input.expectedVersion !== existing.currentVersion) {
          conflict('This proposal has changed. Reload the latest version.');
        }
        if (!['draft', 'submitted', 'under_review', 'shortlisted'].includes(existing.status)) {
          conflict('This proposal can no longer be revised.');
        }
        const agreements = await tx.select().from(s.agreements).where(eq(s.agreements.proposalId, existing.id));
        if (agreements.some((a) => a.status === 'recorded')) {
          conflict('This proposal already has an accepted agreement. Create an agreement amendment instead.');
        }
      }

      if (input.submit) {
        await assertProviderFees(tx, org, input.opportunityId, row.opportunity.categorySlug, 'proposal');
      }

      const now = new Date();
      let proposalId: string;
      let versionNumber: number;
      const separateRevision = Boolean(existing && existing.status !== 'draft' && !input.submit);
      let latestVersion = existing?.currentVersion ?? 0;
      let previousCurrency = '';
      if (existing) {
        const [latest] = await tx.select().from(s.proposalVersions)
          .where(eq(s.proposalVersions.proposalId, existing.id))
          .orderBy(desc(s.proposalVersions.versionNumber)).limit(1);
        latestVersion = latest?.versionNumber ?? existing.currentVersion;
        previousCurrency = latest?.currency ?? '';
        if (input.expectedLatestVersion !== undefined && input.expectedLatestVersion !== latestVersion) {
          conflict('This proposal has changed. Reload the latest version.');
        }
      }
      const storedCurrency = input.currency || previousCurrency || 'EGP';
      const versionValues = {
        title: input.title,
        summary: input.summary,
        priceAmount: totals.total,
        currency: storedCurrency,
        deliveryTimeline: input.leadTimeDays === null ? '' : `${input.leadTimeDays} days`,
        commercialTerms: input.paymentTerms.slice(0, 1200),
        createdByUserId: actor.userId
      };

      if (!existing) {
        proposalId = randomUUID();
        versionNumber = 1;
        await tx.insert(s.proposals).values({
          id: proposalId,
          opportunityId: input.opportunityId,
          providerOrganizationId: org,
          createdByUserId: actor.userId,
          status: 'draft',
          currentVersion: 1
        });
      } else {
        proposalId = existing.id;
        // Every structured save creates an immutable version for a complete audit trail.
        versionNumber = latestVersion + 1;
      }

      const [version] = await tx.insert(s.proposalVersions).values({
        proposalId,
        versionNumber,
        ...versionValues
      }).returning();
      const versionId = version!.id;

      const { lines, ...details } = input;
      delete (details as { submit?: boolean }).submit;
      delete (details as { expectedVersion?: number }).expectedVersion;
      delete (details as { expectedLatestVersion?: number }).expectedLatestVersion;
      await tx.insert(s.providerProposalDetails).values({
        proposalVersionId: versionId,
        proposalId,
        details: input.submit ? details : { ...details, draftLines: lines },
        subtotal: totals.subtotal,
        deliveryCost: totals.deliveryCost,
        taxAmount: totals.taxAmount,
        total: totals.total,
        currency: storedCurrency,
        validUntil,
        submittedAt: input.submit ? now : null
      });
      const completeLines = lines.flatMap((line, index) => {
        if (!line.quantity || !line.unitPrice) return [];
        return [{
          proposalVersionId: versionId,
          offeringId: line.offeringId,
          description: line.description,
          quantity: line.quantity,
          unit: line.unit,
          unitPrice: line.unitPrice,
          lineTotal: totals.lines[index]!,
          sortOrder: index
        }];
      });
      if (completeLines.length) await tx.insert(s.providerProposalLineItems).values(completeLines);

      if (!separateRevision) {
        await tx.update(s.proposals).set({
          currentVersion: versionNumber,
          status: input.submit ? 'submitted' : 'draft',
          expiresAt: input.submit ? validUntil : null,
          updatedAt: now
        }).where(eq(s.proposals.id, proposalId));

        if (existing?.status === 'shortlisted') {
          // A revised offer must be reviewed again before it is presented to the buyer.
          await tx.delete(s.proposalShortlists).where(eq(s.proposalShortlists.proposalId, proposalId));
        }
        if (existing) {
          // Pending agreement drafts based on an earlier proposal are superseded.
          await tx.update(s.agreements).set({ status: 'cancelled', updatedAt: now }).where(and(
            eq(s.agreements.proposalId, proposalId),
            inArray(s.agreements.status, ['draft', 'pending_review'])
          ));
        }
        await tx.insert(s.proposalEvents).values({
          proposalId,
          actorUserId: actor.userId,
          eventType: existing ? 'revised' : 'created'
        });
      }
      if (input.submit) {
        await tx.insert(s.proposalEvents).values({ proposalId, actorUserId: actor.userId, eventType: 'submitted' });
        for (const question of input.questions) {
          const [duplicate] = await tx.select({ id: s.providerOpportunityQuestions.id })
            .from(s.providerOpportunityQuestions).where(and(
              eq(s.providerOpportunityQuestions.organizationId, org),
              eq(s.providerOpportunityQuestions.opportunityId, input.opportunityId),
              eq(s.providerOpportunityQuestions.body, question)
            )).limit(1);
          if (!duplicate) {
            await tx.insert(s.providerOpportunityQuestions).values({
              organizationId: org,
              opportunityId: input.opportunityId,
              proposalId,
              authorUserId: actor.userId,
              authorKind: 'provider',
              kind: 'clarification',
              body: question
            });
          }
        }
        const platforms = await tx.select({ id: s.organization.id }).from(s.organization).where(eq(s.organization.kind, 'platform'));
        for (const p of platforms) {
          await notifyOrg(tx, {
            organizationId: p.id,
            kind: 'proposal_submitted',
            title: existing ? 'Revised proposal submitted' : 'New proposal submitted',
            body: row.opportunity.title,
            href: `/provider-deals/${proposalId}`,
            actorUserId: actor.userId
          });
        }
      }

      await audit(tx, {
        organizationId: org,
        actorUserId: actor.userId,
        action: input.submit ? 'proposal.submitted' : 'proposal.draft_saved',
        entityType: 'proposal',
        entityId: proposalId,
        reason: input.revisionReason,
        details: {
          versionNumber,
          total: totals.total,
          currency: input.currency,
          leadTimeDays: input.leadTimeDays,
          paymentTerms: input.paymentTerms
        }
      });
      return {
        proposalId,
        versionNumber: separateRevision && existing ? existing.currentVersion : versionNumber,
        latestVersion: versionNumber,
        status: separateRevision && existing ? existing.status : input.submit ? 'submitted' : 'draft',
        totals
      };
    });
  } catch (error) {
    return wrapValidation(error);
  }
}

export async function assertProviderFees(
  db: EcoDb,
  org: string,
  opportunityId: string,
  category: string | null,
  stage: 'proposal' | 'connection'
) {
  const fees = await applicableProviderFees(db, org, opportunityId, category);
  for (const fee of fees) {
    const applies = stage === 'proposal'
      ? ['qualified_access', 'other'].includes(fee.model) || (fee.model === 'hybrid' && fee.component === 'qualified_access')
      : fee.model === 'connection' || (fee.model === 'hybrid' && fee.component === 'connection');
    if (applies && fee.status !== 'paid' && fee.status !== 'covered') {
      conflict(`The provider fee "${fee.name}" (${fee.amount} ${fee.currency}) must be confirmed and paid before continuing.`);
    }
  }
  if (stage === 'proposal') {
    const subscriptions = await db.select().from(s.providerFeePlans).where(and(
      eq(s.providerFeePlans.active, true),
      eq(s.providerFeePlans.model, 'subscription')
    ));
    const relevant = subscriptions.filter((p) => !p.categorySlug || p.categorySlug === category);
    if (relevant.length) {
      const charges = await db.select({ charge: s.providerFeeCharges, status: providerEntitlementStatus })
        .from(s.providerFeeCharges)
        .innerJoin(s.platformInvoices, eq(s.platformInvoices.id, s.providerFeeCharges.invoiceId))
        .where(eq(s.providerFeeCharges.organizationId, org));
      const active = charges.some((c) =>
        relevant.some((p) => p.id === c.charge.planId) &&
        c.status === 'paid' && c.charge.expiresAt && c.charge.expiresAt > new Date()
      );
      if (!active) conflict('An active provider subscription is required to submit proposals.');
    }
  }
}

export type DealAccess = {
  kind: 'provider' | 'customer' | 'platform';
  role: string;
  organizationId: string;
};

export async function getDealContext(db: EcoDb, actor: EcoActor, proposalId: string) {
  if (!z.uuid().safeParse(proposalId).success) return missing('Proposal not found.');
  const [row] = await db.select({
    proposal: s.proposals,
    opportunity: s.opportunities,
    buyerOrganizationId: s.projects.organizationId,
    buyerCreatedBy: s.projects.createdByUserId
  }).from(s.proposals)
    .innerJoin(s.opportunities, eq(s.opportunities.id, s.proposals.opportunityId))
    .innerJoin(s.projects, eq(s.projects.id, s.opportunities.projectId))
    .where(eq(s.proposals.id, proposalId)).limit(1);
  if (!row) return missing('Proposal not found.');

  const m = await membershipOf(db, actor.userId, actor.organizationId);
  let access: DealAccess | null = null;
  if (m?.kind === 'provider' && actor.organizationId === row.proposal.providerOrganizationId && roleAllows(m.role, 'provider:read')) {
    access = { kind: 'provider', role: m.role, organizationId: actor.organizationId! };
  } else if (m?.kind === 'customer' && actor.organizationId === row.buyerOrganizationId && roleAllows(m.role, 'project:read')) {
    const [shortlist] = await db.select().from(s.proposalShortlists).where(eq(s.proposalShortlists.proposalId, proposalId)).limit(1);
    const agreements = await db.select({ id: s.agreements.id }).from(s.agreements).where(eq(s.agreements.proposalId, proposalId)).limit(1);
    if (shortlist || agreements.length || ['shortlisted', 'accepted'].includes(row.proposal.status)) {
      access = { kind: 'customer', role: m.role, organizationId: actor.organizationId! };
    }
  }
  if (!access && await isOps(db, actor.userId)) {
    access = { kind: 'platform', role: 'admin', organizationId: '' };
  }
  if (!access) return missing('Proposal not found.');
  return { ...row, access };
}

export async function listEcoDeals(db: EcoDb, actor: EcoActor) {
  const m = await membershipOf(db, actor.userId, actor.organizationId);
  let ids: string[] = [];
  if (m?.kind === 'provider' && roleAllows(m.role, 'provider:read')) {
    ids = (await db.select({ id: s.proposals.id }).from(s.proposals)
      .where(eq(s.proposals.providerOrganizationId, actor.organizationId!))
      .orderBy(desc(s.proposals.updatedAt))).map((r) => r.id);
  } else if (m?.kind === 'customer' && roleAllows(m.role, 'project:read')) {
    const rows = await db.select({ id: s.proposals.id }).from(s.proposals)
      .innerJoin(s.opportunities, eq(s.opportunities.id, s.proposals.opportunityId))
      .innerJoin(s.projects, eq(s.projects.id, s.opportunities.projectId))
      .where(eq(s.projects.organizationId, actor.organizationId!))
      .orderBy(desc(s.proposals.updatedAt));
    ids = rows.map((r) => r.id);
  } else if (await isOps(db, actor.userId)) {
    ids = (await db.select({ id: s.proposals.id }).from(s.proposals).orderBy(desc(s.proposals.updatedAt)).limit(200)).map((r) => r.id);
  } else {
    deny();
  }

  const result = [];
  const dealProviders = ids.length
    ? await db.selectDistinct({ organizationId: s.proposals.providerOrganizationId })
        .from(s.proposals).where(inArray(s.proposals.id, ids))
    : [];
  const loadBundle = createProviderBundleLoader(db, dealProviders.map((p) => p.organizationId));
  const bundles = new Map<string, ProviderBundle>();
  const opportunityCache = new Map<string, Awaited<ReturnType<typeof loadOpportunity>>>();
  for (const id of ids) {
    let context;
    try {
      context = await getDealContext(db, actor, id);
    } catch (error) {
      if (error instanceof Error && error.name === 'ProviderEcoError') continue;
      throw error;
    }
    let visibleVersion = context.proposal.currentVersion;
    if (context.access.kind === 'customer') {
      const release = await buyerProposalRelease(db, context.proposal);
      if (!release.visibleVersions.length) continue;
      visibleVersion = release.visibleVersions[0]!;
    }
    const [version] = await db.select().from(s.proposalVersions).where(and(
      eq(s.proposalVersions.proposalId, id),
      eq(s.proposalVersions.versionNumber, visibleVersion)
    )).limit(1);
    const [detail] = version
      ? await db.select().from(s.providerProposalDetails).where(eq(s.providerProposalDetails.proposalVersionId, version.id)).limit(1)
      : [];
    const [provider] = await db.select({ name: s.organization.name, slug: s.organization.slug })
      .from(s.organization).where(eq(s.organization.id, context.proposal.providerOrganizationId)).limit(1);
    const agreements = await db.select({ agreement: s.agreements, lifecycle: s.providerAgreementLifecycle })
      .from(s.agreements)
      .leftJoin(s.providerAgreementLifecycle, eq(s.providerAgreementLifecycle.agreementId, s.agreements.id))
      .where(eq(s.agreements.proposalId, id))
      .orderBy(desc(s.agreements.versionNumber));
    const [thread] = await db.select().from(s.negotiationThreads).where(eq(s.negotiationThreads.proposalId, id)).limit(1);
    const providerId = context.proposal.providerOrganizationId;
    let bundle = bundles.get(providerId);
    if (!bundle) {
      bundle = await loadBundle(providerId);
      bundles.set(providerId, bundle);
    }
    let opportunity = opportunityCache.get(context.opportunity.id);
    if (!opportunity) {
      opportunity = await loadOpportunity(db, context.opportunity.id);
      opportunityCache.set(context.opportunity.id, opportunity);
    }
    const match = matchProviderIntelligence(toIntelligence(bundle), toMatchOpportunity(opportunity));
    const details = (detail?.details ?? {}) as Record<string, unknown>;

    result.push({
      id,
      opportunityId: context.opportunity.id,
      opportunityTitle: context.opportunity.title,
      providerOrganizationId: context.proposal.providerOrganizationId,
      providerName: bundle.name || provider?.name || '',
      providerSlug: provider?.slug ?? '',
      status: context.proposal.status,
      version: visibleVersion,
      title: version?.title ?? '',
      summary: version?.summary ?? '',
      total: detail?.total ?? version?.priceAmount ?? '',
      currency: version?.currency ?? '',
      deliveryTimeline: version?.deliveryTimeline ?? '',
      warranty: typeof details.warranty === 'string' ? details.warranty : '',
      paymentTerms: typeof details.paymentTerms === 'string' ? details.paymentTerms : version?.commercialTerms ?? '',
      validUntil: iso(detail?.validUntil ?? context.proposal.expiresAt),
      updatedAt: iso(context.proposal.updatedAt),
      negotiationStatus: thread?.status ?? null,
      agreement: agreements[0] ? {
        id: agreements[0].agreement.id,
        status: agreements[0].agreement.status,
        completedAt: iso(agreements[0].lifecycle?.completedAt)
      } : null,
      comparison: {
        eligibility: match.eligibility,
        fit: match.score,
        quality: match.breakdown.find((b) => b.key === 'quality')?.score ?? 0,
        experience: match.breakdown.find((b) => b.key === 'experience')?.score ?? 0,
        capacity: match.breakdown.find((b) => b.key === 'capacity')?.score ?? 0,
        compliance: match.constraints.filter((c) => c.key.startsWith('certification:') || c.key.startsWith('specification:'))
          .map((c) => ({ en: c.en, ar: c.ar, status: c.status })),
        verified: bundle.state.verificationStatus === 'verified'
      }
    });
  }
  return result;
}

export async function getEcoDeal(db: EcoDb, actor: EcoActor, proposalId: string) {
  const context = await getDealContext(db, actor, proposalId);
  const release = context.access.kind === 'customer' ? await buyerProposalRelease(db, context.proposal) : null;
  const versions = await db.select().from(s.proposalVersions)
    .where(eq(s.proposalVersions.proposalId, proposalId))
    .orderBy(desc(s.proposalVersions.versionNumber));
  const resultVersions = [];
  for (const version of versions) {
    const [detail] = await db.select().from(s.providerProposalDetails)
      .where(eq(s.providerProposalDetails.proposalVersionId, version.id)).limit(1);
    if (release && !release.visibleVersions.includes(version.versionNumber)) continue;
    // Private revision drafts belong to the provider until they are submitted.
    if (context.access.kind === 'platform' && version.versionNumber > context.proposal.currentVersion &&
        detail && !detail.submittedAt) continue;
    const lines = detail
      ? await db.select().from(s.providerProposalLineItems)
          .where(eq(s.providerProposalLineItems.proposalVersionId, version.id))
          .orderBy(asc(s.providerProposalLineItems.sortOrder))
      : [];
    resultVersions.push({
      id: version.id,
      versionNumber: version.versionNumber,
      title: version.title,
      summary: version.summary,
      priceAmount: version.priceAmount,
      currency: version.currency,
      deliveryTimeline: version.deliveryTimeline,
      commercialTerms: version.commercialTerms,
      createdAt: iso(version.createdAt),
      detail: detail ?? null,
      lines
    });
  }

  const [thread] = await db.select().from(s.negotiationThreads).where(eq(s.negotiationThreads.proposalId, proposalId)).limit(1);
  const messages = thread
    ? await db.select().from(s.negotiationMessages).where(eq(s.negotiationMessages.threadId, thread.id))
        .orderBy(asc(s.negotiationMessages.createdAt))
    : [];
  const agreements = await db.select({ agreement: s.agreements, lifecycle: s.providerAgreementLifecycle })
    .from(s.agreements)
    .leftJoin(s.providerAgreementLifecycle, eq(s.providerAgreementLifecycle.agreementId, s.agreements.id))
    .where(eq(s.agreements.proposalId, proposalId))
    .orderBy(desc(s.agreements.versionNumber));

  const agreementIds = agreements.map((a) => a.agreement.id);
  const reviews = agreementIds.length
    ? await db.select({ review: s.providerReviews, detail: s.providerReviewDetails })
        .from(s.providerReviews)
        .leftJoin(s.providerReviewDetails, eq(s.providerReviewDetails.reviewId, s.providerReviews.id))
        .where(inArray(s.providerReviews.agreementId, agreementIds))
    : [];
  const support = agreementIds.length
    ? await db.select().from(s.providerEngagementSupport).where(inArray(s.providerEngagementSupport.agreementId, agreementIds))
    : [];
  const work = agreementIds.length
    ? await db.select({ id: s.providerExperienceDetails.id, title: s.providerExperienceDetails.title, verificationStatus: s.providerExperienceDetails.verificationStatus, data: {
        category: s.providerExperienceDetails.category,
        description: s.providerExperienceDetails.description,
        publicSummary: s.providerExperienceDetails.publicSummary,
        completionDate: s.providerExperienceDetails.completionDate
      } }).from(s.providerExperienceDetails)
        .where(inArray(s.providerExperienceDetails.sourceAgreementId, agreementIds))
    : [];

  const files = await db.select().from(s.providerFiles).where(and(
    eq(s.providerFiles.entityType, 'proposal'),
    eq(s.providerFiles.entityId, proposalId),
    sql`${s.providerFiles.deletedAt} is null`
  ));
  const events = await db.select().from(s.proposalEvents).where(eq(s.proposalEvents.proposalId, proposalId))
    .orderBy(asc(s.proposalEvents.createdAt));
  const conversations = await db.select({ id: s.conversations.id, subject: s.conversations.subject })
    .from(s.conversations).where(eq(s.conversations.proposalId, proposalId));

  const questions = await db.select().from(s.providerOpportunityQuestions).where(and(
    eq(s.providerOpportunityQuestions.organizationId, context.proposal.providerOrganizationId),
    eq(s.providerOpportunityQuestions.opportunityId, context.opportunity.id)
  )).orderBy(asc(s.providerOpportunityQuestions.createdAt));

  const auditRows = await db.select().from(s.providerEcosystemAudit).where(and(
    eq(s.providerEcosystemAudit.entityId, proposalId),
    eq(s.providerEcosystemAudit.entityType, 'proposal')
  )).orderBy(desc(s.providerEcosystemAudit.createdAt));

  const provider = await db.select({ name: s.organization.name, slug: s.organization.slug })
    .from(s.organization).where(eq(s.organization.id, context.proposal.providerOrganizationId)).limit(1);

  const visibleFiles = release
    ? files.filter((f) => proposalFileSharedWith(f, context.buyerOrganizationId, release))
    : files;
  const visibleQuestions = release
    ? await buyerQuestionViews(db, questions, context.buyerOrganizationId, release.current)
    : questions.map(questionView);
  const visibleAudit = auditRows.filter((a) => {
    if (context.access.kind === 'provider') return true;
    const details = (a.details ?? {}) as Record<string, unknown>;
    if (a.action === 'proposal.draft_saved') {
      if (release) return false;
      if (typeof details.versionNumber === 'number' && details.versionNumber > context.proposal.currentVersion) return false;
    }
    if (!release) return true;
    if (a.action === 'proposal.submitted') {
      return typeof details.versionNumber === 'number' && release.visibleVersions.includes(details.versionNumber);
    }
    if (a.action === 'proposal.review' || a.action === 'proposal.shortlist') return false;
    if (!release.current && ['proposal.review', 'proposal.reject', 'proposal.withdraw'].includes(a.action)) {
      return release.releasedAt !== null && a.createdAt.getTime() <= release.releasedAt;
    }
    return true;
  });
  const visibleEvents = release
    ? events.filter((e) => {
        if (e.eventType === 'created' || e.eventType === 'revised' || e.eventType === 'evaluated') return false;
        if (!release.current && ['submitted', 'status_changed', 'withdrawn'].includes(e.eventType)) {
          return release.releasedAt !== null && e.createdAt.getTime() <= release.releasedAt;
        }
        return true;
      })
    : events;
  let visibleConversations = conversations;
  if (context.access.kind !== 'platform') {
    const participantRows = conversations.length
      ? await db.select({ id: s.conversationParticipants.conversationId })
          .from(s.conversationParticipants).where(and(
            inArray(s.conversationParticipants.conversationId, conversations.map((c) => c.id)),
            eq(s.conversationParticipants.organizationId, context.access.organizationId)
          ))
      : [];
    const allowed = new Set(participantRows.map((p) => p.id));
    visibleConversations = conversations.filter((c) => allowed.has(c.id));
  }

  return {
    viewer: context.access.kind,
    canManage: context.access.kind === 'platform' || roleAllows(context.access.role, 'agreement:manage'),
    proposal: {
      id: context.proposal.id,
      status: context.proposal.status,
      currentVersion: context.proposal.currentVersion,
      opportunityId: context.opportunity.id,
      opportunityTitle: context.opportunity.title,
      providerOrganizationId: context.proposal.providerOrganizationId,
      providerName: provider[0]?.name ?? ''
    },
    versions: resultVersions,
    thread: thread ?? null,
    messages: messages.map((m) => ({
      id: m.id,
      authorKind: m.authorKind,
      body: m.body,
      createdAt: iso(m.createdAt),
      mine: m.authorUserId === actor.userId
    })),
    agreements: agreements.map(({ agreement, lifecycle }) => ({
      id: agreement.id,
      versionNumber: agreement.versionNumber,
      status: agreement.status,
      title: agreement.title,
      scopeSummary: agreement.scopeSummary,
      commercialTerms: agreement.commercialTerms,
      intermediaryDisclosure: agreement.intermediaryDisclosure,
      // Buyer identity is disclosed only after the agreement is recorded.
      customerPartyName: agreement.status === 'recorded' || context.access.kind !== 'provider' ? agreement.customerPartyName : null,
      providerPartyName: agreement.providerPartyName,
      lifecycle: lifecycle ?? null
    })),
    reviews: reviews.map(({ review, detail }) => ({
      id: review.id,
      agreementId: review.agreementId,
      rating: review.rating,
      body: review.body,
      providerResponse: review.providerResponse,
      published: review.published,
      moderationStatus: detail?.moderationStatus ?? (review.published ? 'published' : 'hidden')
    })),
    support,
    work,
    files: visibleFiles.map((f) => ({
      id: f.id, fileName: f.fileName, mimeType: f.mimeType, visibility: f.visibility
    })),
    events: visibleEvents.map((e) => ({ id: e.id, eventType: e.eventType, createdAt: iso(e.createdAt) })),
    conversations: visibleConversations,
    questions: visibleQuestions,
    audit: visibleAudit.map((a) => ({
      id: a.id, action: a.action, reason: a.reason, createdAt: iso(a.createdAt), details: a.details
    }))
  };
}

function questionView(q: typeof s.providerOpportunityQuestions.$inferSelect) {
  return {
    id: q.id,
    authorKind: q.authorKind,
    kind: q.kind,
    body: q.body,
    parentId: q.parentId,
    fileIds: Array.isArray(q.fileIds) ? q.fileIds as string[] : [],
    createdAt: iso(q.createdAt),
    readAt: iso(q.readAt)
  };
}

async function buyerQuestionViews(
  db: EcoDb,
  questions: Array<typeof s.providerOpportunityQuestions.$inferSelect>,
  buyerOrganizationId: string,
  released: boolean
) {
  const ids = [...new Set(questions.flatMap((q) => Array.isArray(q.fileIds) ? q.fileIds as string[] : []))];
  const files = released && ids.length
    ? await db.select().from(s.providerFiles).where(and(inArray(s.providerFiles.id, ids), sql`${s.providerFiles.deletedAt} is null`))
    : [];
  const allowed = new Set(files.filter((f) =>
    f.entityType !== 'documents' &&
    (f.visibility === 'public' ||
      (f.visibility === 'shared' && Array.isArray(f.sharedOrganizationIds) &&
        (f.sharedOrganizationIds as string[]).includes(buyerOrganizationId)))
  ).map((f) => f.id));
  return questions.map((q) => {
    const view = questionView(q);
    return {
      ...view,
      body: released ? view.body : sanitizeOpportunityText(view.body),
      fileIds: view.fileIds.filter((id) => allowed.has(id))
    };
  });
}

async function buyerClarificationAccess(db: EcoDb, opportunityId: string, providerOrg: string) {
  const [proposal] = await db.select().from(s.proposals).where(and(
    eq(s.proposals.opportunityId, opportunityId),
    eq(s.proposals.providerOrganizationId, providerOrg)
  )).limit(1);
  if (proposal) {
    const [shortlist] = await db.select().from(s.proposalShortlists)
      .where(eq(s.proposalShortlists.proposalId, proposal.id)).limit(1);
    if (shortlist || proposal.status === 'accepted') return { released: true, proposal };
  }
  const [match] = await db.select({ id: s.opportunityMatches.providerOrganizationId })
    .from(s.opportunityMatches).where(and(
      eq(s.opportunityMatches.opportunityId, opportunityId),
      eq(s.opportunityMatches.providerOrganizationId, providerOrg),
      ne(s.opportunityMatches.status, 'withdrawn')
    )).limit(1);
  const [question] = await db.select({ id: s.providerOpportunityQuestions.id })
    .from(s.providerOpportunityQuestions).where(and(
      eq(s.providerOpportunityQuestions.opportunityId, opportunityId),
      eq(s.providerOpportunityQuestions.organizationId, providerOrg),
      eq(s.providerOpportunityQuestions.authorKind, 'provider')
    )).limit(1);
  if (!match || !question) return missing();
  return { released: false, proposal: proposal ?? null };
}

export async function listEcoBuyerClarifications(db: EcoDb, actor: EcoActor, opportunityId: string) {
  const row = await loadOpportunity(db, opportunityId);
  const m = await membershipOf(db, actor.userId, actor.organizationId);
  if (m?.kind !== 'customer' || actor.organizationId !== row.buyerOrganizationId || !roleAllows(m.role, 'project:read')) {
    return missing('Opportunity not found.');
  }
  const rows = await db.select().from(s.providerOpportunityQuestions)
    .where(eq(s.providerOpportunityQuestions.opportunityId, opportunityId))
    .orderBy(asc(s.providerOpportunityQuestions.createdAt));
  const providers = [...new Set(rows.filter((q) => q.authorKind === 'provider').map((q) => q.organizationId))];
  const result: Array<{ id: string; released: boolean }> = [];
  for (const id of providers) {
    try {
      const access = await buyerClarificationAccess(db, opportunityId, id);
      result.push({ id, released: access.released });
    } catch (error) {
      if (error instanceof Error && error.name === 'ProviderEcoError') continue;
      throw error;
    }
  }
  return result;
}

export async function listEcoQuestions(db: EcoDb, actor: EcoActor, opportunityId: string, providerOrganizationId?: string) {
  const row = await loadOpportunity(db, opportunityId);
  const m = await membershipOf(db, actor.userId, actor.organizationId);
  let providerOrg: string;
  let viewer: string;
  let buyerReleased = true;
  if (m?.kind === 'provider') {
    await requireProviderOpportunity(db, actor, opportunityId);
    providerOrg = actor.organizationId!;
    viewer = 'provider';
  } else if (m?.kind === 'customer' && actor.organizationId === row.buyerOrganizationId && roleAllows(m.role, 'project:read')) {
    if (!providerOrganizationId) return missing();
    providerOrg = providerOrganizationId;
    viewer = 'customer';
    buyerReleased = (await buyerClarificationAccess(db, opportunityId, providerOrg)).released;
  } else if (await isOps(db, actor.userId)) {
    if (!providerOrganizationId) return missing();
    providerOrg = providerOrganizationId;
    viewer = 'platform';
  } else {
    return missing('Opportunity not found.');
  }
  const rows = await db.select().from(s.providerOpportunityQuestions).where(and(
    eq(s.providerOpportunityQuestions.organizationId, providerOrg),
    eq(s.providerOpportunityQuestions.opportunityId, opportunityId)
  )).orderBy(asc(s.providerOpportunityQuestions.createdAt));
  return {
    viewer,
    questions: viewer === 'customer'
      ? await buyerQuestionViews(db, rows, row.buyerOrganizationId, buyerReleased)
      : rows.map(questionView)
  };
}

export const questionSchema = z.object({
  opportunityId: z.uuid(),
  providerOrganizationId: z.string().optional(),
  kind: z.enum(['clarification', 'technical', 'response']).default('clarification'),
  body: z.string().trim().min(2).max(2000),
  parentId: z.uuid().nullable().default(null),
  fileIds: z.array(z.uuid()).max(10).default([])
}).strict();

export async function postEcoQuestion(db: EcoDb, actor: EcoActor, raw: unknown) {
  try {
    const input = questionSchema.parse(raw);
    return await db.transaction(async (tx) => {
      const row = await loadOpportunity(tx, input.opportunityId);
      const m = await membershipOf(tx, actor.userId, actor.organizationId);
      let providerOrg: string;
      let authorKind: 'provider' | 'customer' | 'platform';
      let proposalId: string | null = null;

      if (m?.kind === 'provider') {
        const access = await requireProviderOpportunity(tx, actor, input.opportunityId, true);
        providerOrg = access.access.organizationId;
        authorKind = 'provider';
        const [p] = await tx.select().from(s.proposals).where(and(
          eq(s.proposals.opportunityId, input.opportunityId),
          eq(s.proposals.providerOrganizationId, providerOrg)
        )).limit(1);
        proposalId = p?.id ?? null;
      } else if (m?.kind === 'customer' && actor.organizationId === row.buyerOrganizationId) {
        if (!roleAllows(m.role, 'negotiation:post') || !input.providerOrganizationId) return deny();
        providerOrg = input.providerOrganizationId;
        const clarification = await buyerClarificationAccess(tx, input.opportunityId, providerOrg);
        if (!clarification.released) {
          if (!input.parentId) return deny('Answer an existing provider question before the proposal is shortlisted.');
          if (['closed', 'cancelled', 'draft'].includes(row.opportunity.status)) {
            return conflict('This opportunity is not open for clarification.');
          }
        }
        proposalId = clarification.proposal?.id ?? null;
        authorKind = 'customer';
      } else if (await isOps(tx, actor.userId) && input.providerOrganizationId) {
        providerOrg = input.providerOrganizationId;
        authorKind = 'platform';
        const [match] = await tx.select().from(s.opportunityMatches).where(and(
          eq(s.opportunityMatches.providerOrganizationId, providerOrg),
          eq(s.opportunityMatches.opportunityId, input.opportunityId)
        )).limit(1);
        if (!match) return missing();
      } else {
        return deny();
      }

      if (input.parentId) {
        const [parent] = await tx.select().from(s.providerOpportunityQuestions).where(and(
          eq(s.providerOpportunityQuestions.id, input.parentId),
          eq(s.providerOpportunityQuestions.organizationId, providerOrg),
          eq(s.providerOpportunityQuestions.opportunityId, input.opportunityId)
        )).limit(1);
        if (!parent) return missing('Question not found.');
      }
      for (const fileId of input.fileIds) {
        const [file] = await tx.select().from(s.providerFiles).where(and(
          eq(s.providerFiles.id, fileId),
          eq(s.providerFiles.organizationId, providerOrg)
        )).limit(1);
        if (!file || file.deletedAt || file.entityType === 'documents') return deny('This attachment cannot be shared.');
        if (authorKind !== 'provider') return deny();
        if (file.visibility !== 'shared' || !(Array.isArray(file.sharedOrganizationIds) && (file.sharedOrganizationIds as string[]).includes(row.buyerOrganizationId))) {
          return deny('Share the attachment with this buyer before sending it.');
        }
      }

      const body = authorKind === 'customer' ? sanitizeOpportunityText(input.body) : input.body;
      const [created] = await tx.insert(s.providerOpportunityQuestions).values({
        organizationId: providerOrg,
        opportunityId: input.opportunityId,
        proposalId,
        authorUserId: actor.userId,
        authorKind,
        kind: input.kind,
        body,
        parentId: input.parentId,
        fileIds: input.fileIds
      }).returning();

      if (authorKind === 'provider') {
        let released = false;
        if (proposalId) {
          const [shortlist] = await tx.select().from(s.proposalShortlists).where(eq(s.proposalShortlists.proposalId, proposalId)).limit(1);
          released = Boolean(shortlist);
        }
        if (released && proposalId) {
          await notifyOrg(tx, {
            organizationId: row.buyerOrganizationId,
            title: 'Provider question or response',
            body: row.opportunity.title,
            href: `/provider-deals/${proposalId}`,
            actorUserId: actor.userId
          });
        } else {
          await notifyOrg(tx, {
            organizationId: row.buyerOrganizationId,
            title: 'Provider clarification question',
            body: row.opportunity.title,
            href: `/provider-deals?opportunity=${row.opportunity.id}`,
            actorUserId: actor.userId
          });
          const platforms = await tx.select({ id: s.organization.id }).from(s.organization).where(eq(s.organization.kind, 'platform'));
          for (const p of platforms) {
            await notifyOrg(tx, {
              organizationId: p.id,
              title: 'Provider clarification question',
              body: row.opportunity.title,
              href: `/admin/providers?opportunity=${row.opportunity.id}`,
              actorUserId: actor.userId
            });
          }
        }
      } else {
        await notifyOrg(tx, {
          organizationId: providerOrg,
          title: 'New question or response about an opportunity',
          body: row.opportunity.title,
          href: `/provider/workspace/opportunities?id=${row.opportunity.id}`,
          actorUserId: actor.userId
        });
      }
      return { id: created!.id };
    });
  } catch (error) {
    return wrapValidation(error);
  }
}

export async function markEcoQuestionsRead(db: EcoDb, actor: EcoActor, opportunityId: string, providerOrganizationId?: string) {
  const result = await listEcoQuestions(db, actor, opportunityId, providerOrganizationId);
  const ids = result.questions.filter((q) => q.authorKind !== result.viewer && !q.readAt).map((q) => q.id);
  if (ids.length) {
    await db.update(s.providerOpportunityQuestions).set({ readAt: new Date() }).where(inArray(s.providerOpportunityQuestions.id, ids));
  }
  return { count: ids.length };
}

export async function operateEcoProposal(
  db: EcoDb,
  actor: EcoActor,
  proposalId: string,
  action: 'review' | 'shortlist' | 'reject' | 'withdraw',
  reason: string
) {
  return db.transaction(async (tx) => {
    const context = await getDealContext(tx, actor, proposalId);
    await lockKey(tx, `proposal:${context.proposal.providerOrganizationId}:${context.opportunity.id}`);
    const [proposal] = await tx.select().from(s.proposals).where(eq(s.proposals.id, proposalId)).limit(1);
    if (!proposal) return missing();
    let next: string;
    if (action === 'withdraw') {
      if (context.access.kind !== 'provider') return deny();
      await requireProvider(tx, actor, 'respond');
      if (!['draft', 'submitted', 'under_review', 'shortlisted'].includes(proposal.status)) return conflict('This proposal cannot be withdrawn.');
      next = 'withdrawn';
    } else {
      if (context.access.kind !== 'platform') return deny();
      if (action === 'review') {
        if (proposal.status !== 'submitted') return conflict('Only submitted proposals can enter review.');
        next = 'under_review';
      } else if (action === 'shortlist') {
        if (!['submitted', 'under_review'].includes(proposal.status)) return conflict('This proposal cannot be shortlisted.');
        if (reason.trim().length < 8) return invalid('Provide a shortlisting reason of at least 8 characters.');
        const bundle = await loadProviderBundle(tx, proposal.providerOrganizationId);
        const opportunity = await loadOpportunity(tx, proposal.opportunityId);
        const match = await persistMatch(tx, bundle, toMatchOpportunity(opportunity));
        if (match.eligibility === 'ineligible') return conflict('The provider does not meet mandatory requirements.');
        next = 'shortlisted';
        await tx.insert(s.proposalShortlists).values({
          proposalId,
          reason: reason.trim().slice(0, 500),
          decidedByUserId: actor.userId
        }).onConflictDoUpdate({
          target: s.proposalShortlists.proposalId,
          set: { reason: reason.trim().slice(0, 500), decidedByUserId: actor.userId, decidedAt: new Date() }
        });
      } else {
        if (!['submitted', 'under_review', 'shortlisted'].includes(proposal.status)) return conflict('This proposal cannot be rejected.');
        if (reason.trim().length < 3) return invalid('Provide a reason.');
        next = 'rejected';
      }
    }
    await tx.update(s.proposals).set({ status: next, updatedAt: new Date() }).where(eq(s.proposals.id, proposalId));
    await tx.insert(s.proposalEvents).values({
      proposalId,
      actorUserId: actor.userId,
      eventType: action === 'withdraw' ? 'withdrawn' : action === 'shortlist' ? 'shortlisted' : 'status_changed'
    });
    await audit(tx, {
      organizationId: proposal.providerOrganizationId,
      actorUserId: actor.userId,
      action: `proposal.${action}`,
      entityType: 'proposal',
      entityId: proposalId,
      reason
    });
    if (action === 'shortlist') {
      await notifyOrg(tx, {
        organizationId: context.buyerOrganizationId,
        kind: 'proposal_shortlisted',
        title: 'Shortlisted proposal available',
        body: context.opportunity.title,
        href: `/provider-deals/${proposalId}`,
        actorUserId: actor.userId
      });
    }
    if (action !== 'withdraw') {
      await notifyOrg(tx, {
        organizationId: proposal.providerOrganizationId,
        kind: action === 'shortlist' ? 'proposal_shortlisted' : 'negotiation_message',
        title: `Proposal ${next.replace(/_/g, ' ')}`,
        body: context.opportunity.title,
        href: `/provider-deals/${proposalId}`,
        actorUserId: actor.userId
      });
    }
    return { status: next };
  });
}
