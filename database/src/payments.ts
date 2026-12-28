import { and, desc, eq } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { sandboxPaymentConfirmEnabled } from '@blinkera/config/env';
import {
  canTransitionPayment,
  paymobStubCapabilities,
  sandboxCapabilities,
  type PaymentProviderId,
  type PaymentStatus
} from '@blinkera/domain/payments';
import { minorUnitsToMoney, moneyToMinorUnits, normalizeMoneyAmount } from '@blinkera/domain/commerce';
import { getStripeProviderPort } from './stripe-adapter';
import { isPaymentUuid, lockPaymentScope, logPaymentError } from './payment-locks';
import { authorizeOrganizationAction, authorizePlatformAction } from './access';
import { createOrganizationNotifications } from './notifications';
import {
  commerceTransactions,
  financialLedgerEntries,
  paymentIntents,
  paymentWebhookEvents,
  refunds,
  transactionMilestones
} from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

export type PaymentProviderPort = {
  id: PaymentProviderId;
  capabilities: typeof sandboxCapabilities;
  createIntent(input: {
    amount: string;
    currency: string;
    method: string;
  }): Promise<{ providerReference: string; status: PaymentStatus }>;
  confirmSandbox?(input: { providerReference: string }): Promise<{ status: PaymentStatus }>;
};

function sandboxPaymentsEnabled(): boolean {
  return process.env.NODE_ENV !== 'production';
}

export function getEnabledPaymentProviders(): PaymentProviderPort[] {
  const stripe = getStripeProviderPort();
  const providers: PaymentProviderPort[] = [
    {
      id: 'sandbox',
      capabilities: sandboxPaymentsEnabled()
        ? sandboxCapabilities
        : { ...sandboxCapabilities, configured: false },
      async createIntent(input: { amount: string; currency: string; method: string }) {
        if (!sandboxPaymentsEnabled()) {
          throw new Error('Sandbox payments are disabled in production.');
        }
        if (!(sandboxCapabilities.methods as readonly string[]).includes(input.method)) {
          throw new Error('Sandbox method not enabled.');
        }
        return {
          providerReference: `sandbox_${crypto.randomUUID()}`,
          status: 'PENDING' as const
        };
      },
      async confirmSandbox() {
        if (!sandboxPaymentsEnabled()) {
          throw new Error('Sandbox payments are disabled in production.');
        }
        return { status: 'SUCCEEDED' as const };
      }
    },
    {
      id: 'paymob',
      capabilities: paymobStubCapabilities,
      async createIntent() {
        throw new Error('Paymob is not_configured.');
      }
    },
    stripe
  ];
  return providers.filter((provider) => provider.capabilities.configured);
}

