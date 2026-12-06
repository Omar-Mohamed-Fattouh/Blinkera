import { and, desc, eq } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { readStripeEnvironment, resolveStripeOperationalMode } from '@blinkera/config/env';
import { canTransitionPayment, type PlatformPaymentPurpose } from '@blinkera/domain/payments';
import {
  quotePlatformPrice,
  type PlatformPricingMethod
} from '@blinkera/domain/platform-pricing';
import { authorizeOrganizationAction, authorizePlatformAction } from './access';
import { createOrganizationNotifications } from './notifications';
import {
  paymentIntents,
  paymentWebhookEvents,
  platformInvoiceLines,
  platformInvoices,
  platformPricingRules
} from './schema';
import {
  constructStripeWebhookEvent,
  createStripeCheckoutSession,
  retrieveStripeCheckoutSession
} from './stripe-adapter';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

function publicPaymentReference(): string {
  const stamp = Date.now().toString(36).toUpperCase();
  const rand = crypto.randomUUID().slice(0, 6).toUpperCase();
  return `BLP-${stamp}-${rand}`;
}

function invoiceNumber(): string {
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomUUID().slice(0, 6).toUpperCase();
  return `INV-${stamp}-${rand}`;
}

export async function listActivePlatformPricingRules<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(db: Database<TQueryResult, TFullSchema, TSchema>, purpose?: PlatformPaymentPurpose) {
  const rows = await db
    .select()
    .from(platformPricingRules)
    .where(
      purpose
        ? and(eq(platformPricingRules.active, true), eq(platformPricingRules.purpose, purpose))
        : eq(platformPricingRules.active, true)
    )
    .orderBy(desc(platformPricingRules.version));
  return rows;
}

export async function createPlatformFeeCheckout<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    organizationId: string;
    purpose: PlatformPaymentPurpose;
    pricingRuleId?: string;
    referenceAmount?: string | null;
    customerEmail?: string | null;
    locale: string;
    successPath?: string;
    cancelPath?: string;
  }
) {
  const mode = resolveStripeOperationalMode();
  if (mode === 'disabled') {
    return {
      status: 'invalid' as const,
      reason: 'Stripe Test Mode is not configured. Add STRIPE_SECRET_KEY=sk_test_… locally.'
    };
  }

  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'finance:self:read'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  let rule;
  if (input.pricingRuleId) {
    const [found] = await db
      .select()
      .from(platformPricingRules)
      .where(eq(platformPricingRules.id, input.pricingRuleId))
      .limit(1);
    rule = found;
  } else {
    const [found] = await db
      .select()
      .from(platformPricingRules)
      .where(
        and(
          eq(platformPricingRules.active, true),
          eq(platformPricingRules.purpose, input.purpose)
        )
      )
      .orderBy(desc(platformPricingRules.version))
      .limit(1);
    rule = found;
  }

  if (!rule || !rule.active) {
    return { status: 'invalid' as const, reason: 'No active platform pricing rule for this purpose.' };
  }

  const quote = quotePlatformPrice({
    purpose: input.purpose,
    method: rule.method as PlatformPricingMethod,
    currency: rule.currency,
    fixedAmount: rule.fixedAmount,
    percentageRate: rule.percentageRate,
    minimumFee: rule.minimumFee,
    maximumFee: rule.maximumFee,
    referenceAmount: input.referenceAmount
  });
  if ('error' in quote) {
    return { status: 'invalid' as const, reason: quote.error };
  }

  const env = readStripeEnvironment();
  const appUrl = (env.BLINKERA_PUBLIC_APP_URL ?? 'http://localhost:3000').replace(/\/$/, '');
  const successPath = input.successPath ?? `/${input.locale}/billing/success`;
  const cancelPath = input.cancelPath ?? `/${input.locale}/billing/cancel`;

  const invoiceNo = invoiceNumber();
  const [invoice] = await db
    .insert(platformInvoices)
    .values({
      invoiceNumber: invoiceNo,
      organizationId: input.organizationId,
      payerUserId: input.userId,
      purpose: input.purpose,
      status: 'issued',
      currency: quote.currency,
      subtotal: quote.amount,
      taxTotal: '0.00',
      total: quote.amount,
      pricingRuleId: rule.id,
      pricingSnapshotJson: JSON.stringify(quote.snapshot),
      description: rule.description || `Blinkera platform fee (${input.purpose})`,
      issuedAt: new Date(),
      dueAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    })
    .returning();

  await db.insert(platformInvoiceLines).values({
    invoiceId: invoice.id,
    description: invoice.description,
    quantity: 1,
    unitAmount: quote.amount,
    lineTotal: quote.amount
  });

  const reference = publicPaymentReference();
  const [intent] = await db
    .insert(paymentIntents)
    .values({
      platformInvoiceId: invoice.id,
      payerOrganizationId: input.organizationId,
      purpose: input.purpose,
      publicReference: reference,
      providerId: 'stripe',
      amount: quote.amount,
      currency: quote.currency,
      method: 'stripe_checkout',
      status: 'CREATED',
      pricingSnapshotJson: JSON.stringify(quote.snapshot),
      createdByUserId: input.userId
    })
    .returning();

  const checkout = await createStripeCheckoutSession({
    amountMinor: quote.amountMinor,
    currency: quote.currency,
    description: invoice.description,
    customerEmail: input.customerEmail,
    successUrl: `${appUrl}${successPath}?ref=${encodeURIComponent(reference)}&session_id={CHECKOUT_SESSION_ID}`,
    cancelUrl: `${appUrl}${cancelPath}?ref=${encodeURIComponent(reference)}`,
    clientReferenceId: intent.id,
    metadata: {
      blinkera_payment_intent_id: intent.id,
      blinkera_invoice_id: invoice.id,
      blinkera_public_reference: reference,
      blinkera_purpose: input.purpose,
      blinkera_organization_id: input.organizationId
    }
  });

  if ('error' in checkout) {
    await db
      .update(paymentIntents)
      .set({ status: 'FAILED', failureReason: checkout.error, updatedAt: new Date() })
      .where(eq(paymentIntents.id, intent.id));
    return { status: 'invalid' as const, reason: checkout.error };
  }

  const [updated] = await db
    .update(paymentIntents)
    .set({
      checkoutSessionId: checkout.sessionId,
      providerReference: checkout.sessionId,
      status: 'PENDING',
      updatedAt: new Date()
    })
    .where(eq(paymentIntents.id, intent.id))
    .returning();

  return {
    status: 'ok' as const,
    checkoutUrl: checkout.url,
    payment: updated,
    invoice,
    quote
  };
}

