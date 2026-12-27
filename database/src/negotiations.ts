import { and, asc, desc, eq } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import {
  agreementIntermediaryDisclosure,
  canPostNegotiationMessage,
  canTransitionNegotiationThread,
  isAgreementStatus,
  isNegotiationThreadStatus
} from '@blinkera/domain/negotiations';
import { authorizeOrganizationAction, authorizePlatformAction } from './access';
import {
  agreements,
  negotiationMessages,
  negotiationThreads,
  member,
  notifications,
  opportunities,
  organization,
  projects,
  proposals,
  providerAgreementLifecycle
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

  return postNegotiationMessageInternal(db, {
    userId: input.userId,
    threadId: input.threadId,
    body: input.body,
    authorKind: 'platform'
  });
}

export async function closeNegotiationThreadForOps<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; proposalId: string; threadId: string }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'negotiation:moderate'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  return db.transaction(async (transaction) => {
    const [thread] = await transaction
      .select()
      .from(negotiationThreads)
      .where(and(
        eq(negotiationThreads.id, input.threadId),
        eq(negotiationThreads.proposalId, input.proposalId)
      ))
      .limit(1);
    if (!thread || !isNegotiationThreadStatus(thread.status)) {
      return { status: 'not_found' as const };
    }
    if (!canTransitionNegotiationThread(thread.status, 'closed')) {
      return { status: 'invalid_transition' as const };
    }

    await transaction
      .update(negotiationThreads)
      .set({ status: 'closed', updatedAt: new Date() })
      .where(eq(negotiationThreads.id, thread.id));

    const [context] = await transaction
      .select({
        providerOrganizationId: proposals.providerOrganizationId,
        customerOrganizationId: projects.organizationId
      })
      .from(proposals)
      .innerJoin(opportunities, eq(opportunities.id, proposals.opportunityId))
      .innerJoin(projects, eq(projects.id, opportunities.projectId))
      .where(eq(proposals.id, thread.proposalId))
      .limit(1);
    if (context) {
      for (const organizationId of new Set([
        context.providerOrganizationId,
        context.customerOrganizationId
      ])) {
        const recipients = await transaction
          .select({ userId: member.userId })
          .from(member)
          .where(eq(member.organizationId, organizationId));
        if (recipients.length > 0) {
          await transaction.insert(notifications).values(recipients.map((recipient) => ({
            recipientUserId: recipient.userId,
            organizationId,
            kind: 'negotiation_closed',
            title: 'Negotiation thread closed',
            body: 'Blinkera operations closed this negotiation thread.',
            href: organizationId === context.providerOrganizationId
              ? `/proposals/${thread.proposalId}`
              : `/negotiations/${thread.id}`
          })));
        }
      }
    }

    return { status: 'closed' as const, threadId: thread.id };
  });
}

async function postNegotiationMessageInternal<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    threadId: string;
    body: string;
    authorKind: 'customer' | 'provider' | 'platform';
  }
) {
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
      authorKind: input.authorKind,
      body
    }).returning();

    await transaction
      .update(negotiationThreads)
      .set({ updatedAt: new Date() })
      .where(eq(negotiationThreads.id, thread.id));

    const [context] = await transaction
      .select({
        providerOrganizationId: proposals.providerOrganizationId,
        customerOrganizationId: projects.organizationId
      })
      .from(proposals)
      .innerJoin(opportunities, eq(opportunities.id, proposals.opportunityId))
      .innerJoin(projects, eq(projects.id, opportunities.projectId))
      .where(eq(proposals.id, thread.proposalId))
      .limit(1);
    if (context) {
      const targetOrganizationIds = new Set<string>();
      if (input.authorKind === 'customer') {
        targetOrganizationIds.add(context.providerOrganizationId);
      } else if (input.authorKind === 'provider') {
        targetOrganizationIds.add(context.customerOrganizationId);
      } else {
        targetOrganizationIds.add(context.providerOrganizationId);
        targetOrganizationIds.add(context.customerOrganizationId);
      }

      for (const organizationId of targetOrganizationIds) {
        const recipients = await transaction
          .select({ userId: member.userId })
          .from(member)
          .where(eq(member.organizationId, organizationId));
        if (recipients.length > 0) {
          await transaction.insert(notifications).values(recipients.map((recipient) => ({
            recipientUserId: recipient.userId,
            organizationId,
            kind: 'negotiation_message',
            title: 'New negotiation message',
            body: `A new ${input.authorKind} message was posted.`,
            href: organizationId === context.providerOrganizationId
              ? `/proposals/${thread.proposalId}`
              : `/negotiations/${thread.id}`
          })));
        }
      }
    }

    return { status: 'posted' as const, messageId: message.id };
  });
}

