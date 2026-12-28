import Stripe from 'stripe';
import {
  readStripeEnvironment,
  resolveStripeOperationalMode,
  stripeTestModeConfigured
} from '@blinkera/config/env';
import { stripeCapabilities, type PaymentStatus } from '@blinkera/domain/payments';

let stripeClient: Stripe | null = null;

export function getStripeClient(
  environment: Readonly<Record<string, string | undefined>> = process.env
): Stripe | null {
  const mode = resolveStripeOperationalMode(environment);
  if (mode === 'disabled') {
    return null;
  }
  const env = readStripeEnvironment(environment);
  const key = env.STRIPE_SECRET_KEY?.trim();
  if (!key) {
    return null;
  }
  if (!stripeClient || (stripeClient as unknown as { __key?: string }).__key !== key) {
    stripeClient = new Stripe(key, {
      apiVersion: '2026-11-18.endive',
      typescript: true
    });
    (stripeClient as unknown as { __key?: string }).__key = key;
  }
  return stripeClient;
}

export function getStripeProviderPort(environment: Readonly<Record<string, string | undefined>> = process.env) {
  const configured = stripeTestModeConfigured(environment) || resolveStripeOperationalMode(environment) === 'live';
  return {
    id: 'stripe' as const,
    capabilities: stripeCapabilities(configured),
    async createIntent(input: { amount: string; currency: string; method: string }) {
      if (!configured) {
        throw new Error('Stripe is not_configured.');
      }
      if (input.method !== 'stripe_checkout' && input.method !== 'stripe_payment_element') {
        throw new Error('Only stripe_checkout or stripe_payment_element are enabled for platform fees.');
      }
      // Checkout Session / PaymentIntent are created in platform-billing.
      return {
        providerReference: `stripe_pending_${crypto.randomUUID()}`,
        status: 'CREATED' as PaymentStatus
      };
    }
  };
}

type StripeCreateError = { error: string; ambiguous?: boolean };

function creationError(error: unknown, fallback: string): StripeCreateError {
  const message = error instanceof Error ? error.message : fallback;
  const details = error as { type?: string; statusCode?: number } | null;
  const status = details?.statusCode;
  // Only a definite client-side rejection proves that Stripe did not create the object.
  const definite =
    typeof status === 'number'
    && [400, 401, 403, 404].includes(status)
    && details?.type !== 'StripeIdempotencyError';
  return { error: message, ambiguous: !definite };
}

function invalidAmount(amountMinor: number): boolean {
  return !Number.isSafeInteger(amountMinor) || amountMinor <= 0;
}

export async function createStripeCheckoutSession(input: {
  amountMinor: number;
  currency: string;
  description: string;
  customerEmail?: string | null;
  successUrl: string;
  cancelUrl: string;
  clientReferenceId: string;
  metadata: Record<string, string>;
  idempotencyKey?: string;
  environment?: Readonly<Record<string, string | undefined>>;
}): Promise<{ sessionId: string; url: string } | StripeCreateError> {
  const stripe = getStripeClient(input.environment);
  if (!stripe) {
    return { error: 'Stripe is not configured for Test Mode (or Live is not approved).' };
  }
  if (invalidAmount(input.amountMinor)) {
    return { error: 'Payment amount must be a positive safe integer in minor units.' };
  }

  try {
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      success_url: input.successUrl,
      cancel_url: input.cancelUrl,
      client_reference_id: input.clientReferenceId,
      customer_email: input.customerEmail || undefined,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: input.currency.toLowerCase(),
            unit_amount: input.amountMinor,
            product_data: {
              name: input.description,
              description: 'Blinkera platform service fee — not a project budget payment.'
            }
          }
        }
      ],
      metadata: input.metadata
    }, {
      idempotencyKey: input.idempotencyKey ?? `blinkera-checkout-${input.clientReferenceId}`
    });
    if (!session.url) {
      return { error: 'Stripe Checkout Session did not return a URL.', ambiguous: true };
    }
    return { sessionId: session.id, url: session.url };
  } catch (error) {
    return creationError(error, 'Stripe Checkout failed.');
  }
}

export async function retrieveStripeCheckoutSession(
  sessionId: string,
  environment: Readonly<Record<string, string | undefined>> = process.env
) {
  const stripe = getStripeClient(environment);
  if (!stripe) {
    return null;
  }
  return stripe.checkout.sessions.retrieve(sessionId);
}

export async function createStripePaymentIntent(input: {
  amountMinor: number;
  currency: string;
  description: string;
  customerEmail?: string | null;
  metadata: Record<string, string>;
  idempotencyKey?: string;
  environment?: Readonly<Record<string, string | undefined>>;
}): Promise<{ paymentIntentId: string; clientSecret: string } | StripeCreateError> {
  const stripe = getStripeClient(input.environment);
  if (!stripe) {
    return { error: 'Stripe is not configured for Test Mode (or Live is not approved).' };
  }
  if (invalidAmount(input.amountMinor)) {
    return { error: 'Payment amount must be a positive safe integer in minor units.' };
  }
  try {
    const localId = input.metadata.blinkera_payment_intent_id;
    const idempotencyKey = input.idempotencyKey ?? (localId ? `blinkera-payment-${localId}` : undefined);
    const intent = await stripe.paymentIntents.create({
      amount: input.amountMinor,
      currency: input.currency.toLowerCase(),
      description: input.description,
      receipt_email: input.customerEmail || undefined,
      automatic_payment_methods: { enabled: true },
      metadata: input.metadata
    }, idempotencyKey ? { idempotencyKey } : undefined);
    if (!intent.client_secret) {
      return { error: 'Stripe PaymentIntent did not return a client_secret.', ambiguous: true };
    }
    return { paymentIntentId: intent.id, clientSecret: intent.client_secret };
  } catch (error) {
    return creationError(error, 'Stripe PaymentIntent create failed.');
  }
}

