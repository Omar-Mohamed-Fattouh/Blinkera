import { and, asc, count, desc, eq, inArray, isNotNull, lt, ne } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import {
  scoreProposalDeterministic,
  type DeterministicProposalScore,
  type DeterministicProposalScoreInput
} from '@blinkera/domain/proposal-scoring';
import {
  canEvaluateProposal,
  canExpireProposal,
  canShortlistProposal,
  canSubmitProposal,
  canWithdrawProposal,
  computeProposalExpiresAt,
  isProposalStatus,
  normalizeMoneyAmount,
  type ProposalStatus
} from '@blinkera/domain/proposals';
import { authorizeOrganizationAction, authorizePlatformAction } from './access';
import {
  opportunities,
  opportunityMatches,
  organization,
  member,
  notifications,
  projectRequirements,
  projects,
  proposalEvaluations,
  proposalEvents,
  proposals,
  proposalShortlists,
  proposalVersions,
  providerProfileCategories,
  providerProfiles,
  providerEcosystemState,
  providerProposalDetails
} from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

/**
 * Marks due submitted/under_review proposals as expired (MDB-012).
 * Called from list paths so expiry advances without a background worker.
 */
export async function expireDueProposals<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input?: { now?: Date; limit?: number }
) {
  const now = input?.now ?? new Date();
  const limit = Math.min(Math.max(input?.limit ?? 200, 1), 500);
  const due = await db
    .select({
      id: proposals.id,
      status: proposals.status
    })
    .from(proposals)
    .where(and(
      inArray(proposals.status, ['submitted', 'under_review']),
      isNotNull(proposals.expiresAt),
      lt(proposals.expiresAt, now)
    ))
    .limit(limit);

  let expiredCount = 0;
  for (const row of due) {
    if (!isProposalStatus(row.status) || !canExpireProposal(row.status)) {
      continue;
    }
    const [updated] = await db
      .update(proposals)
      .set({ status: 'expired', updatedAt: now })
      .where(and(
        eq(proposals.id, row.id),
        inArray(proposals.status, ['submitted', 'under_review'])
      ))
      .returning({ id: proposals.id });
    if (updated) {
      expiredCount += 1;
      await db.insert(proposalEvents).values({
        proposalId: updated.id,
        actorUserId: null,
        eventType: 'expired'
      });
    }
  }

  return { expiredCount };
}

/** Score payload produced by @blinkera/ai (or domain deterministic fallback) before persistence. */
export type ProposalEvaluationDraft = DeterministicProposalScore & {
  fallbackReason?: string | null;
};