/** Customer org members post on shortlisted proposals for their own projects. */
export async function postCustomerNegotiationMessage<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; organizationId: string; threadId: string; body: string }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'negotiation:post',
    expectedKind: ['customer', 'provider']
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const [access] = await db
    .select({ threadId: negotiationThreads.id })
    .from(negotiationThreads)
    .innerJoin(proposals, eq(proposals.id, negotiationThreads.proposalId))
    .innerJoin(opportunities, eq(opportunities.id, proposals.opportunityId))
    .innerJoin(projects, eq(projects.id, opportunities.projectId))
    .where(and(
      eq(negotiationThreads.id, input.threadId),
      eq(projects.organizationId, input.organizationId)
    ))
    .limit(1);
  if (!access) {
    return { status: 'forbidden' as const };
  }

  return postNegotiationMessageInternal(db, {
    userId: input.userId,
    threadId: input.threadId,
    body: input.body,
    authorKind: 'customer'
  });
}

/** Provider org members post on threads for their own proposals. */
export async function postProviderNegotiationMessage<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; organizationId: string; threadId: string; body: string }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'negotiation:post',
    expectedKind: ['customer', 'provider']
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const [access] = await db
    .select({ threadId: negotiationThreads.id })
    .from(negotiationThreads)
    .innerJoin(proposals, eq(proposals.id, negotiationThreads.proposalId))
    .where(and(
      eq(negotiationThreads.id, input.threadId),
      eq(proposals.providerOrganizationId, input.organizationId)
    ))
    .limit(1);
  if (!access) {
    return { status: 'forbidden' as const };
  }

  return postNegotiationMessageInternal(db, {
    userId: input.userId,
    threadId: input.threadId,
    body: input.body,
    authorKind: 'provider'
  });
}

export async function listCustomerNegotiations<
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
    permission: 'negotiation:read',
    expectedKind: ['customer', 'provider']
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const rows = await db
    .select({
      threadId: negotiationThreads.id,
      status: negotiationThreads.status,
      proposalId: proposals.id,
      projectName: projects.name,
      providerName: organization.name,
      updatedAt: negotiationThreads.updatedAt
    })
    .from(negotiationThreads)
    .innerJoin(proposals, eq(proposals.id, negotiationThreads.proposalId))
    .innerJoin(opportunities, eq(opportunities.id, proposals.opportunityId))
    .innerJoin(projects, eq(projects.id, opportunities.projectId))
    .innerJoin(organization, eq(organization.id, proposals.providerOrganizationId))
    .where(eq(projects.organizationId, input.organizationId))
    .orderBy(desc(negotiationThreads.updatedAt))
    .limit(input.limit);

  return { status: 'ok' as const, rows };
}

export async function getCustomerNegotiationThread<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; organizationId: string; threadId: string }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'negotiation:read',
    expectedKind: ['customer', 'provider']
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const [thread] = await db
    .select({
      thread: negotiationThreads,
      projectName: projects.name,
      providerName: organization.name,
      proposalId: proposals.id
    })
    .from(negotiationThreads)
    .innerJoin(proposals, eq(proposals.id, negotiationThreads.proposalId))
    .innerJoin(opportunities, eq(opportunities.id, proposals.opportunityId))
    .innerJoin(projects, eq(projects.id, opportunities.projectId))
    .innerJoin(organization, eq(organization.id, proposals.providerOrganizationId))
    .where(and(
      eq(negotiationThreads.id, input.threadId),
      eq(projects.organizationId, input.organizationId)
    ))
    .limit(1);
  if (!thread) {
    return { status: 'not_found' as const };
  }

  const messages = await db
    .select()
    .from(negotiationMessages)
    .where(eq(negotiationMessages.threadId, thread.thread.id))
    .orderBy(asc(negotiationMessages.createdAt));

  return { status: 'ok' as const, ...thread, messages };
}

