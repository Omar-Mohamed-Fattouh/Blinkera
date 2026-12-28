import { and, desc, eq, inArray } from 'drizzle-orm';
import { resolveStripeOperationalMode } from '@blinkera/config/env';
import { moneyToMinorUnits } from '@blinkera/domain/commerce';
import { paymentIntents, platformInvoices } from './schema';
import {
  createStripeCheckoutSession,
  expireStripeCheckoutSession,
  retrieveStripeCheckoutSession
} from './stripe-adapter';
import {
  CREATION_LEASE_MS,
  lockPaymentScope,
  readStripeCreation,
  withStripeCreation,
  type AnyPaymentDb
} from './payment-locks';

type Intent = typeof paymentIntents.$inferSelect;
type Invoice = typeof platformInvoices.$inferSelect;

const inProgress = 'A checkout for this invoice is already being prepared or processed. Please try again shortly.';

function checkoutMetadata(intent: Intent, invoice: Invoice): Record<string, string> {
  return {
    blinkera_payment_intent_id: intent.id,
    blinkera_invoice_id: invoice.id,
    blinkera_public_reference: intent.publicReference ?? '',
    blinkera_purpose: invoice.purpose,
    blinkera_organization_id: invoice.organizationId
  };
}

/** Create or recover the Stripe session for a previously reserved checkout attempt. */
export async function completeCheckoutCreation(
  db: AnyPaymentDb,
  intent: Intent,
  invoice: Invoice,
  retrying = false
): Promise<
  | { status: 'ok'; checkoutUrl: string; payment: Intent }
  | { status: 'invalid'; reason: string }
> {
  const creation = readStripeCreation(intent.pricingSnapshotJson);
  const amountMinor = moneyToMinorUnits(invoice.total);
  const mode = resolveStripeOperationalMode();
  if (!creation?.successUrl || !creation.cancelUrl || amountMinor === null || amountMinor <= 0) {
    return { status: 'invalid', reason: 'Checkout details are invalid.' };
  }
  if (creation.mode !== mode) {
    return { status: 'invalid', reason: 'An existing checkout requires manual review.' };
  }

  const checkout = await createStripeCheckoutSession({
    amountMinor,
    currency: invoice.currency,
    description: invoice.description,
    customerEmail: creation.customerEmail,
    successUrl: creation.successUrl,
    cancelUrl: creation.cancelUrl,
    clientReferenceId: intent.id,
    idempotencyKey: `blinkera-checkout-${intent.id}`,
    metadata: checkoutMetadata(intent, invoice)
  });

  const scope = intent.projectId && intent.purpose === 'BUYER_SERVICE_FEE'
    ? `platform-payment:project:${intent.projectId}`
    : `platform-payment:invoice:${invoice.id}`;

  return db.transaction(async (tx) => {
    await lockPaymentScope(tx, scope);
    const [currentInvoice] = await tx.select().from(platformInvoices)
      .where(eq(platformInvoices.id, invoice.id)).for('no key update');
    const [current] = await tx.select().from(paymentIntents)
      .where(eq(paymentIntents.id, intent.id)).for('no key update');
    if (!current || !currentInvoice) throw new Error('Checkout payment could not be found.');

    if ('error' in checkout) {
      if (!current.checkoutSessionId && current.status === 'CREATED') {
        const ambiguous = Boolean(checkout.ambiguous || retrying);
        await tx.update(paymentIntents).set({
          status: ambiguous ? 'CREATED' : 'FAILED',
          failureReason: checkout.error.slice(0, 500),
          updatedAt: new Date()
        }).where(and(eq(paymentIntents.id, current.id), eq(paymentIntents.status, current.status)));
      }
      return { status: 'invalid' as const, reason: checkout.error };
    }

    if (current.checkoutSessionId && current.checkoutSessionId !== checkout.sessionId) {
      throw new Error('Stripe Checkout Session does not match the stored payment.');
    }
    const [updated] = await tx.update(paymentIntents).set({
      checkoutSessionId: checkout.sessionId,
      providerReference: current.providerReference?.startsWith('pi_')
        ? current.providerReference
        : checkout.sessionId,
      status: current.status === 'CREATED' ? 'PENDING' : current.status,
      failureReason: current.status === 'CREATED' ? null : current.failureReason,
      updatedAt: new Date()
    }).where(and(eq(paymentIntents.id, current.id), eq(paymentIntents.status, current.status)))
      .returning();
    if (!updated) throw new Error('Checkout payment state changed.');

    if (
      currentInvoice.status !== 'issued'
      || ['SUCCEEDED', 'CANCELLED', 'EXPIRED', 'REFUNDED', 'PARTIALLY_REFUNDED', 'DISPUTED']
        .includes(updated.status)
    ) {
      return { status: 'invalid' as const, reason: 'This invoice is not awaiting payment.' };
    }
    return { status: 'ok' as const, checkoutUrl: checkout.url, payment: updated };
  });
}