export async function upsertProposalDraft<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    organizationId: string;
    opportunityId: string;
    title: string;
    summary: string;
    priceAmount: string;
    currency: string;
    deliveryTimeline: string;
    commercialTerms: string;
  }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'opportunity:respond',
    expectedKind: 'provider'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const amount = normalizeMoneyAmount(input.priceAmount);
  if (!amount) {
    return { status: 'invalid' as const };
  }

  return db.transaction(async (transaction) => {
    const [match] = await transaction
      .select({
        id: opportunityMatches.id,
        opportunityStatus: opportunities.status
      })
      .from(opportunityMatches)
      .innerJoin(opportunities, eq(opportunities.id, opportunityMatches.opportunityId))
      .where(and(
        eq(opportunityMatches.opportunityId, input.opportunityId),
        eq(opportunityMatches.providerOrganizationId, input.organizationId),
        eq(opportunities.status, 'published')
      ))
      .limit(1);
    if (!match) {
      return { status: 'not_authorized' as const };
    }

    const [existing] = await transaction
      .select()
      .from(proposals)
      .where(and(
        eq(proposals.opportunityId, input.opportunityId),
        eq(proposals.providerOrganizationId, input.organizationId)
      ))
      .limit(1);

    const [accountState] = await transaction.select().from(providerEcosystemState)
      .where(eq(providerEcosystemState.organizationId, input.organizationId)).limit(1);
    if (accountState && accountState.accountStatus !== 'active') {
      return { status: 'forbidden' as const };
    }
    if (existing) {
      const [structured] = await transaction.select({ id: providerProposalDetails.proposalId })
        .from(providerProposalDetails).where(eq(providerProposalDetails.proposalId, existing.id)).limit(1);
      if (structured) return { status: 'invalid_transition' as const };
    }

    if (!existing) {
      const [created] = await transaction.insert(proposals).values({
        opportunityId: input.opportunityId,
        providerOrganizationId: input.organizationId,
        createdByUserId: input.userId,
        status: 'draft',
        currentVersion: 1
      }).returning();
      await transaction.insert(proposalVersions).values({
        proposalId: created.id,
        versionNumber: 1,
        title: input.title,
        summary: input.summary,
        priceAmount: amount,
        currency: input.currency,
        deliveryTimeline: input.deliveryTimeline,
        commercialTerms: input.commercialTerms,
        createdByUserId: input.userId
      });
      await transaction.insert(proposalEvents).values({
        proposalId: created.id,
        actorUserId: input.userId,
        eventType: 'created'
      });
      return { status: 'saved' as const, proposalId: created.id, versionNumber: 1 };
    }

    if (existing.status !== 'draft' && existing.status !== 'submitted' && existing.status !== 'under_review') {
      return { status: 'invalid_transition' as const };
    }

    const nextVersion = existing.currentVersion + (existing.status === 'draft' ? 0 : 1);
    if (existing.status === 'draft') {
      await transaction
        .update(proposalVersions)
        .set({
          title: input.title,
          summary: input.summary,
          priceAmount: amount,
          currency: input.currency,
          deliveryTimeline: input.deliveryTimeline,
          commercialTerms: input.commercialTerms
        })
        .where(and(
          eq(proposalVersions.proposalId, existing.id),
          eq(proposalVersions.versionNumber, existing.currentVersion)
        ));
      await transaction
        .update(proposals)
        .set({ updatedAt: new Date() })
        .where(eq(proposals.id, existing.id));
      await transaction.insert(proposalEvents).values({
        proposalId: existing.id,
        actorUserId: input.userId,
        eventType: 'revised'
      });
      return { status: 'saved' as const, proposalId: existing.id, versionNumber: existing.currentVersion };
    }

    await transaction.insert(proposalVersions).values({
      proposalId: existing.id,
      versionNumber: nextVersion,
      title: input.title,
      summary: input.summary,
      priceAmount: amount,
      currency: input.currency,
      deliveryTimeline: input.deliveryTimeline,
      commercialTerms: input.commercialTerms,
      createdByUserId: input.userId
    });
    await transaction
      .update(proposals)
      .set({
        currentVersion: nextVersion,
        status: 'draft',
        updatedAt: new Date()
      })
      .where(eq(proposals.id, existing.id));
    await transaction.insert(proposalEvents).values({
      proposalId: existing.id,
      actorUserId: input.userId,
      eventType: 'revised'
    });
    return { status: 'saved' as const, proposalId: existing.id, versionNumber: nextVersion };
  });
}