export async function getProviderNegotiationThread<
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
    permission: 'negotiation:read',
    expectedKind: ['customer', 'provider']
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const [thread] = await db
    .select({
      thread: negotiationThreads,
      opportunityTitle: opportunities.title
    })
    .from(negotiationThreads)
    .innerJoin(proposals, eq(proposals.id, negotiationThreads.proposalId))
    .innerJoin(opportunities, eq(opportunities.id, proposals.opportunityId))
    .where(and(
      eq(proposals.id, input.proposalId),
      eq(proposals.providerOrganizationId, input.organizationId)
    ))
    .limit(1);
  if (!thread) {
    return { status: 'ok' as const, thread: null, messages: [] as const, opportunityTitle: null };
  }

  const messages = await db
    .select()
    .from(negotiationMessages)
    .where(eq(negotiationMessages.threadId, thread.thread.id))
    .orderBy(asc(negotiationMessages.createdAt));

  return {
    status: 'ok' as const,
    thread: thread.thread,
    messages,
    opportunityTitle: thread.opportunityTitle
  };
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

  const messages = thread
    ? await db
      .select()
      .from(negotiationMessages)
      .where(eq(negotiationMessages.threadId, thread.id))
      .orderBy(asc(negotiationMessages.createdAt))
    : [];

  const agreementRows = await db
    .select()
    .from(agreements)
    .where(eq(agreements.proposalId, input.proposalId))
    .orderBy(desc(agreements.versionNumber));

  return { status: 'ok' as const, thread: thread ?? null, messages, agreements: agreementRows };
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

    const managed = await transaction
      .select({ id: providerAgreementLifecycle.agreementId })
      .from(providerAgreementLifecycle)
      .where(eq(providerAgreementLifecycle.proposalId, agreement.proposalId))
      .limit(1);
    // Agreements managed by the provider ecosystem require explicit acceptance by both parties.
    if (managed.length) {
      return { status: 'invalid_transition' as const };
    }

    if (agreement.status !== 'draft' && agreement.status !== 'pending_review') {
      return { status: 'invalid_transition' as const };
    }
    const { lockKey, notifyOrg } = await import('./provider-eco-core');
    await lockKey(transaction, `deal:${agreement.proposalId}`);
    const existingLifecycle = await transaction.select({ id: providerAgreementLifecycle.agreementId })
      .from(providerAgreementLifecycle)
      .where(eq(providerAgreementLifecycle.proposalId, agreement.proposalId)).limit(1);
    if (existingLifecycle.length) return { status: 'invalid_transition' as const };

    const [proposal] = await transaction.select({
      status: proposals.status,
      currentVersion: proposals.currentVersion,
      providerOrganizationId: proposals.providerOrganizationId,
      buyerOrganizationId: projects.organizationId
    }).from(proposals)
      .innerJoin(opportunities, eq(opportunities.id, proposals.opportunityId))
      .innerJoin(projects, eq(projects.id, opportunities.projectId))
      .where(eq(proposals.id, agreement.proposalId)).limit(1);
    if (!proposal) return { status: 'not_found' as const };
    if (!['shortlisted', 'accepted'].includes(proposal.status)) {
      return { status: 'invalid_transition' as const };
    }

    const [updated] = await transaction.update(agreements)
      .set({ status: 'pending_review', updatedAt: new Date() })
      .where(and(eq(agreements.id, agreement.id), eq(agreements.status, agreement.status)))
      .returning();
    if (!updated) return { status: 'invalid_transition' as const };

    // Operations can request approval; only the buyer and provider can record an agreement.
    await transaction.insert(providerAgreementLifecycle).values({
      agreementId: agreement.id,
      proposalId: agreement.proposalId,
      proposalVersion: proposal.currentVersion
    });
    for (const organizationId of [proposal.buyerOrganizationId, proposal.providerOrganizationId]) {
      await notifyOrg(transaction, {
        organizationId,
        title: 'Agreement awaiting your review',
        body: agreement.title,
        href: `/provider-deals/${agreement.proposalId}`,
        actorUserId: input.userId
      });
    }
    return { status: 'pending_review' as const };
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
    permission: 'agreement:read',
    expectedKind: ['customer', 'provider']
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
