import { and, asc, desc, eq } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import {
  agreementIntermediaryDisclosure,
  canPostNegotiationMessage,
  canTransitionAgreement,
  isAgreementStatus,
  isNegotiationThreadStatus
} from '@blinkera/domain/negotiations';
import { authorizeOrganizationAction, authorizePlatformAction } from './access';
import {
  agreements,
  negotiationMessages,
  negotiationThreads,
  opportunities,
  organization,
  projects,
  proposals
} from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

export async function openNegotiationThreadForOps<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; proposalId: string; openingMessage: string }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'negotiation:moderate'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const body = input.openingMessage.trim();
  if (body.length < 1 || body.length > 2000) {
    return { status: 'invalid' as const };
  }

  return db.transaction(async (transaction) => {
    const [proposal] = await transaction
      .select({ id: proposals.id, status: proposals.status })
      .from(proposals)
      .where(eq(proposals.id, input.proposalId))
      .limit(1);
    if (!proposal) {
      return { status: 'not_found' as const };
    }
    if (proposal.status !== 'shortlisted' && proposal.status !== 'under_review' && proposal.status !== 'accepted') {
      return { status: 'invalid_transition' as const };
    }

    const [existing] = await transaction
      .select({ id: negotiationThreads.id })
      .from(negotiationThreads)
      .where(eq(negotiationThreads.proposalId, proposal.id))
      .limit(1);
    if (existing) {
      return { status: 'conflict' as const, threadId: existing.id };
    }

    const [thread] = await transaction.insert(negotiationThreads).values({
      proposalId: proposal.id,
      status: 'open',
      createdByUserId: input.userId
    }).returning();

    await transaction.insert(negotiationMessages).values({
      threadId: thread.id,
      authorUserId: input.userId,
      authorKind: 'platform',
      body
    });

    return { status: 'opened' as const, threadId: thread.id };
  });
}

export async function postPlatformNegotiationMessage<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; threadId: string; body: string }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'negotiation:moderate'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const body = input.body.trim();
  if (body.length < 1 || body.length > 2000) {
    return { status: 'invalid' as const };
  }

  return db.transaction(async (transaction) => {
    const [thread] = await transaction
      .select()
      .from(negotiationThreads)
      .where(eq(negotiationThreads.id, input.threadId))
      .limit(1);
    if (!thread || !isNegotiationThreadStatus(thread.status)) {
      return { status: 'not_found' as const };
    }
    if (!canPostNegotiationMessage(thread.status)) {
      return { status: 'invalid_transition' as const };
    }

    const [message] = await transaction.insert(negotiationMessages).values({
      threadId: thread.id,
      authorUserId: input.userId,
      authorKind: 'platform',
      body
    }).returning();

    await transaction
      .update(negotiationThreads)
      .set({ updatedAt: new Date() })
      .where(eq(negotiationThreads.id, thread.id));

    return { status: 'posted' as const, messageId: message.id };
  });
}

export async function getNegotiationForProposalOps<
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

  const [thread] = await db
    .select()
    .from(negotiationThreads)
    .where(eq(negotiationThreads.proposalId, input.proposalId))
    .limit(1);

  if (!thread) {
    return { status: 'ok' as const, thread: null, messages: [], agreements: [] };
  }

  const messages = await db
    .select()
    .from(negotiationMessages)
    .where(eq(negotiationMessages.threadId, thread.id))
    .orderBy(asc(negotiationMessages.createdAt));

  const agreementRows = await db
    .select()
    .from(agreements)
    .where(eq(agreements.proposalId, input.proposalId))
    .orderBy(desc(agreements.versionNumber));

  return { status: 'ok' as const, thread, messages, agreements: agreementRows };
}