export async function submitProposal<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; organizationId: string; proposalId: string }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'opportunity:respond',
    expectedKind: 'provider'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  return db.transaction(async (transaction) => {
    const [proposal] = await transaction
      .select()
      .from(proposals)
      .where(and(
        eq(proposals.id, input.proposalId),
        eq(proposals.providerOrganizationId, input.organizationId)
      ))
      .limit(1);
    if (!proposal || !isProposalStatus(proposal.status)) {
      return { status: 'not_found' as const };
    }
    if (!canSubmitProposal(proposal.status)) {
      return { status: 'invalid_transition' as const };
    }

    const [match] = await transaction
      .select({ id: opportunityMatches.id })
      .from(opportunityMatches)
      .innerJoin(opportunities, eq(opportunities.id, opportunityMatches.opportunityId))
      .where(and(
        eq(opportunityMatches.opportunityId, proposal.opportunityId),
        eq(opportunityMatches.providerOrganizationId, input.organizationId),
        eq(opportunities.status, 'published')
      ))
      .limit(1);
    if (!match) {
      return { status: 'not_authorized' as const };
    }

    const [accountState] = await transaction.select().from(providerEcosystemState)
      .where(eq(providerEcosystemState.organizationId, input.organizationId)).limit(1);
    if (accountState && accountState.accountStatus !== 'active') {
      return { status: 'forbidden' as const };
    }
    const [structured] = await transaction.select({ id: providerProposalDetails.proposalId })
      .from(providerProposalDetails).where(eq(providerProposalDetails.proposalId, proposal.id)).limit(1);
    if (structured) return { status: 'invalid_transition' as const };
    {
      const commercial = await import('./provider-eco-commercial');
      const core = await import('./provider-eco-core');
      const ecoTransaction = transaction as unknown as import('./provider-eco-core').EcoDb;
      const row = await commercial.loadOpportunity(ecoTransaction, proposal.opportunityId);
      if (row.requirements?.proposalDeadline && row.requirements.proposalDeadline.getTime() < Date.now()) {
        return { status: 'not_authorized' as const };
      }
      if (row.requirements) {
        const bundle = await core.loadProviderBundle(ecoTransaction, input.organizationId);
        const result = await commercial.persistMatch(ecoTransaction, bundle, commercial.toMatchOpportunity(row));
        if (result.eligibility === 'ineligible') return { status: 'not_authorized' as const };
      }
      try {
        await commercial.assertProviderFees(ecoTransaction, input.organizationId, proposal.opportunityId, row.opportunity.categorySlug, 'proposal');
      } catch (error) {
        if (error instanceof core.ProviderEcoError) return { status: 'not_authorized' as const };
        throw error;
      }
    }

    const now = new Date();
    const [updated] = await transaction
      .update(proposals)
      .set({
        status: 'submitted',
        expiresAt: computeProposalExpiresAt(now),
        updatedAt: now
      })
      .where(and(eq(proposals.id, proposal.id), eq(proposals.status, 'draft')))
      .returning();
    if (!updated) {
      return { status: 'invalid_transition' as const };
    }
    await transaction.insert(proposalEvents).values({
      proposalId: proposal.id,
      actorUserId: input.userId,
      eventType: 'submitted'
    });
    const [opportunity] = await transaction
      .select({ title: opportunities.title })
      .from(opportunities)
      .where(eq(opportunities.id, proposal.opportunityId))
      .limit(1);
    const platformOrganizations = await transaction
      .select({ id: organization.id })
      .from(organization)
      .where(eq(organization.kind, 'platform'));
    for (const platformOrganization of platformOrganizations) {
      const recipients = await transaction
        .select({ userId: member.userId })
        .from(member)
        .where(eq(member.organizationId, platformOrganization.id));
      if (recipients.length > 0) {
        await transaction.insert(notifications).values(recipients.map((recipient) => ({
          recipientUserId: recipient.userId,
          organizationId: platformOrganization.id,
          kind: 'proposal_submitted',
          title: 'New proposal submitted',
          // Body stores the subject only; UI localizes the sentence via notification kind.
          body: opportunity?.title ?? 'Opportunity',
          href: `/admin/proposals/${proposal.id}`
        })));
      }
    }
    return { status: 'submitted' as const };
  });
}

export async function withdrawProposal<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; organizationId: string; proposalId: string }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'opportunity:respond',
    expectedKind: 'provider'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  return db.transaction(async (transaction) => {
    const [proposal] = await transaction
      .select()
      .from(proposals)
      .where(and(
        eq(proposals.id, input.proposalId),
        eq(proposals.providerOrganizationId, input.organizationId)
      ))
      .limit(1);
    if (!proposal || !isProposalStatus(proposal.status)) {
      return { status: 'not_found' as const };
    }
    if (!canWithdrawProposal(proposal.status)) {
      return { status: 'invalid_transition' as const };
    }
    await transaction
      .update(proposals)
      .set({ status: 'withdrawn', updatedAt: new Date() })
      .where(eq(proposals.id, proposal.id));
    await transaction.insert(proposalEvents).values({
      proposalId: proposal.id,
      actorUserId: input.userId,
      eventType: 'withdrawn'
    });
    return { status: 'withdrawn' as const };
  });
}