export async function createPaymentIntent<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    organizationId: string;
    commerceTransactionId: string;
    milestoneId?: string | null;
    amount: string;
    currency: string;
    method: string;
    providerId?: PaymentProviderId;
  }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'finance:self:read'
  });
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'commerce:manage'
  });
  if (!membership && !staff) {
    return { status: 'forbidden' as const };
  }

  const [tx] = await db
    .select()
    .from(commerceTransactions)
    .where(eq(commerceTransactions.id, input.commerceTransactionId))
    .limit(1);
  if (!tx) {
    return { status: 'not_found' as const };
  }
  if (
    !staff &&
    tx.buyerOrganizationId !== input.organizationId &&
    tx.providerOrganizationId !== input.organizationId
  ) {
    return { status: 'forbidden' as const };
  }

  const providerId = input.providerId ?? 'sandbox';
  const providers = getEnabledPaymentProviders();
  const provider = providers.find((item) => item.id === providerId);
  if (!provider) {
    return { status: 'invalid' as const, reason: 'Payment provider is not enabled.' };
  }
  if (!provider.capabilities.methods.includes(input.method)) {
    return { status: 'invalid' as const, reason: 'Payment method is not enabled.' };
  }

  const amountMinor = moneyToMinorUnits(input.amount);
  const currency = typeof input.currency === 'string' ? input.currency.trim().toUpperCase() : '';
  if (amountMinor === null || amountMinor <= 0) {
    return { status: 'invalid' as const, reason: 'Payment amount must be a positive decimal amount.' };
  }
  if (!/^[A-Z]{3}$/.test(currency) || currency !== tx.currency.toUpperCase()) {
    return { status: 'invalid' as const, reason: 'Payment currency must match the transaction currency.' };
  }
  const transactionAmount = moneyToMinorUnits(tx.agreedAmount);
  if (transactionAmount === null || amountMinor > transactionAmount) {
    return { status: 'invalid' as const, reason: 'Payment amount exceeds the transaction amount.' };
  }
  if (input.milestoneId) {
    const [milestone] = await db.select().from(transactionMilestones)
      .where(and(
        eq(transactionMilestones.id, input.milestoneId),
        eq(transactionMilestones.commerceTransactionId, tx.id)
      )).limit(1);
    if (!milestone) {
      return { status: 'invalid' as const, reason: 'Milestone does not belong to this transaction.' };
    }
    const milestoneAmount = moneyToMinorUnits(milestone.amount);
    if (milestoneAmount === null || amountMinor > milestoneAmount) {
      return { status: 'invalid' as const, reason: 'Payment amount exceeds the milestone amount.' };
    }
  }

  const created = await provider.createIntent({
    amount: input.amount,
    currency,
    method: input.method
  });

  const [intent] = await db
    .insert(paymentIntents)
    .values({
      commerceTransactionId: tx.id,
      milestoneId: input.milestoneId ?? null,
      payerOrganizationId: input.organizationId,
      providerId,
      providerReference: created.providerReference,
      amount: input.amount,
      currency,
      method: input.method,
      status: created.status,
      createdByUserId: input.userId
    })
    .returning();

  return { status: 'ok' as const, intent };
}