function stateVersion(invoice: Invoice | undefined, intents: Intent[]): string {
  return JSON.stringify({
    invoice: invoice ? [invoice.id, invoice.status, invoice.total, invoice.currency] : null,
    intents: intents.map((intent) => [
      intent.id, intent.status, intent.checkoutSessionId, intent.providerReference, intent.updatedAt
    ])
  });
}

/** Reuse one payable Checkout Session per existing provider invoice. */
export async function checkoutExistingPlatformInvoice(
  db: AnyPaymentDb,
  input: {
    invoiceId: string;
    organizationId: string;
    userId: string;
    locale: string;
    appUrl: string;
  }
): Promise<
  | { status: 'ok'; checkoutUrl: string }
  | { status: 'conflict'; reason: string }
> {
  const mode = resolveStripeOperationalMode();
  if (mode === 'disabled') {
    return { status: 'conflict', reason: 'Online payment is not configured. The invoice remains unpaid.' };
  }
  const scope = `platform-payment:invoice:${input.invoiceId}`;

  const load = async (tx: AnyPaymentDb) => {
    const [invoice] = await tx.select().from(platformInvoices)
      .where(and(
        eq(platformInvoices.id, input.invoiceId),
        eq(platformInvoices.organizationId, input.organizationId)
      )).limit(1);
    const intents: Intent[] = await tx.select().from(paymentIntents)
      .where(eq(paymentIntents.platformInvoiceId, input.invoiceId))
      .orderBy(desc(paymentIntents.createdAt), desc(paymentIntents.id));
    return { invoice: invoice as Invoice | undefined, intents };
  };

  const state = await db.transaction(async (tx) => {
    await lockPaymentScope(tx, scope);
    return load(tx);
  });
  const invoice = state.invoice;
  if (!invoice || invoice.status !== 'issued') {
    return { status: 'conflict', reason: 'This invoice is not awaiting payment.' };
  }
  if (state.intents.some((intent) =>
    ['SUCCEEDED', 'PARTIALLY_REFUNDED', 'REFUNDED', 'DISPUTED'].includes(intent.status)
  )) {
    return { status: 'conflict', reason: 'This invoice already has a recorded payment.' };
  }

  let reuse: { intent: Intent; url: string } | null = null;
  let recover: Intent | null = null;
  const close: string[] = [];

  try {
    for (const intent of state.intents) {
      if (intent.status === 'CANCELLED' || intent.status === 'EXPIRED') {
        // Historical superseded sessions may have been closed only locally.
        if (!intent.checkoutSessionId || intent.failureReason !== 'Superseded checkout') continue;
      }

      if (!intent.checkoutSessionId) {
        if (intent.status === 'CREATED') {
          if (
            !intent.failureReason
            && Date.now() - intent.updatedAt.getTime() < CREATION_LEASE_MS
          ) {
            return { status: 'conflict', reason: inProgress };
          }
          if (recover) {
            return { status: 'conflict', reason: 'An existing checkout requires manual review.' };
          }
          recover = intent;
        }
        continue;
      }

      const session = await retrieveStripeCheckoutSession(intent.checkoutSessionId);
      if (!session) throw new Error('Stripe is not configured.');
      const creation = readStripeCreation(intent.pricingSnapshotJson);
      const expectedAmount = moneyToMinorUnits(invoice.total);
      const amount = session.currency_conversion?.amount_total ?? session.amount_total;
      const currency = session.currency_conversion?.source_currency ?? session.currency;
      if (
        session.id !== intent.checkoutSessionId
        || session.livemode !== (mode === 'live')
        || (creation && creation.mode !== mode)
        || amount !== expectedAmount
        || currency?.toUpperCase() !== invoice.currency.toUpperCase()
      ) {
        return { status: 'conflict', reason: 'An existing checkout requires manual review.' };
      }

      if (session.payment_status === 'paid') {
        return {
          status: 'conflict',
          reason: 'This invoice has been paid. Please wait for payment confirmation.'
        };
      }
      if (session.status === 'complete') {
        // An asynchronous payment failure ends that Checkout Session.
        if (intent.status === 'FAILED') {
          close.push(intent.id);
          continue;
        }
        return {
          status: 'conflict',
          reason: 'This invoice payment is processing. Please wait for payment confirmation.'
        };
      }
      if (session.status === 'expired') {
        close.push(intent.id);
        continue;
      }
      if (session.status !== 'open') {
        return { status: 'conflict', reason: inProgress };
      }

      const sameLocale = !creation?.successUrl
        || creation.successUrl.startsWith(`${input.appUrl}/${input.locale}/`);
      if (
        !reuse && !recover && session.url && sameLocale
        && intent.status !== 'CANCELLED' && intent.status !== 'EXPIRED'
      ) {
        reuse = { intent, url: session.url };
        continue;
      }

      const expired = await expireStripeCheckoutSession(session.id);
      if (expired.payment_status === 'paid' || expired.status === 'complete') {
        return {
          status: 'conflict',
          reason: 'This invoice payment is processing. Please wait for payment confirmation.'
        };
      }
      if (expired.status !== 'expired') {
        return { status: 'conflict', reason: inProgress };
      }
      close.push(intent.id);
    }
  } catch {
    console.error('[platform-billing] checkout_preparation_failed', { invoiceId: invoice.id });
    return {
      status: 'conflict',
      reason: 'Unable to verify the existing checkout with Stripe. Please try again.'
    };
  }

  if (reuse && recover) return { status: 'conflict', reason: inProgress };
  const selectedReuse = reuse as { intent: Intent; url: string } | null;
  const selectedRecover = recover as Intent | null;

  const reserved = await db.transaction(async (tx) => {
    await lockPaymentScope(tx, scope);
    await tx.select({ id: platformInvoices.id }).from(platformInvoices)
      .where(eq(platformInvoices.id, invoice.id)).for('no key update');
    const current = await load(tx);
    if (
      !current.invoice
      || current.invoice.status !== 'issued'
      || stateVersion(current.invoice, current.intents) !== stateVersion(invoice, state.intents)
    ) {
      return { kind: 'conflict' as const };
    }

    const now = new Date();
    if (close.length) {
      await tx.update(paymentIntents).set({
        status: 'EXPIRED',
        failureReason: 'Stripe Checkout Session expired or ended',
        updatedAt: now
      }).where(and(
        inArray(paymentIntents.id, close),
        inArray(paymentIntents.status, ['CREATED', 'PENDING', 'REQUIRES_ACTION', 'FAILED', 'CANCELLED'])
      ));
    }

    if (selectedReuse) return { kind: 'reuse' as const };

    if (selectedRecover) {
      const [intent] = await tx.update(paymentIntents)
        .set({ failureReason: null, updatedAt: now })
        .where(and(eq(paymentIntents.id, selectedRecover.id), eq(paymentIntents.status, 'CREATED')))
        .returning();
      if (!intent) throw new Error('Checkout payment state changed.');
      return { kind: 'create' as const, intent, retrying: true };
    }

    const reference = `BLP-${crypto.randomUUID().slice(0, 18).toUpperCase()}`;
    const [intent] = await tx.insert(paymentIntents).values({
      platformInvoiceId: invoice.id,
      payerOrganizationId: input.organizationId,
      purpose: invoice.purpose,
      publicReference: reference,
      providerId: 'stripe',
      amount: invoice.total,
      currency: invoice.currency,
      method: 'stripe_checkout',
      status: 'CREATED',
      pricingSnapshotJson: withStripeCreation(invoice.pricingSnapshotJson, {
        mode,
        successUrl: `${input.appUrl}/${input.locale}/billing/success?ref=${encodeURIComponent(reference)}&session_id={CHECKOUT_SESSION_ID}`,
        cancelUrl: `${input.appUrl}/${input.locale}/billing/cancel?ref=${encodeURIComponent(reference)}`
      }),
      createdByUserId: input.userId
    }).returning();
    if (!intent) throw new Error('Checkout payment could not be created.');
    return { kind: 'create' as const, intent, retrying: false };
  });

  if (reserved.kind === 'conflict') return { status: 'conflict', reason: inProgress };
  if (reserved.kind === 'reuse') return { status: 'ok', checkoutUrl: selectedReuse!.url };

  // Legacy unbound attempts did not store their original request. Reconstruct the same URLs.
  let intent = reserved.intent;
  if (!readStripeCreation(intent.pricingSnapshotJson)) {
    const reference = intent.publicReference ?? '';
    const snapshot = withStripeCreation(intent.pricingSnapshotJson ?? invoice.pricingSnapshotJson, {
      mode,
      successUrl: `${input.appUrl}/${input.locale}/billing/success?ref=${encodeURIComponent(reference)}&session_id={CHECKOUT_SESSION_ID}`,
      cancelUrl: `${input.appUrl}/${input.locale}/billing/cancel?ref=${encodeURIComponent(reference)}`
    });
    intent = { ...intent, pricingSnapshotJson: snapshot };
  }

  const result = await completeCheckoutCreation(db, intent, invoice, reserved.retrying);
  if (result.status !== 'ok') {
    return {
      status: 'conflict',
      reason: 'The payment checkout could not be created. The invoice remains unpaid.'
    };
  }
  return { status: 'ok', checkoutUrl: result.checkoutUrl };
}