export async function listProviderProposals<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; organizationId: string; limit: number }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'opportunity:respond',
    expectedKind: 'provider'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  await expireDueProposals(db);

  const rows = await db
    .select({
      id: proposals.id,
      status: proposals.status,
      currentVersion: proposals.currentVersion,
      opportunityId: proposals.opportunityId,
      opportunityTitle: opportunities.title,
      updatedAt: proposals.updatedAt
    })
    .from(proposals)
    .innerJoin(opportunities, eq(opportunities.id, proposals.opportunityId))
    .where(eq(proposals.providerOrganizationId, input.organizationId))
    .orderBy(desc(proposals.updatedAt))
    .limit(input.limit);

  return { status: 'ok' as const, rows };
}

export async function getProviderProposal<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; organizationId: string; proposalId: string }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'opportunity:respond',
    expectedKind: 'provider'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const [proposal] = await db
    .select({
      proposal: proposals,
      opportunityTitle: opportunities.title,
      opportunityId: opportunities.id,
      opportunityPublicBrief: opportunities.publicBrief,
      opportunityCategorySlug: opportunities.categorySlug
    })
    .from(proposals)
    .innerJoin(opportunities, eq(opportunities.id, proposals.opportunityId))
    .where(and(
      eq(proposals.id, input.proposalId),
      eq(proposals.providerOrganizationId, input.organizationId)
    ))
    .limit(1);
  if (!proposal) {
    return { status: 'not_found' as const };
  }

  const versions = await db
    .select()
    .from(proposalVersions)
    .where(eq(proposalVersions.proposalId, proposal.proposal.id))
    .orderBy(asc(proposalVersions.versionNumber));

  const [providerProfile] = await db
    .select({
      providerTypeSlug: providerProfiles.providerTypeSlug
    })
    .from(providerProfiles)
    .where(eq(providerProfiles.organizationId, input.organizationId))
    .limit(1);

  const categoryRows = await db
    .select({ categorySlug: providerProfileCategories.categorySlug })
    .from(providerProfileCategories)
    .where(eq(providerProfileCategories.organizationId, input.organizationId));

  const categoryFit = proposal.opportunityCategorySlug
    ? categoryRows.some((row) => row.categorySlug === proposal.opportunityCategorySlug)
    : null;

  const { sanitizeOpportunityText } = await import('@blinkera/domain/provider-commercial');
  return {
    status: 'ok' as const,
    ...proposal,
    opportunityTitle: sanitizeOpportunityText(proposal.opportunityTitle),
    opportunityPublicBrief: sanitizeOpportunityText(proposal.opportunityPublicBrief, { hideBudget: true }),
    versions,
    providerHasType: Boolean(providerProfile?.providerTypeSlug),
    categoryFit
  };
}

export async function listProposalsForOps<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    limit: number;
    offset?: number;
    opportunityId?: string;
    status?: ProposalStatus;
  }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'opportunity:read'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  await expireDueProposals(db);

  const limit = Math.min(Math.max(input.limit, 1), 200);
  const offset = Math.max(input.offset ?? 0, 0);
  const statusFilter = input.status && isProposalStatus(input.status) ? input.status : null;
  const filters = [
    input.opportunityId ? eq(proposals.opportunityId, input.opportunityId) : undefined,
    statusFilter ? eq(proposals.status, statusFilter) : undefined
  ].filter(Boolean);
  const whereClause = filters.length > 0 ? and(...filters) : undefined;

  const [totalRow] = await db
    .select({ total: count() })
    .from(proposals)
    .where(whereClause);

  const rows = await db
    .select({
      id: proposals.id,
      status: proposals.status,
      currentVersion: proposals.currentVersion,
      opportunityId: proposals.opportunityId,
      opportunityTitle: opportunities.title,
      categorySlug: opportunities.categorySlug,
      projectId: projects.id,
      projectName: projects.name,
      providerOrganizationId: proposals.providerOrganizationId,
      providerName: organization.name,
      updatedAt: proposals.updatedAt
    })
    .from(proposals)
    .innerJoin(opportunities, eq(opportunities.id, proposals.opportunityId))
    .innerJoin(projects, eq(projects.id, opportunities.projectId))
    .innerJoin(organization, eq(organization.id, proposals.providerOrganizationId))
    .where(whereClause)
    .orderBy(desc(proposals.updatedAt))
    .limit(limit)
    .offset(offset);

  return {
    status: 'ok' as const,
    rows,
    total: Number(totalRow?.total ?? 0),
    limit,
    offset
  };
}