export async function processSandboxWebhook<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    idempotencyKey: string;
    paymentIntentId: string;
    eventType: 'payment.succeeded' | 'payment.failed';
    signature: string;
  }
) {
  if (!sandboxPaymentConfirmEnabled()) {
    return {
      status: 'invalid' as const,
      reason:
        'Sandbox payment confirmation is disabled. Set BLINKERA_SANDBOX_AUTO_CONFIRM=true in non-production only.'
    };
  }

  // Sandbox signature: HMAC-less shared secret placeholder — reject empty / mismatched.
  if (input.signature !== 'sandbox-dev-signature') {
    return { status: 'invalid' as const, reason: 'Invalid webhook signature.' };
  }

  if (input.eventType !== 'payment.succeeded' && input.eventType !== 'payment.failed') {
    return { status: 'invalid' as const, reason: 'Unsupported sandbox event type.' };
  }
  if (!isPaymentUuid(input.paymentIntentId)) {
    return { status: 'not_found' as const };
  }

  let notification: Parameters<typeof createOrganizationNotifications>[1] | null = null;
  const result = await db.transaction(async (transaction) => {
    await lockPaymentScope(transaction, `sandbox-payment:${input.paymentIntentId}`);
    const [existing] = await transaction.select().from(paymentWebhookEvents)
      .where(and(
        eq(paymentWebhookEvents.providerId, 'sandbox'),
        eq(paymentWebhookEvents.idempotencyKey, input.idempotencyKey)
      )).for('update');
    if (existing?.processedAt) {
      return { status: 'duplicate' as const, event: existing };
    }

    const [intent] = await transaction.select().from(paymentIntents)
      .where(eq(paymentIntents.id, input.paymentIntentId)).for('no key update');
    if (!intent) {
      return { status: 'not_found' as const };
    }
    if (intent.providerId !== 'sandbox' || intent.platformInvoiceId) {
      return { status: 'invalid' as const, reason: 'Only sandbox payments can be confirmed in the sandbox.' };
    }
    if (existing && existing.paymentIntentId !== intent.id) {
      return { status: 'invalid' as const, reason: 'Sandbox event belongs to another payment.' };
    }

    const nextStatus: PaymentStatus = input.eventType === 'payment.succeeded' ? 'SUCCEEDED' : 'FAILED';
    if (!canTransitionPayment(intent.status as PaymentStatus, nextStatus)) {
      return { status: 'invalid' as const, reason: `Cannot move payment from ${intent.status} to ${nextStatus}.` };
    }

    let event = existing;
    if (!event) {
      [event] = await transaction.insert(paymentWebhookEvents).values({
        providerId: 'sandbox',
        idempotencyKey: input.idempotencyKey,
        paymentIntentId: intent.id,
        eventType: input.eventType,
        payloadJson: JSON.stringify(input)
      }).onConflictDoNothing().returning();
      if (!event) {
        // Roll back rather than apply a payment whose event was claimed concurrently.
        throw new Error('Sandbox webhook event is already being processed.');
      }
    }

    const [updated] = await transaction.update(paymentIntents)
      .set({
        status: nextStatus,
        confirmedAt: nextStatus === 'SUCCEEDED' ? new Date() : null,
        failureReason: nextStatus === 'FAILED' ? 'Sandbox reported failure' : null,
        updatedAt: new Date()
      })
      .where(and(eq(paymentIntents.id, intent.id), eq(paymentIntents.status, intent.status)))
      .returning();
    if (!updated) throw new Error('Sandbox payment state changed.');

    await transaction.update(paymentWebhookEvents)
      .set({ processedAt: new Date() })
      .where(eq(paymentWebhookEvents.id, event.id));

    if (nextStatus === 'SUCCEEDED' && intent.commerceTransactionId) {
      const [tx] = await transaction.select().from(commerceTransactions)
        .where(eq(commerceTransactions.id, intent.commerceTransactionId)).limit(1);
      if (tx) {
        await transaction.insert(financialLedgerEntries).values({
          agreementId: tx.agreementId,
          policyId: null,
          entryKind: 'payment_receipt',
          amount: intent.amount,
          currency: intent.currency,
          memo: `Sandbox payment ${intent.id} succeeded (not a bank settlement claim).`,
          createdByUserId: intent.createdByUserId
        });
        notification = {
          organizationId: tx.buyerOrganizationId,
          kind: 'payment_updated',
          title: 'Payment succeeded (sandbox)',
          body: `${intent.amount} ${intent.currency} — sandbox only`,
          href: `/transactions/${tx.id}`
        };
      }
    }
    return { status: 'ok' as const, intent: updated };
  });

  const pendingNotification = notification as Parameters<typeof createOrganizationNotifications>[1] | null;
  if (pendingNotification) {
    try {
      await createOrganizationNotifications(db, pendingNotification);
    } catch {
      logPaymentError('sandbox_payment_notification_failed', {
        paymentIntentId: input.paymentIntentId
      });
    }
  }
  return result;
}

export async function listPaymentIntentsForFinance<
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
    .from(paymentIntents)
    .orderBy(desc(paymentIntents.createdAt))
    .limit(input.limit ?? 100);

  return { status: 'ok' as const, rows };
}

type RefundRow = typeof refunds.$inferSelect;

function reservedRefundTotal(rows: RefundRow[], excludeId?: string): number | null {
  let total = 0;
  for (const row of rows) {
    if (row.id === excludeId || row.status === 'failed' || row.status === 'rejected') continue;
    const amount = moneyToMinorUnits(row.amount);
    if (amount === null || amount <= 0) return null;
    total += amount;
  }
  return total;
}

