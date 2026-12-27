import { and, asc, desc, eq } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import {
  canTransitionCommerceTransaction,
  canTransitionMilestone,
  isCommerceTransactionTerminal,
  shouldCancelMilestoneOnTransactionCancel,
  type CommerceTransactionStatus,
  type MilestoneStatus
} from '@blinkera/domain/commerce-transactions';
import { authorizeOrganizationAction, authorizePlatformAction } from './access';
import { createConversation } from './conversations';
import { createOrganizationNotifications } from './notifications';
import {
  agreements,
  commerceTransactions,
  opportunities,
  paymentIntents,
  projects,
  proposals,
  transactionEvents,
  transactionMilestones
} from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

export async function createCommerceTransactionFromAgreement<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    agreementId: string;
    agreedAmount: string;
    currency?: string;
  }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'commerce:manage'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const [existing] = await db
    .select()
    .from(commerceTransactions)
    .where(eq(commerceTransactions.agreementId, input.agreementId))
    .limit(1);
  if (existing) {
    return { status: 'exists' as const, transaction: existing };
  }

  const [agreement] = await db
    .select()
    .from(agreements)
    .where(eq(agreements.id, input.agreementId))
    .limit(1);
  if (!agreement || agreement.status !== 'recorded') {
    return { status: 'invalid' as const, reason: 'Agreement must be recorded.' };
  }

  const [proposal] = await db
    .select()
    .from(proposals)
    .where(eq(proposals.id, agreement.proposalId))
    .limit(1);
  if (!proposal) {
    return { status: 'not_found' as const };
  }

  const [opportunity] = await db
    .select({
      id: opportunities.id,
      projectId: opportunities.projectId
    })
    .from(opportunities)
    .where(eq(opportunities.id, proposal.opportunityId))
    .limit(1);
  if (!opportunity) {
    return { status: 'not_found' as const };
  }

  const [project] = await db
    .select({
      id: projects.id,
      organizationId: projects.organizationId
    })
    .from(projects)
    .where(eq(projects.id, opportunity.projectId))
    .limit(1);
  if (!project) {
    return { status: 'not_found' as const };
  }

  const conversation = await createConversation(db, {
    userId: input.userId,
    type: 'BUYER_PROVIDER_TRANSACTION',
    subject: `Transaction for ${agreement.title}`,
    organizationId: project.organizationId,
    counterpartyOrganizationId: proposal.providerOrganizationId,
    projectId: project.id,
    opportunityId: opportunity.id,
    proposalId: proposal.id,
    agreementId: agreement.id,
    status: 'locked',
    participants: [
      { organizationId: project.organizationId, participantRole: 'buyer' },
      { organizationId: proposal.providerOrganizationId, participantRole: 'provider' }
    ]
  });

  const [tx] = await db
    .insert(commerceTransactions)
    .values({
      agreementId: agreement.id,
      proposalId: proposal.id,
      projectId: project.id,
      opportunityId: opportunity.id,
      buyerOrganizationId: project.organizationId,
      providerOrganizationId: proposal.providerOrganizationId,
      conversationId: conversation.status === 'ok' ? conversation.conversation.id : null,
      status: 'PENDING_AGREEMENT',
      currency: input.currency ?? 'EGP',
      agreedAmount: input.agreedAmount,
      createdByUserId: input.userId
    })
    .returning();

  if (!tx) {
    return { status: 'failed' as const };
  }

  await db.insert(transactionEvents).values({
    commerceTransactionId: tx.id,
    actorUserId: input.userId,
    previousStatus: null,
    newStatus: tx.status,
    reason: 'Commerce transaction created from recorded agreement'
  });

  const half = (() => {
    const match = input.agreedAmount.match(/^([0-9]+)(?:\.([0-9]{1,2}))?$/);
    if (!match) return input.agreedAmount;
    const cents = Number(match[1]) * 100 + Number((match[2] ?? '00').padEnd(2, '0').slice(0, 2));
    const first = Math.floor(cents / 2);
    const rest = cents - first;
    const fmt = (value: number) => `${Math.floor(value / 100)}.${String(value % 100).padStart(2, '0')}`;
    return { first: fmt(first), rest: fmt(rest) };
  })();

  await db.insert(transactionMilestones).values([
    {
      commerceTransactionId: tx.id,
      title: 'Initial deposit',
      description: 'Initial commercial commitment',
      amount: typeof half === 'string' ? half : half.first,
      completionCriteria: 'Buyer confirms commercial commitment',
      status: 'pending',
      sortOrder: 10
    },
    {
      commerceTransactionId: tx.id,
      title: 'Delivery',
      description: 'Delivery / production milestone',
      amount: typeof half === 'string' ? '0.00' : half.rest,
      completionCriteria: 'Evidence of delivery submitted',
      status: 'pending',
      sortOrder: 20
    },
    {
      commerceTransactionId: tx.id,
      title: 'Final acceptance',
      description: 'Buyer final acceptance',
      amount: '0.00',
      completionCriteria: 'Buyer accepts delivery',
      status: 'pending',
      sortOrder: 30
    }
  ]);

  return { status: 'ok' as const, transaction: tx };
}