export async function getProposalForOps<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; proposalId: string }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'opportunity:read'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const [row] = await db
    .select({
      proposal: proposals,
      opportunityTitle: opportunities.title,
      opportunityId: opportunities.id,
      opportunityCategorySlug: opportunities.categorySlug,
      providerOrganizationId: proposals.providerOrganizationId,
      providerName: organization.name
    })
    .from(proposals)
    .innerJoin(opportunities, eq(opportunities.id, proposals.opportunityId))
    .innerJoin(organization, eq(organization.id, proposals.providerOrganizationId))
    .where(eq(proposals.id, input.proposalId))
    .limit(1);
  if (!row) {
    return { status: 'not_found' as const };
  }

  const versions = await db
    .select()
    .from(proposalVersions)
    .where(eq(proposalVersions.proposalId, row.proposal.id))
    .orderBy(asc(proposalVersions.versionNumber));

  const evaluations = await db
    .select()
    .from(proposalEvaluations)
    .where(eq(proposalEvaluations.proposalId, row.proposal.id))
    .orderBy(desc(proposalEvaluations.createdAt))
    .limit(10);

  const [shortlist] = await db
    .select()
    .from(proposalShortlists)
    .where(eq(proposalShortlists.proposalId, row.proposal.id))
    .limit(1);

  return {
    status: 'ok' as const,
    ...row,
    versions,
    evaluations,
    shortlist: shortlist ?? null
  };
}

async function loadProposalEvaluationScoreInput<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  proposalId: string
) {
  const [row] = await db
    .select({
      proposal: proposals,
      opportunityCategorySlug: opportunities.categorySlug
    })
    .from(proposals)
    .innerJoin(opportunities, eq(opportunities.id, proposals.opportunityId))
    .where(eq(proposals.id, proposalId))
    .limit(1);
  if (!row || !isProposalStatus(row.proposal.status)) {
    return { status: 'not_found' as const };
  }
  if (!canEvaluateProposal(row.proposal.status)) {
    return { status: 'invalid_transition' as const };
  }

  const [version] = await db
    .select()
    .from(proposalVersions)
    .where(and(
      eq(proposalVersions.proposalId, row.proposal.id),
      eq(proposalVersions.versionNumber, row.proposal.currentVersion)
    ))
    .limit(1);
  if (!version) {
    return { status: 'not_found' as const };
  }

  const peerRows = await db
    .select({
      priceAmount: proposalVersions.priceAmount,
      currency: proposalVersions.currency
    })
    .from(proposals)
    .innerJoin(proposalVersions, and(
      eq(proposalVersions.proposalId, proposals.id),
      eq(proposalVersions.versionNumber, proposals.currentVersion)
    ))
    .where(and(
      eq(proposals.opportunityId, row.proposal.opportunityId),
      ne(proposals.id, row.proposal.id),
      ne(proposals.status, 'draft'),
      ne(proposals.status, 'withdrawn')
    ));

  const peerPriceAmounts = peerRows
    .filter((peer) => peer.currency === version.currency)
    .map((peer) => peer.priceAmount);

  const [profile] = await db
    .select({ status: providerProfiles.status })
    .from(providerProfiles)
    .where(eq(providerProfiles.organizationId, row.proposal.providerOrganizationId))
    .limit(1);

  const categoryRows = await db
    .select({ categorySlug: providerProfileCategories.categorySlug })
    .from(providerProfileCategories)
    .where(eq(providerProfileCategories.organizationId, row.proposal.providerOrganizationId));

  const providerCategoryMatch = Boolean(
    row.opportunityCategorySlug &&
    categoryRows.some((entry) => entry.categorySlug === row.opportunityCategorySlug)
  );

  const scoreInput: DeterministicProposalScoreInput = {
    summary: version.summary,
    priceAmount: version.priceAmount,
    currency: version.currency,
    deliveryTimeline: version.deliveryTimeline,
    commercialTerms: version.commercialTerms,
    peerPriceAmounts,
    providerListed: profile?.status === 'listed',
    providerCategoryMatch,
    opportunityCategorySlug: row.opportunityCategorySlug
  };

  return {
    status: 'ready' as const,
    proposal: row.proposal,
    scoreInput
  };
}

