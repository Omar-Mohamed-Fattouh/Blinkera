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

export async function createStripeCheckoutSession(input: {
  amountMinor: number;
  currency: string;
  description: string;
  customerEmail?: string | null;
  successUrl: string;
  cancelUrl: string;
  clientReferenceId: string;
  metadata: Record<string, string>;
  environment?: Readonly<Record<string, string | undefined>>;
}): Promise<{ sessionId: string; url: string } | { error: string }> {
  const stripe = getStripeClient(input.environment);
  if (!stripe) {
    return { error: 'Stripe is not configured for Test Mode (or Live is not approved).' };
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
    });
    if (!session.url) {
      return { error: 'Stripe Checkout Session did not return a URL.' };
    }
    return { sessionId: session.id, url: session.url };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Stripe Checkout failed.';
    return { error: message };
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
  environment?: Readonly<Record<string, string | undefined>>;
}): Promise<{ paymentIntentId: string; clientSecret: string } | { error: string }> {
  const stripe = getStripeClient(input.environment);
  if (!stripe) {
    return { error: 'Stripe is not configured for Test Mode (or Live is not approved).' };
  }
  try {
    const intent = await stripe.paymentIntents.create({
      amount: input.amountMinor,
      currency: input.currency.toLowerCase(),
      description: input.description,
      receipt_email: input.customerEmail || undefined,
      automatic_payment_methods: { enabled: true },
      metadata: input.metadata
    });
    if (!intent.client_secret) {
      return { error: 'Stripe PaymentIntent did not return a client_secret.' };
    }
    return { paymentIntentId: intent.id, clientSecret: intent.client_secret };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Stripe PaymentIntent create failed.';
    return { error: message };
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
  environment?: Readonly<Record<string, string | undefined>>;
}): Promise<{ refundId: string } | { error: string }> {
  const stripe = getStripeClient(input.environment);
  if (!stripe) {
    return { error: 'Stripe is not configured.' };
  }
  try {
    const refund = await stripe.refunds.create({
      payment_intent: input.paymentIntentId,
      amount: input.amountMinor,
      reason: 'requested_by_customer'
    });
    return { refundId: refund.id };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Stripe refund failed.';
    return { error: message };
  }
}