export async function listPlatformInvoicesForOrganization<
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
    .from(platformInvoices)
    .where(eq(platformInvoices.organizationId, input.organizationId))
    .orderBy(desc(platformInvoices.createdAt));
  return { status: 'ok' as const, rows };
}

export async function listPlatformPaymentsForOrganization<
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
    .from(paymentIntents)
    .where(
      and(
        eq(paymentIntents.payerOrganizationId, input.organizationId),
        eq(paymentIntents.providerId, 'stripe')
      )
    )
    .orderBy(desc(paymentIntents.createdAt));
  return { status: 'ok' as const, rows };
}

export async function getFinanceStripeOverview<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(db: Database<TQueryResult, TFullSchema, TSchema>, input: { userId: string }) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'commerce:read'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const payments = await db
    .select()
    .from(paymentIntents)
    .where(eq(paymentIntents.providerId, 'stripe'))
    .orderBy(desc(paymentIntents.createdAt))
    .limit(100);
  const invoices = await db
    .select()
    .from(platformInvoices)
    .orderBy(desc(platformInvoices.createdAt))
    .limit(100);
  const rules = await listActivePlatformPricingRules(db);

  const succeeded = payments.filter((row) => row.status === 'SUCCEEDED');
  const failed = payments.filter((row) => row.status === 'FAILED');
  const pending = payments.filter((row) => row.status === 'PENDING' || row.status === 'PROCESSING');

  return {
    status: 'ok' as const,
    mode: resolveStripeOperationalMode(),
    readiness: readStripeEnvironment().BLINKERA_STRIPE_LIVE_READINESS,
    counts: {
      succeeded: succeeded.length,
      failed: failed.length,
      pending: pending.length,
      invoices: invoices.length
    },
    payments,
    invoices,
    rules
  };
}