/** Load score inputs for ops evaluation. AI orchestration belongs in web/Nest/worker. */
export async function prepareProposalEvaluationForOps<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; proposalId: string }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'proposal:evaluate'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const loaded = await loadProposalEvaluationScoreInput(db, input.proposalId);
  if (loaded.status !== 'ready') {
    return loaded;
  }

  return {
    status: 'ready' as const,
    organizationId: staff.organizationId,
    scoreInput: loaded.scoreInput
  };
}

export async function evaluateProposalForOps<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    proposalId: string;
    /** When omitted, persists domain deterministic scoring only (no @blinkera/ai import). */
    evaluationDraft?: ProposalEvaluationDraft | null;
  }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'proposal:evaluate'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  return db.transaction(async (transaction) => {
    const loaded = await loadProposalEvaluationScoreInput(transaction as typeof db, input.proposalId);
    if (loaded.status !== 'ready') {
      return loaded;
    }

    const score: ProposalEvaluationDraft = input.evaluationDraft
      ?? scoreProposalDeterministic(loaded.scoreInput);

    const [evaluation] = await transaction.insert(proposalEvaluations).values({
      proposalId: loaded.proposal.id,
      proposalVersion: loaded.proposal.currentVersion,
      adapter: score.adapter === 'openai' ? 'openai' : 'deterministic_dev',
      totalScore: score.totalScore,
      criteriaJson: JSON.stringify(score.criteria),
      risksJson: JSON.stringify(score.risks),
      summary: score.fallbackReason
        ? `${score.summary} ${score.fallbackReason}`.slice(0, 1000)
        : score.summary,
      createdByUserId: input.userId
    }).returning();

    if (loaded.proposal.status === 'submitted') {
      await transaction
        .update(proposals)
        .set({ status: 'under_review', updatedAt: new Date() })
        .where(eq(proposals.id, loaded.proposal.id));
    } else {
      await transaction
        .update(proposals)
        .set({ updatedAt: new Date() })
        .where(eq(proposals.id, loaded.proposal.id));
    }

    await transaction.insert(proposalEvents).values({
      proposalId: loaded.proposal.id,
      actorUserId: input.userId,
      eventType: 'evaluated'
    });

    return {
      status: 'evaluated' as const,
      evaluationId: evaluation.id,
      totalScore: score.totalScore,
      adapter: score.adapter
    };
  });
}

