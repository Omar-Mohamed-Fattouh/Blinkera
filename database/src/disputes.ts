import { desc, eq } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import {
  canTransitionDispute,
  type DisputeCategory,
  type DisputeStatus
} from '@blinkera/domain/disputes';
import { authorizePlatformAction } from './access';
import { createConversation } from './conversations';
import { createOrganizationNotifications } from './notifications';
import { disputes } from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

export async function openDispute<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    category: DisputeCategory;
    description: string;
    requestedResolution?: string;
    supportTicketId?: string | null;
    commerceTransactionId?: string | null;
    buyerOrganizationId?: string | null;
    providerOrganizationId?: string | null;
  }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'support:ticket:act'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const conversation = await createConversation(db, {
    userId: input.userId,
    type: 'DISPUTE_CASE',
    subject: `Dispute: ${input.category}`,
    organizationId: input.buyerOrganizationId,
    counterpartyOrganizationId: input.providerOrganizationId,
    status: 'open'
  });

  const [dispute] = await db
    .insert(disputes)
    .values({
      supportTicketId: input.supportTicketId ?? null,
      conversationId: conversation.status === 'ok' ? conversation.conversation.id : null,
      commerceTransactionId: input.commerceTransactionId ?? null,
      category: input.category,
      status: 'OPEN',
      description: input.description.trim(),
      requestedResolution: input.requestedResolution?.trim() ?? '',
      openedByUserId: input.userId,
      buyerOrganizationId: input.buyerOrganizationId ?? null,
      providerOrganizationId: input.providerOrganizationId ?? null
    })
    .returning();

  return { status: 'ok' as const, dispute };
}

export async function transitionDispute<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    disputeId: string;
    newStatus: DisputeStatus;
    resolution?: string;
    financialImpactAmount?: string | null;
  }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'dispute:decide'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const [dispute] = await db
    .select()
    .from(disputes)
    .where(eq(disputes.id, input.disputeId))
    .limit(1);
  if (!dispute) {
    return { status: 'not_found' as const };
  }

  const from = dispute.status as DisputeStatus;
  if (!canTransitionDispute(from, input.newStatus)) {
    return { status: 'invalid' as const, reason: `Cannot transition dispute from ${from} to ${input.newStatus}.` };
  }

  const [updated] = await db
    .update(disputes)
    .set({
      status: input.newStatus,
      resolution: input.resolution ?? dispute.resolution,
      financialImpactAmount: input.financialImpactAmount ?? dispute.financialImpactAmount,
      assignedReviewerUserId: input.userId,
      updatedAt: new Date()
    })
    .where(eq(disputes.id, dispute.id))
    .returning();

  for (const organizationId of [dispute.buyerOrganizationId, dispute.providerOrganizationId]) {
    if (!organizationId) continue;
    await createOrganizationNotifications(db, {
      organizationId,
      kind: 'dispute_updated',
      title: 'Dispute updated',
      body: `Status → ${input.newStatus}`,
      href: '/support'
    });
  }

  return { status: 'ok' as const, dispute: updated };
}

export async function listDisputesForOps<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; limit?: number | null }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'support:ticket:read'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const query = db
    .select()
    .from(disputes)
    .orderBy(desc(disputes.updatedAt));
  const rows = input.limit === null ? await query : await query.limit(input.limit ?? 100);

  return { status: 'ok' as const, rows };
}

export async function getDisputeDetail<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; disputeId: string }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'support:ticket:read'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const [dispute] = await db
    .select()
    .from(disputes)
    .where(eq(disputes.id, input.disputeId))
    .limit(1);

  return dispute
    ? { status: 'ok' as const, dispute, canDecide: Boolean(await authorizePlatformAction(db, { userId: input.userId, permission: 'dispute:decide' })) }
    : { status: 'not_found' as const };
}
