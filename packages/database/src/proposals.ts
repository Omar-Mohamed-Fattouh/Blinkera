import { and, asc, desc, eq } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import {
  canSubmitProposal,
  canWithdrawProposal,
  isProposalStatus,
  normalizeMoneyAmount
} from '@blinkera/domain/proposals';
import { authorizeOrganizationAction, authorizePlatformAction } from './access';
import {
  opportunities,
  opportunityMatches,
  organization,
  proposalEvents,
  proposals,
  proposalVersions
} from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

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
    permission: 'opportunity:respond'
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
    permission: 'opportunity:respond'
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

    const [updated] = await transaction
      .update(proposals)
      .set({ status: 'submitted', updatedAt: new Date() })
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
    permission: 'opportunity:respond'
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
    permission: 'opportunity:respond'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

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
    permission: 'opportunity:respond'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const [proposal] = await db
    .select({
      proposal: proposals,
      opportunityTitle: opportunities.title,
      opportunityId: opportunities.id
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

  return { status: 'ok' as const, ...proposal, versions };
}

export async function listProposalsForOps<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; limit: number; opportunityId?: string }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'opportunity:read'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const rows = await db
    .select({
      id: proposals.id,
      status: proposals.status,
      currentVersion: proposals.currentVersion,
      opportunityId: proposals.opportunityId,
      opportunityTitle: opportunities.title,
      providerOrganizationId: proposals.providerOrganizationId,
      providerName: organization.name,
      updatedAt: proposals.updatedAt
    })
    .from(proposals)
    .innerJoin(opportunities, eq(opportunities.id, proposals.opportunityId))
    .innerJoin(organization, eq(organization.id, proposals.providerOrganizationId))
    .where(input.opportunityId ? eq(proposals.opportunityId, input.opportunityId) : undefined)
    .orderBy(desc(proposals.updatedAt))
    .limit(input.limit);

  return { status: 'ok' as const, rows };
}