export async function shortlistProposalForOps<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; proposalId: string; reason: string }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'proposal:shortlist'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const reason = input.reason.trim();
  if (reason.length < 8 || reason.length > 500) {
    return { status: 'invalid' as const };
  }

  return db.transaction(async (transaction) => {
    const [proposal] = await transaction
      .select()
      .from(proposals)
      .where(eq(proposals.id, input.proposalId))
      .limit(1);
    if (!proposal || !isProposalStatus(proposal.status)) {
      return { status: 'not_found' as const };
    }
    if (!canShortlistProposal(proposal.status)) {
      return { status: 'invalid_transition' as const };
    }

    const [latestEvaluation] = await transaction
      .select({ id: proposalEvaluations.id })
      .from(proposalEvaluations)
      .where(eq(proposalEvaluations.proposalId, proposal.id))
      .orderBy(desc(proposalEvaluations.createdAt))
      .limit(1);

    const [updated] = await transaction
      .update(proposals)
      .set({ status: 'shortlisted', updatedAt: new Date() })
      .where(and(eq(proposals.id, proposal.id), eq(proposals.status, 'under_review')))
      .returning();
    if (!updated) {
      return { status: 'invalid_transition' as const };
    }

    await transaction.insert(proposalShortlists).values({
      proposalId: proposal.id,
      evaluationId: latestEvaluation?.id ?? null,
      reason,
      decidedByUserId: input.userId
    }).onConflictDoUpdate({
      target: proposalShortlists.proposalId,
      set: {
        evaluationId: latestEvaluation?.id ?? null,
        reason,
        decidedByUserId: input.userId,
        decidedAt: new Date()
      }
    });

    await transaction.insert(proposalEvents).values({
      proposalId: proposal.id,
      actorUserId: input.userId,
      eventType: 'shortlisted'
    });

    const [context] = await transaction
      .select({
        opportunityTitle: opportunities.title,
        projectId: projects.id,
        customerOrganizationId: projects.organizationId
      })
      .from(proposals)
      .innerJoin(opportunities, eq(opportunities.id, proposals.opportunityId))
      .innerJoin(projects, eq(projects.id, opportunities.projectId))
      .where(eq(proposals.id, proposal.id))
      .limit(1);

    if (context) {
      const recipients = await transaction
        .select({ userId: member.userId })
        .from(member)
        .where(eq(member.organizationId, context.customerOrganizationId));
      if (recipients.length > 0) {
        await transaction.insert(notifications).values(recipients.map((recipient) => ({
          recipientUserId: recipient.userId,
          organizationId: context.customerOrganizationId,
          kind: 'proposal_shortlisted',
          title: 'New recommendation available',
          body: `${context.opportunityTitle} has a shortlisted provider offer ready to compare.`,
          href: `/recommendations?projectId=${context.projectId}`
        })));
      }
    }

    return { status: 'shortlisted' as const };
  });
}

/**
 * Customer-visible shortlisted recommendations for the active organization only.
 * Does not expose draft/submitted/rejected proposals or other tenants.
 */
export async function listCustomerRecommendations<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; organizationId: string; projectId?: string; limit: number }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'project:read',
    expectedKind: 'customer'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const rows = await db
    .select({
      proposalId: proposals.id,
      projectId: projects.id,
      projectName: projects.name,
      opportunityId: opportunities.id,
      opportunityTitle: opportunities.title,
      categorySlug: opportunities.categorySlug,
      requirementId: projectRequirements.id,
      requirementTitle: projectRequirements.title,
      providerName: organization.name,
      priceAmount: proposalVersions.priceAmount,
      currency: proposalVersions.currency,
      deliveryTimeline: proposalVersions.deliveryTimeline,
      commercialTerms: proposalVersions.commercialTerms,
      summary: proposalVersions.summary,
      shortlistReason: proposalShortlists.reason,
      shortlistedAt: proposalShortlists.decidedAt,
      evaluationAdapter: proposalEvaluations.adapter,
      evaluationScore: proposalEvaluations.totalScore,
      evaluationSummary: proposalEvaluations.summary,
      evaluationRisksJson: proposalEvaluations.risksJson
    })
    .from(proposalShortlists)
    .innerJoin(proposals, eq(proposals.id, proposalShortlists.proposalId))
    .innerJoin(opportunities, eq(opportunities.id, proposals.opportunityId))
    .innerJoin(projects, eq(projects.id, opportunities.projectId))
    .leftJoin(projectRequirements, eq(projectRequirements.id, opportunities.requirementId))
    .innerJoin(organization, eq(organization.id, proposals.providerOrganizationId))
    .innerJoin(proposalVersions, and(
      eq(proposalVersions.proposalId, proposals.id),
      eq(proposalVersions.versionNumber, proposals.currentVersion)
    ))
    .leftJoin(proposalEvaluations, eq(proposalEvaluations.id, proposalShortlists.evaluationId))
    .where(and(
      eq(projects.organizationId, input.organizationId),
      eq(proposals.status, 'shortlisted'),
      input.projectId ? eq(projects.id, input.projectId) : undefined
    ))
    .orderBy(desc(proposalShortlists.decidedAt))
    .limit(input.limit);

  return { status: 'ok' as const, rows };
}