export async function transitionCommerceTransaction<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    transactionId: string;
    newStatus: CommerceTransactionStatus;
    reason?: string;
  }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'commerce:manage'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const [tx] = await db
    .select()
    .from(commerceTransactions)
    .where(eq(commerceTransactions.id, input.transactionId))
    .limit(1);
  if (!tx) {
    return { status: 'not_found' as const };
  }

  const from = tx.status as CommerceTransactionStatus;
  if (!canTransitionCommerceTransaction(from, input.newStatus)) {
    return { status: 'invalid' as const, reason: `Cannot transition from ${from} to ${input.newStatus}.` };
  }

  return db.transaction(async (transaction) => {
    const [updated] = await transaction
      .update(commerceTransactions)
      .set({ status: input.newStatus, updatedAt: new Date() })
      .where(eq(commerceTransactions.id, tx.id))
      .returning();

    await transaction.insert(transactionEvents).values({
      commerceTransactionId: tx.id,
      actorUserId: input.userId,
      previousStatus: from,
      newStatus: input.newStatus,
      reason: input.reason?.trim() || null
    });

    let cancelledMilestoneCount = 0;
    if (input.newStatus === 'CANCELLED') {
      const openMilestones = await transaction
        .select({
          id: transactionMilestones.id,
          status: transactionMilestones.status
        })
        .from(transactionMilestones)
        .where(eq(transactionMilestones.commerceTransactionId, tx.id));

      for (const milestone of openMilestones) {
        if (!shouldCancelMilestoneOnTransactionCancel(milestone.status)) {
          continue;
        }
        if (!canTransitionMilestone(milestone.status as MilestoneStatus, 'cancelled')) {
          continue;
        }
        const [changed] = await transaction
          .update(transactionMilestones)
          .set({ status: 'cancelled', updatedAt: new Date() })
          .where(and(
            eq(transactionMilestones.id, milestone.id),
            eq(transactionMilestones.status, milestone.status)
          ))
          .returning({ id: transactionMilestones.id });
        if (changed) {
          cancelledMilestoneCount += 1;
        }
      }
    }

    for (const organizationId of [tx.buyerOrganizationId, tx.providerOrganizationId]) {
      await createOrganizationNotifications(transaction, {
        organizationId,
        kind: 'transaction_updated',
        title: 'Transaction updated',
        body: input.newStatus === 'CANCELLED' && cancelledMilestoneCount > 0
          ? `Status → CANCELLED (${cancelledMilestoneCount} open milestone(s) cancelled). Paid milestones unchanged.`
          : `Status → ${input.newStatus}`,
        href: `/transactions/${tx.id}`
      });
    }

    return {
      status: 'ok' as const,
      transaction: updated,
      cancelledMilestoneCount
    };
  });
}

