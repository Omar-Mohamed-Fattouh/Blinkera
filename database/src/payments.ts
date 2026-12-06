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
import { getStripeProviderPort } from './stripe-adapter';
import { authorizeOrganizationAction, authorizePlatformAction } from './access';
import { createOrganizationNotifications } from './notifications';
import {
  commerceTransactions,
  financialLedgerEntries,
  paymentIntents,
  paymentWebhookEvents,
  refunds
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

export function getEnabledPaymentProviders(): PaymentProviderPort[] {
  const stripe = getStripeProviderPort();
  const providers: PaymentProviderPort[] = [
    {
      id: 'sandbox',
      capabilities: sandboxCapabilities,
      async createIntent(input: { amount: string; currency: string; method: string }) {
        if (!(sandboxCapabilities.methods as readonly string[]).includes(input.method)) {
          throw new Error('Sandbox method not enabled.');
        }
        return {
          providerReference: `sandbox_${crypto.randomUUID()}`,
          status: 'PENDING' as const
        };
      },
      async confirmSandbox() {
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

  const created = await provider.createIntent({
    amount: input.amount,
    currency: input.currency,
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
      currency: input.currency,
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

  const [existing] = await db
    .select()
    .from(paymentWebhookEvents)
    .where(and(
      eq(paymentWebhookEvents.providerId, 'sandbox'),
      eq(paymentWebhookEvents.idempotencyKey, input.idempotencyKey)
    ))
    .limit(1);
  if (existing?.processedAt) {
    return { status: 'duplicate' as const, event: existing };
  }

  const [intent] = await db
    .select()
    .from(paymentIntents)
    .where(eq(paymentIntents.id, input.paymentIntentId))
    .limit(1);
  if (!intent) {
    return { status: 'not_found' as const };
  }

  const [event] = await db
    .insert(paymentWebhookEvents)
    .values({
      providerId: 'sandbox',
      idempotencyKey: input.idempotencyKey,
      paymentIntentId: intent.id,
      eventType: input.eventType,
      payloadJson: JSON.stringify(input)
    })
    .onConflictDoNothing()
    .returning();

  const nextStatus: PaymentStatus = input.eventType === 'payment.succeeded' ? 'SUCCEEDED' : 'FAILED';
  if (!canTransitionPayment(intent.status as PaymentStatus, nextStatus)) {
    return { status: 'invalid' as const, reason: `Cannot move payment from ${intent.status} to ${nextStatus}.` };
  }

  const [updated] = await db
    .update(paymentIntents)
    .set({
      status: nextStatus,
      confirmedAt: nextStatus === 'SUCCEEDED' ? new Date() : null,
      failureReason: nextStatus === 'FAILED' ? 'Sandbox reported failure' : null,
      updatedAt: new Date()
    })
    .where(eq(paymentIntents.id, intent.id))
    .returning();

  if (event) {
    await db
      .update(paymentWebhookEvents)
      .set({ processedAt: new Date() })
      .where(eq(paymentWebhookEvents.id, event.id));
  }

  if (nextStatus === 'SUCCEEDED' && intent.commerceTransactionId) {
    const [tx] = await db
      .select()
      .from(commerceTransactions)
      .where(eq(commerceTransactions.id, intent.commerceTransactionId))
      .limit(1);
    if (tx) {
      await db.insert(financialLedgerEntries).values({
        agreementId: tx.agreementId,
        policyId: null,
        entryKind: 'payment_receipt',
        amount: intent.amount,
        currency: intent.currency,
        memo: `Sandbox payment ${intent.id} succeeded (not a bank settlement claim).`,
        createdByUserId: intent.createdByUserId
      });
      await createOrganizationNotifications(db, {
        organizationId: tx.buyerOrganizationId,
        kind: 'payment_updated',
        title: 'Payment succeeded (sandbox)',
        body: `${intent.amount} ${intent.currency} — sandbox only`,
        href: `/transactions/${tx.id}`
      });
    }
  }

  return { status: 'ok' as const, intent: updated };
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

  const [intent] = await db
    .select()
    .from(paymentIntents)
    .where(eq(paymentIntents.id, input.paymentIntentId))
    .limit(1);
  if (!intent || intent.status !== 'SUCCEEDED') {
    return { status: 'invalid' as const, reason: 'Refunds require a SUCCEEDED payment.' };
  }

  const [refund] = await db
    .insert(refunds)
    .values({
      paymentIntentId: intent.id,
      amount: input.amount,
      currency: intent.currency,
      status: 'requested',
      reason: input.reason.trim(),
      requestedByUserId: input.userId
    })
    .returning();

  return { status: 'ok' as const, refund };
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

  const [refund] = await db
    .select()
    .from(refunds)
    .where(eq(refunds.id, input.refundId))
    .limit(1);
  if (!refund || refund.status !== 'requested') {
    return { status: 'invalid' as const };
  }

  const [updated] = await db
    .update(refunds)
    .set({
      status: 'succeeded',
      approvedByUserId: input.userId,
      providerReference: `sandbox_refund_${crypto.randomUUID()}`,
      updatedAt: new Date()
    })
    .where(eq(refunds.id, refund.id))
    .returning();

  await db
    .update(paymentIntents)
    .set({ status: 'REFUNDED', updatedAt: new Date() })
    .where(eq(paymentIntents.id, refund.paymentIntentId));

  return { status: 'ok' as const, refund: updated };
}