export async function retrieveStripePaymentIntent(
  paymentIntentId: string,
  environment: Readonly<Record<string, string | undefined>> = process.env
) {
  const stripe = getStripeClient(environment);
  if (!stripe) {
    return null;
  }
  return stripe.paymentIntents.retrieve(paymentIntentId);
}

export function constructStripeWebhookEvent(
  payload: string | Buffer,
  signature: string,
  environment: Readonly<Record<string, string | undefined>> = process.env
): Stripe.Event | { error: string } {
  const stripe = getStripeClient(environment);
  const secret = readStripeEnvironment(environment).STRIPE_WEBHOOK_SECRET?.trim();
  if (!stripe || !secret) {
    return { error: 'Stripe webhook secret is not configured.' };
  }
  try {
    return stripe.webhooks.constructEvent(payload, signature, secret);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invalid Stripe webhook signature.';
    return { error: message };
  }
}

export async function createStripeRefund(input: {
  paymentIntentId: string;
  amountMinor?: number;
  reason?: string;
  idempotencyKey?: string;
  environment?: Readonly<Record<string, string | undefined>>;
}): Promise<{ refundId: string } | StripeCreateError> {
  const stripe = getStripeClient(input.environment);
  if (!stripe) {
    return { error: 'Stripe is not configured.' };
  }
  if (input.amountMinor !== undefined && invalidAmount(input.amountMinor)) {
    return { error: 'Refund amount must be a positive safe integer in minor units.' };
  }
  if (input.amountMinor !== undefined && !input.idempotencyKey) {
    return { error: 'A partial refund requires an idempotency key.' };
  }
  try {
    const refund = await stripe.refunds.create({
      payment_intent: input.paymentIntentId,
      amount: input.amountMinor,
      reason: 'requested_by_customer'
    }, {
      // Partial refunds must identify their own refund request.
      idempotencyKey: input.idempotencyKey
        ?? (input.amountMinor === undefined ? `blinkera-refund-full-${input.paymentIntentId}` : undefined)
    });
    return { refundId: refund.id };
  } catch (error) {
    return creationError(error, 'Stripe refund failed.');
  }
}

function requireStripe(environment: Readonly<Record<string, string | undefined>> = process.env): Stripe {
  const stripe = getStripeClient(environment);
  if (!stripe) {
    throw new Error('Stripe is not configured.');
  }
  return stripe;
}

export async function cancelStripePaymentIntent(paymentIntentId: string) {
  const stripe = requireStripe();
  const current = await stripe.paymentIntents.retrieve(paymentIntentId);
  if (current.status === 'canceled') {
    return current;
  }
  if (['succeeded', 'processing', 'requires_capture'].includes(current.status)) {
    return current;
  }
  try {
    return await stripe.paymentIntents.cancel(
      paymentIntentId,
      { cancellation_reason: 'abandoned' },
      { idempotencyKey: `blinkera-cancel-${paymentIntentId}` }
    );
  } catch (error) {
    const latest = await stripe.paymentIntents.retrieve(paymentIntentId);
    if (['canceled', 'succeeded', 'processing', 'requires_capture'].includes(latest.status)) {
      return latest;
    }
    throw error;
  }
}

export async function expireStripeCheckoutSession(sessionId: string) {
  const stripe = requireStripe();
  const current = await stripe.checkout.sessions.retrieve(sessionId);
  if (current.status !== 'open') {
    return current;
  }
  try {
    return await stripe.checkout.sessions.expire(
      sessionId,
      {},
      { idempotencyKey: `blinkera-expire-${sessionId}` }
    );
  } catch (error) {
    const latest = await stripe.checkout.sessions.retrieve(sessionId);
    if (latest.status !== 'open') {
      return latest;
    }
    throw error;
  }
}

export async function findStripeCheckoutSessionForPaymentIntent(paymentIntentId: string) {
  const sessions = await requireStripe().checkout.sessions.list({
    payment_intent: paymentIntentId,
    limit: 1
  });
  return sessions.data[0] ?? null;
}

export async function retrieveStripeCharge(chargeId: string) {
  return requireStripe().charges.retrieve(chargeId);
}

export async function retrieveStripeDispute(disputeId: string) {
  return requireStripe().disputes.retrieve(disputeId);
}

export async function listStripeDisputes(chargeId: string) {
  const disputes = await requireStripe().disputes.list({ charge: chargeId, limit: 100 });
  if (disputes.has_more) {
    throw new Error('Too many Stripe disputes to reconcile automatically.');
  }
  return disputes.data;
}