export async function listCommerceTransactionsForOrganization<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; organizationId: string }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'finance:self:read'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const rows = await db
    .select()
    .from(commerceTransactions)
    .where(and(
      eq(commerceTransactions.buyerOrganizationId, input.organizationId)
    ))
    .orderBy(desc(commerceTransactions.updatedAt));

  const providerRows = await db
    .select()
    .from(commerceTransactions)
    .where(eq(commerceTransactions.providerOrganizationId, input.organizationId))
    .orderBy(desc(commerceTransactions.updatedAt));

  const map = new Map<string, (typeof rows)[number]>();
  for (const row of [...rows, ...providerRows]) {
    map.set(row.id, row);
  }

  return { status: 'ok' as const, rows: [...map.values()] };
}

export async function listCommerceTransactionsForFinance<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; limit?: number }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'commerce:read'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const rows = await db
    .select()
    .from(commerceTransactions)
    .orderBy(desc(commerceTransactions.updatedAt))
    .limit(input.limit ?? 100);

  return { status: 'ok' as const, rows };
}

export async function getCommerceTransactionDetail<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; transactionId: string; organizationId?: string | null }
) {
  const [tx] = await db
    .select()
    .from(commerceTransactions)
    .where(eq(commerceTransactions.id, input.transactionId))
    .limit(1);
  if (!tx) {
    return { status: 'not_found' as const };
  }

  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'commerce:read'
  });
  if (!staff) {
    if (
      !input.organizationId ||
      (tx.buyerOrganizationId !== input.organizationId &&
        tx.providerOrganizationId !== input.organizationId)
    ) {
      return { status: 'forbidden' as const };
    }
    const membership = await authorizeOrganizationAction(db, {
      userId: input.userId,
      organizationId: input.organizationId,
      permission: 'finance:self:read',
      expectedKind: ['customer', 'provider']
    });
    if (!membership) {
      return { status: 'forbidden' as const };
    }
  }

  const milestones = await db
    .select()
    .from(transactionMilestones)
    .where(eq(transactionMilestones.commerceTransactionId, tx.id))
    .orderBy(asc(transactionMilestones.sortOrder));

  const events = await db
    .select()
    .from(transactionEvents)
    .where(eq(transactionEvents.commerceTransactionId, tx.id))
    .orderBy(asc(transactionEvents.createdAt));

  const payments = await db
    .select()
    .from(paymentIntents)
    .where(eq(paymentIntents.commerceTransactionId, tx.id))
    .orderBy(desc(paymentIntents.createdAt));

  return {
    status: 'ok' as const,
    transaction: tx,
    milestones,
    events,
    payments,
    terminal: isCommerceTransactionTerminal(tx.status as CommerceTransactionStatus)
  };
}

export async function transitionMilestone<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    milestoneId: string;
    newStatus: MilestoneStatus;
  }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'commerce:manage'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const [milestone] = await db
    .select()
    .from(transactionMilestones)
    .where(eq(transactionMilestones.id, input.milestoneId))
    .limit(1);
  if (!milestone) {
    return { status: 'not_found' as const };
  }

  const from = milestone.status as MilestoneStatus;
  if (!canTransitionMilestone(from, input.newStatus)) {
    return { status: 'invalid' as const, reason: `Cannot transition milestone from ${from} to ${input.newStatus}.` };
  }

  const [updated] = await db
    .update(transactionMilestones)
    .set({
      status: input.newStatus,
      submittedByUserId: input.newStatus === 'submitted' ? input.userId : milestone.submittedByUserId,
      approvedByUserId: input.newStatus === 'approved' ? input.userId : milestone.approvedByUserId,
      updatedAt: new Date()
    })
    .where(eq(transactionMilestones.id, milestone.id))
    .returning();

  return { status: 'ok' as const, milestone: updated };
}