export async function createAgreementDraftForOps<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    proposalId: string;
    title: string;
    scopeSummary: string;
    commercialTerms: string;
  }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'agreement:record'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const title = input.title.trim();
  const scopeSummary = input.scopeSummary.trim();
  const commercialTerms = input.commercialTerms.trim();
  if (title.length < 3 || scopeSummary.length < 8 || commercialTerms.length < 8) {
    return { status: 'invalid' as const };
  }

  const providerOrg = alias(organization, 'provider_org');
  const customerOrg = alias(organization, 'customer_org');

  return db.transaction(async (transaction) => {
    const [detail] = await transaction
      .select({
        proposalId: proposals.id,
        proposalStatus: proposals.status,
        providerName: providerOrg.name,
        customerName: customerOrg.name
      })
      .from(proposals)
      .innerJoin(opportunities, eq(opportunities.id, proposals.opportunityId))
      .innerJoin(projects, eq(projects.id, opportunities.projectId))
      .innerJoin(providerOrg, eq(providerOrg.id, proposals.providerOrganizationId))
      .innerJoin(customerOrg, eq(customerOrg.id, projects.organizationId))
      .where(eq(proposals.id, input.proposalId))
      .limit(1);

    if (!detail) {
      return { status: 'not_found' as const };
    }
    if (detail.proposalStatus !== 'shortlisted' && detail.proposalStatus !== 'accepted') {
      return { status: 'invalid_transition' as const };
    }

    const [latest] = await transaction
      .select({ versionNumber: agreements.versionNumber })
      .from(agreements)
      .where(eq(agreements.proposalId, detail.proposalId))
      .orderBy(desc(agreements.versionNumber))
      .limit(1);

    const [created] = await transaction.insert(agreements).values({
      proposalId: detail.proposalId,
      versionNumber: (latest?.versionNumber ?? 0) + 1,
      status: 'draft',
      title,
      scopeSummary,
      commercialTerms,
      customerPartyName: detail.customerName,
      providerPartyName: detail.providerName,
      intermediaryDisclosure: agreementIntermediaryDisclosure(),
      createdByUserId: input.userId
    }).returning();

    return { status: 'created' as const, agreementId: created.id, versionNumber: created.versionNumber };
  });
}

export async function recordAgreementForOps<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; agreementId: string }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'agreement:record'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  return db.transaction(async (transaction) => {
    const [agreement] = await transaction
      .select()
      .from(agreements)
      .where(eq(agreements.id, input.agreementId))
      .limit(1);
    if (!agreement || !isAgreementStatus(agreement.status)) {
      return { status: 'not_found' as const };
    }

    if (agreement.status === 'draft') {
      if (!canTransitionAgreement('draft', 'pending_review') || !canTransitionAgreement('pending_review', 'recorded')) {
        return { status: 'invalid_transition' as const };
      }
      await transaction
        .update(agreements)
        .set({ status: 'pending_review', updatedAt: new Date() })
        .where(and(eq(agreements.id, agreement.id), eq(agreements.status, 'draft')));
    } else if (agreement.status !== 'pending_review') {
      return { status: 'invalid_transition' as const };
    }

    const [updated] = await transaction
      .update(agreements)
      .set({
        status: 'recorded',
        recordedByUserId: input.userId,
        recordedAt: new Date(),
        updatedAt: new Date()
      })
      .where(and(eq(agreements.id, agreement.id), eq(agreements.status, 'pending_review')))
      .returning();

    if (!updated) {
      return { status: 'invalid_transition' as const };
    }
    return { status: 'recorded' as const };
  });
}

export async function listCustomerAgreements<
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
    permission: 'agreement:read'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const rows = await db
    .select({
      id: agreements.id,
      title: agreements.title,
      status: agreements.status,
      versionNumber: agreements.versionNumber,
      providerPartyName: agreements.providerPartyName,
      customerPartyName: agreements.customerPartyName,
      intermediaryDisclosure: agreements.intermediaryDisclosure,
      commercialTerms: agreements.commercialTerms,
      scopeSummary: agreements.scopeSummary,
      recordedAt: agreements.recordedAt,
      projectName: projects.name,
      proposalId: agreements.proposalId
    })
    .from(agreements)
    .innerJoin(proposals, eq(proposals.id, agreements.proposalId))
    .innerJoin(opportunities, eq(opportunities.id, proposals.opportunityId))
    .innerJoin(projects, eq(projects.id, opportunities.projectId))
    .where(eq(projects.organizationId, input.organizationId))
    .orderBy(desc(agreements.updatedAt))
    .limit(input.limit);

  return { status: 'ok' as const, rows };
}