async function markPlatformPaymentSucceeded<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  intentId: string,
  providerPaymentRef: string | null
) {
  const [intent] = await db
    .select()
    .from(paymentIntents)
    .where(eq(paymentIntents.id, intentId))
    .limit(1);
  if (!intent) {
    return { status: 'not_found' as const };
  }
  if (intent.status === 'SUCCEEDED') {
    return { status: 'ok' as const, intent, duplicate: true };
  }
  if (!canTransitionPayment(intent.status as never, 'SUCCEEDED')) {
    return { status: 'invalid' as const, reason: `Cannot transition ${intent.status} → SUCCEEDED` };
  }

  const [updated] = await db
    .update(paymentIntents)
    .set({
      status: 'SUCCEEDED',
      providerReference: providerPaymentRef ?? intent.providerReference,
      confirmedAt: new Date(),
      updatedAt: new Date()
    })
    .where(eq(paymentIntents.id, intent.id))
    .returning();

  if (intent.platformInvoiceId) {
    await db
      .update(platformInvoices)
      .set({ status: 'paid', paidAt: new Date(), updatedAt: new Date() })
      .where(eq(platformInvoices.id, intent.platformInvoiceId));
  }

  // Platform fee receipts are authoritative on payment_intents + platform_invoices.
  // Agreement-scoped financial_ledger_entries remain for deal commission records only.

  await createOrganizationNotifications(db, {
    organizationId: intent.payerOrganizationId,
    kind: 'payment_updated',
    title: 'Platform payment received',
    body: `Blinkera received your platform fee (${intent.amount} ${intent.currency}). This is not a project budget payment.`,
    href: '/billing'
  }).catch(() => undefined);

  return { status: 'ok' as const, intent: updated, duplicate: false };
}

export async function processStripeWebhookEvent<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { rawBody: string | Buffer; signature: string }
) {
  const eventOrError = constructStripeWebhookEvent(input.rawBody, input.signature);
  if ('error' in eventOrError) {
    return { status: 'invalid' as const, reason: eventOrError.error };
  }
  const event = eventOrError;

  const [existing] = await db
    .select()
    .from(paymentWebhookEvents)
    .where(
      and(
        eq(paymentWebhookEvents.providerId, 'stripe'),
        eq(paymentWebhookEvents.idempotencyKey, event.id)
      )
    )
    .limit(1);
  if (existing?.processedAt) {
    return { status: 'duplicate' as const, eventId: event.id };
  }

  const [logged] = await db
    .insert(paymentWebhookEvents)
    .values({
      providerId: 'stripe',
      idempotencyKey: event.id,
      eventType: event.type,
      payloadJson: JSON.stringify({
        id: event.id,
        type: event.type,
        created: event.created
      })
    })
    .onConflictDoNothing()
    .returning();

  // Race: another worker may have inserted first.
  if (!logged) {
    return { status: 'duplicate' as const, eventId: event.id };
  }

  let paymentIntentId: string | null = null;
  let outcome: string = 'ignored';

  if (
    event.type === 'checkout.session.completed'
    || event.type === 'checkout.session.async_payment_succeeded'
  ) {
    const session = event.data.object as {
      id: string;
      payment_status?: string;
      payment_intent?: string | null;
      metadata?: Record<string, string>;
      client_reference_id?: string | null;
    };

    // Do not fulfill unpaid async sessions on completed alone when payment_status is unpaid.
    if (event.type === 'checkout.session.completed' && session.payment_status === 'unpaid') {
      outcome = 'awaiting_async_payment';
    } else {
      const intentId =
        session.metadata?.blinkera_payment_intent_id
        ?? session.client_reference_id
        ?? null;
      if (intentId) {
        paymentIntentId = intentId;
        const latest = await retrieveStripeCheckoutSession(session.id);
        const paid =
          latest?.payment_status === 'paid'
          || session.payment_status === 'paid'
          || event.type === 'checkout.session.async_payment_succeeded';
        if (paid) {
          const result = await markPlatformPaymentSucceeded(
            db,
            intentId,
            typeof session.payment_intent === 'string' ? session.payment_intent : null
          );
          outcome = result.status === 'ok' ? (result.duplicate ? 'already_succeeded' : 'succeeded') : result.status;
        } else {
          outcome = 'not_paid_yet';
        }
      }
    }
  } else if (event.type === 'checkout.session.async_payment_failed') {
    const session = event.data.object as {
      metadata?: Record<string, string>;
      client_reference_id?: string | null;
    };
    const intentId = session.metadata?.blinkera_payment_intent_id ?? session.client_reference_id;
    if (intentId) {
      paymentIntentId = intentId;
      await db
        .update(paymentIntents)
        .set({
          status: 'FAILED',
          failureReason: 'Stripe async payment failed',
          updatedAt: new Date()
        })
        .where(eq(paymentIntents.id, intentId));
      outcome = 'failed';
    }
  }

  await db
    .update(paymentWebhookEvents)
    .set({
      paymentIntentId,
      processedAt: new Date(),
      payloadJson: JSON.stringify({
        id: event.id,
        type: event.type,
        created: event.created,
        outcome
      })
    })
    .where(eq(paymentWebhookEvents.id, logged.id));

  return { status: 'ok' as const, eventId: event.id, outcome };
}
