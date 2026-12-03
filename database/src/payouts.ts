import { desc, eq } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { canMarkPayoutPaid, canTransitionPayout, type PayoutStatus } from '@blinkera/domain/payouts';
import { authorizeOrganizationAction, authorizePlatformAction } from './access';
import { createOrganizationNotifications } from './notifications';
import { financialLedgerEntries, payoutEvents, payouts } from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

export async function createPayoutDraft<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    providerOrganizationId: string;
    commerceTransactionId?: string | null;
    agreementId: string;
    grossAmount: string;
    commissionAmount: string;
    netAmount: string;
    currency: string;
  }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'commerce:manage'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const [payout] = await db
    .insert(payouts)
    .values({
      providerOrganizationId: input.providerOrganizationId,
      commerceTransactionId: input.commerceTransactionId ?? null,
      grossAmount: input.grossAmount,
      commissionAmount: input.commissionAmount,
      netAmount: input.netAmount,
      currency: input.currency,
      status: 'PENDING'
    })
    .returning();

  if (!payout) {
    return { status: 'failed' as const };
  }

  await db.insert(payoutEvents).values({
    payoutId: payout.id,
    actorUserId: input.userId,
    previousStatus: null,
    newStatus: 'PENDING',
    reason: 'Payout draft created — not paid'
  });

  return { status: 'ok' as const, payout };
}

export async function transitionPayout<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    payoutId: string;
    newStatus: PayoutStatus;
    reason?: string;
    evidenceReference?: string | null;
    agreementId?: string | null;
  }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'payout:approve'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const [payout] = await db
    .select()
    .from(payouts)
    .where(eq(payouts.id, input.payoutId))
    .limit(1);
  if (!payout) {
    return { status: 'not_found' as const };
  }

  const from = payout.status as PayoutStatus;
  if (input.newStatus === 'PAID') {
    if (!canMarkPayoutPaid({ from, evidenceReference: input.evidenceReference })) {
      return {
        status: 'invalid' as const,
        reason: 'PAID requires PROCESSING/APPROVED path and non-empty evidence reference.'
      };
    }
  } else if (!canTransitionPayout(from, input.newStatus)) {
    return { status: 'invalid' as const, reason: `Cannot transition payout from ${from} to ${input.newStatus}.` };
  }

  const [updated] = await db
    .update(payouts)
    .set({
      status: input.newStatus,
      evidenceReference: input.evidenceReference ?? payout.evidenceReference,
      approvedByUserId: input.newStatus === 'APPROVED' || input.newStatus === 'PAID' ? input.userId : payout.approvedByUserId,
      paidAt: input.newStatus === 'PAID' ? new Date() : payout.paidAt,
      failureReason: input.newStatus === 'FAILED' ? input.reason ?? 'Failed' : payout.failureReason,
      updatedAt: new Date()
    })
    .where(eq(payouts.id, payout.id))
    .returning();

  await db.insert(payoutEvents).values({
    payoutId: payout.id,
    actorUserId: input.userId,
    previousStatus: from,
    newStatus: input.newStatus,
    reason: input.reason?.trim() || null
  });

  if (input.newStatus === 'PAID' && input.agreementId) {
    await db.insert(financialLedgerEntries).values({
      agreementId: input.agreementId,
      policyId: null,
      entryKind: 'payout',
      amount: payout.netAmount,
      currency: payout.currency,
      memo: `Provider payout ${payout.id} marked PAID with evidence ${input.evidenceReference}`,
      createdByUserId: input.userId
    });
  }

  await createOrganizationNotifications(db, {
    organizationId: payout.providerOrganizationId,
    kind: 'payout_updated',
    title: 'Payout updated',
    body: `Status → ${input.newStatus}`,
    href: '/account/finance'
  });

  return { status: 'ok' as const, payout: updated };
}

export async function listPayoutsForProvider<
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
    permission: 'finance:self:read',
    expectedKind: 'provider'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const rows = await db
    .select()
    .from(payouts)
    .where(eq(payouts.providerOrganizationId, input.organizationId))
    .orderBy(desc(payouts.createdAt));

  return { status: 'ok' as const, rows };
}

export async function listPayoutsForFinance<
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
    .from(payouts)
    .orderBy(desc(payouts.createdAt))
    .limit(input.limit ?? 100);

  return { status: 'ok' as const, rows };
}