export async function requestRefund<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    paymentIntentId: string;
    amount: string;
    reason: string;
  }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'commerce:manage'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const normalized = normalizeMoneyAmount(input.amount);
  const amountMinor = normalized ? moneyToMinorUnits(normalized) : null;
  if (!normalized || amountMinor === null || amountMinor <= 0) {
    return { status: 'invalid' as const, reason: 'Refund amount must be a positive decimal amount.' };
  }
  if (!isPaymentUuid(input.paymentIntentId)) {
    return { status: 'invalid' as const, reason: 'Refunds require a SUCCEEDED payment.' };
  }

  return db.transaction(async (tx) => {
    const [intent] = await tx.select().from(paymentIntents)
      .where(eq(paymentIntents.id, input.paymentIntentId)).for('no key update');
    if (!intent || (intent.status !== 'SUCCEEDED' && intent.status !== 'PARTIALLY_REFUNDED')) {
      return { status: 'invalid' as const, reason: 'Refunds require a SUCCEEDED payment.' };
    }
    if (intent.providerId === 'sandbox' && !sandboxPaymentsEnabled()) {
      return { status: 'invalid' as const, reason: 'Sandbox refunds are disabled in production.' };
    }

    const existing = await tx.select().from(refunds).where(eq(refunds.paymentIntentId, intent.id));
    const reserved = reservedRefundTotal(existing);
    const paid = moneyToMinorUnits(intent.amount);
    if (reserved === null || paid === null || reserved + amountMinor > paid) {
      return { status: 'invalid' as const, reason: 'Refund amount exceeds the remaining refundable amount.' };
    }

    const [refund] = await tx.insert(refunds).values({
      paymentIntentId: intent.id,
      amount: minorUnitsToMoney(amountMinor),
      currency: intent.currency,
      status: 'requested',
      reason: input.reason.trim(),
      requestedByUserId: input.userId
    }).returning();

    return { status: 'ok' as const, refund };
  });
}

export async function approveRefundSandbox<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; refundId: string }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'commerce:manage'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }
  if (!sandboxPaymentsEnabled()) {
    return { status: 'invalid' as const, reason: 'Sandbox refunds are disabled in production.' };
  }
  if (!isPaymentUuid(input.refundId)) {
    return { status: 'invalid' as const };
  }

  return db.transaction(async (tx) => {
    const [initial] = await tx.select().from(refunds)
      .where(eq(refunds.id, input.refundId)).limit(1);
    if (!initial) return { status: 'invalid' as const };

    const [intent] = await tx.select().from(paymentIntents)
      .where(eq(paymentIntents.id, initial.paymentIntentId)).for('no key update');
    if (!intent) return { status: 'invalid' as const };
    if (intent.providerId !== 'sandbox' || intent.platformInvoiceId) {
      return {
        status: 'invalid' as const,
        reason: 'Sandbox refund approval is restricted to sandbox payments.'
      };
    }

    const [refund] = await tx.select().from(refunds)
      .where(eq(refunds.id, input.refundId)).for('no key update');
    if (!refund || refund.status !== 'requested') {
      return { status: 'invalid' as const };
    }
    if (intent.status !== 'SUCCEEDED' && intent.status !== 'PARTIALLY_REFUNDED') {
      return { status: 'invalid' as const, reason: 'Refunds require a SUCCEEDED payment.' };
    }

    const all = await tx.select().from(refunds).where(eq(refunds.paymentIntentId, intent.id));
    const amount = moneyToMinorUnits(refund.amount);
    const paid = moneyToMinorUnits(intent.amount);
    const completed = reservedRefundTotal(
      all.filter((row) => ['approved', 'processing', 'succeeded'].includes(row.status)),
      refund.id
    );
    if (
      amount === null || amount <= 0 || paid === null || completed === null
      || refund.currency.toUpperCase() !== intent.currency.toUpperCase()
      || completed + amount > paid
    ) {
      return { status: 'invalid' as const, reason: 'Refund amount exceeds the remaining refundable amount.' };
    }

    const now = new Date();
    const [updated] = await tx.update(refunds)
      .set({
        status: 'succeeded',
        approvedByUserId: input.userId,
        providerReference: `sandbox_refund_${crypto.randomUUID()}`,
        updatedAt: now
      })
      .where(and(eq(refunds.id, refund.id), eq(refunds.status, 'requested')))
      .returning();
    if (!updated) throw new Error('Refund state changed during approval.');

    const [payment] = await tx.update(paymentIntents)
      .set({
        status: completed + amount === paid ? 'REFUNDED' : 'PARTIALLY_REFUNDED',
        updatedAt: now
      })
      .where(and(eq(paymentIntents.id, intent.id), eq(paymentIntents.status, intent.status)))
      .returning({ id: paymentIntents.id });
    if (!payment) throw new Error('Payment state changed during refund approval.');

    return { status: 'ok' as const, refund: updated };
  });
}
