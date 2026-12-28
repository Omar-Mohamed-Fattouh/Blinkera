import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { and, eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const fake = vi.hoisted(() => {
  // Stripe objects are simulated in memory; no test calls the payment provider.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type Obj = Record<string, any>;
  return {
    intents: new Map<string, Obj>(),
    sessions: new Map<string, Obj>(),
    charges: new Map<string, Obj>(),
    disputes: new Map<string, Obj>(),
    idempotency: new Map<string, Obj>(),
    calls: [] as Array<{ operation: string; key?: string }>,
    sequence: 0,
    failRetrieve: false,
    failCreate: null as null | 'ambiguous' | 'definite',
    failCancel: false,
    onCreate: null as null | (() => Promise<void>)
  };
});

vi.mock('stripe', async (importOriginal) => {
  const actual = await importOriginal<typeof import('stripe')>();
  const RealStripe = actual.default;
  const real = new RealStripe('sk_test_local_fixture');

  class FakeStripe {
    webhooks = real.webhooks;

    paymentIntents = {
      create: async (params: Record<string, unknown>, options?: { idempotencyKey?: string }) => {
        fake.calls.push({ operation: 'payment_intents.create', key: options?.idempotencyKey });
        if (fake.onCreate) await fake.onCreate();
        if (fake.failCreate === 'definite') {
          throw Object.assign(new Error('Invalid payment request'), {
            statusCode: 400, type: 'StripeInvalidRequestError'
          });
        }
        const key = options?.idempotencyKey;
        if (key && fake.idempotency.has(key)) return { ...fake.idempotency.get(key)! };
        const id = `pi_test_${++fake.sequence}`;
        const intent = {
          id,
          object: 'payment_intent',
          amount: params.amount,
          amount_received: 0,
          currency: params.currency,
          livemode: false,
          metadata: { ...(params.metadata as Record<string, string>) },
          status: 'requires_payment_method',
          client_secret: `${id}_secret`,
          latest_charge: null
        };
        fake.intents.set(id, intent);
        if (key) fake.idempotency.set(key, intent);
        if (fake.failCreate === 'ambiguous') {
          throw Object.assign(new Error('Connection lost'), { type: 'StripeConnectionError' });
        }
        return { ...intent };
      },
      retrieve: async (id: string) => {
        fake.calls.push({ operation: 'payment_intents.retrieve' });
        if (fake.failRetrieve) throw new Error('Stripe temporarily unavailable');
        const intent = fake.intents.get(id);
        if (!intent) throw new Error(`Unknown payment intent ${id}`);
        return { ...intent };
      },
      cancel: async (id: string, _params?: unknown, options?: { idempotencyKey?: string }) => {
        fake.calls.push({ operation: 'payment_intents.cancel', key: options?.idempotencyKey });
        if (fake.failCancel) throw new Error('Cancellation unavailable');
        const intent = fake.intents.get(id)!;
        intent.status = 'canceled';
        return { ...intent };
      }
    };

    checkout = {
      sessions: {
        create: async (params: Record<string, unknown>, options?: { idempotencyKey?: string }) => {
          fake.calls.push({ operation: 'checkout.create', key: options?.idempotencyKey });
          const key = options?.idempotencyKey;
          if (key && fake.idempotency.has(key)) return { ...fake.idempotency.get(key)! };
          const lines = params.line_items as Array<{ price_data: { currency: string; unit_amount: number } }>;
          const id = `cs_test_${++fake.sequence}`;
          const session = {
            id,
            object: 'checkout.session',
            amount_total: lines[0]!.price_data.unit_amount,
            currency: lines[0]!.price_data.currency,
            currency_conversion: null,
            livemode: false,
            metadata: { ...(params.metadata as Record<string, string>) },
            client_reference_id: params.client_reference_id,
            payment_intent: null,
            payment_status: 'unpaid',
            status: 'open',
            url: `https://checkout.example.test/${id}`
          };
          fake.sessions.set(id, session);
          if (key) fake.idempotency.set(key, session);
          return { ...session };
        },
        retrieve: async (id: string) => {
          fake.calls.push({ operation: 'checkout.retrieve' });
          if (fake.failRetrieve) throw new Error('Stripe temporarily unavailable');
          const session = fake.sessions.get(id);
          if (!session) throw new Error(`Unknown session ${id}`);
          return { ...session };
        },
        expire: async (id: string, _params?: unknown, options?: { idempotencyKey?: string }) => {
          fake.calls.push({ operation: 'checkout.expire', key: options?.idempotencyKey });
          const session = fake.sessions.get(id)!;
          session.status = 'expired';
          session.url = null;
          return { ...session };
        },
        list: async (params: { payment_intent?: string }) => ({
          data: [...fake.sessions.values()].filter((session) => session.payment_intent === params.payment_intent)
        })
      }
    };

    charges = {
      retrieve: async (id: string) => {
        const charge = fake.charges.get(id);
        if (!charge) throw new Error(`Unknown charge ${id}`);
        return { ...charge };
      }
    };

    disputes = {
      retrieve: async (id: string) => ({ ...fake.disputes.get(id)! }),
      list: async (params: { charge: string }) => ({
        data: [...fake.disputes.values()].filter((dispute) => dispute.charge === params.charge),
        has_more: false
      })
    };

    refunds = {
      create: async (_params: unknown, options?: { idempotencyKey?: string }) => {
        fake.calls.push({ operation: 'refunds.create', key: options?.idempotencyKey });
        return { id: `re_test_${++fake.sequence}` };
      }
    };
  }

  return { default: FakeStripe };
});

import * as s from '../database/src/schema';
import * as billing from '../database/src/platform-billing';
import * as legacy from '../database/src/payments';
import { checkoutEcoProviderInvoice } from '../database/src/provider-eco-billing';
import { applicableProviderFees } from '../database/src/provider-eco-commercial';
import { createStripeRefund, getStripeClient } from '../database/src/stripe-adapter';
import type { EcoDb } from '../database/src/provider-eco-core';

describe('payment security integration', () => {
  let client: PGlite;
  let db: EcoDb;
  let projectId: string;
  const envKeys = [
    'NODE_ENV', 'STRIPE_SECRET_KEY', 'STRIPE_PUBLISHABLE_KEY', 'STRIPE_WEBHOOK_SECRET',
    'BLINKERA_STRIPE_LIVE_READINESS', 'BLINKERA_SANDBOX_AUTO_CONFIRM'
  ] as const;
  const savedEnv = new Map<string, string | undefined>();

  beforeAll(async () => {
    for (const key of envKeys) savedEnv.set(key, process.env[key]);
    client = new PGlite();
    const dir = join(process.cwd(), 'database', 'drizzle');
    for (const file of readdirSync(dir).filter((name) => /^\d+_.*\.sql$/.test(name)).sort()) {
      await client.exec(readFileSync(join(dir, file), 'utf8'));
    }
    db = drizzle(client, { schema: s }) as unknown as EcoDb;
    await db.insert(s.user).values([
      { id: 'pay-buyer', name: 'Buyer', email: 'pay-buyer@example.test', emailVerified: true },
      { id: 'pay-provider', name: 'Provider', email: 'pay-provider@example.test', emailVerified: true },
      { id: 'pay-staff', name: 'Staff', email: 'pay-staff@example.test', emailVerified: true }
    ]);
    await db.insert(s.organization).values([
      { id: 'pay-buyer-org', name: 'Buyer', slug: 'pay-buyer-org', kind: 'customer', createdAt: new Date() },
      { id: 'pay-provider-org', name: 'Provider', slug: 'pay-provider-org', kind: 'provider', createdAt: new Date() },
      { id: 'pay-platform-org', name: 'Platform', slug: 'pay-platform-org', kind: 'platform', createdAt: new Date() }
    ]);
    await db.insert(s.member).values([
      { id: 'pay-m1', organizationId: 'pay-buyer-org', userId: 'pay-buyer', role: 'owner' },
      { id: 'pay-m2', organizationId: 'pay-provider-org', userId: 'pay-provider', role: 'owner' },
      { id: 'pay-m3', organizationId: 'pay-platform-org', userId: 'pay-staff', role: 'owner' }
    ]);
    await db.insert(s.providerProfiles).values({
      organizationId: 'pay-provider-org',
      updatedByUserId: 'pay-provider'
    });
  }, 120_000);

  afterAll(async () => {
    await client?.close();
    for (const [key, value] of savedEnv) {
      if (value === undefined) Reflect.deleteProperty(process.env, key);
      else Reflect.set(process.env, key, value);
    }
  });

  beforeEach(async () => {
    vi.restoreAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    Object.assign(process.env, {
      NODE_ENV: 'test',
      STRIPE_SECRET_KEY: 'sk_test_local_fixture',
      STRIPE_PUBLISHABLE_KEY: 'pk_test_local_fixture',
      STRIPE_WEBHOOK_SECRET: 'whsec_local_fixture',
      BLINKERA_STRIPE_LIVE_READINESS: 'TEST_MODE',
      BLINKERA_SANDBOX_AUTO_CONFIRM: 'true'
    });
    fake.intents.clear();
    fake.sessions.clear();
    fake.charges.clear();
    fake.disputes.clear();
    fake.idempotency.clear();
    fake.calls = [];
    fake.failRetrieve = false;
    fake.failCreate = null;
    fake.failCancel = false;
    fake.onCreate = null;

    await client.exec(`
      DROP TRIGGER IF EXISTS test_fail_invoice ON platform_invoices;
      DROP TRIGGER IF EXISTS test_fail_notification ON notifications;
      DROP TRIGGER IF EXISTS test_fail_pricing ON platform_pricing_rules;
      TRUNCATE reconciliation_records, payment_webhook_events, refunds, payment_intents,
        provider_fee_charges, platform_invoice_lines, platform_invoices, notifications CASCADE;
      UPDATE platform_pricing_rules SET active = false;
    `);
    await db.insert(s.platformPricingRules).values({
      code: `test_${randomUUID()}`,
      purpose: 'BUYER_SERVICE_FEE',
      method: 'PERCENTAGE_OF_REFERENCE',
      currency: 'EGP',
      percentageRate: '2.00',
      description: 'Test buyer service fee',
      active: true,
      version: 1
    });
    const [project] = await db.insert(s.projects).values({
      organizationId: 'pay-buyer-org',
      createdByUserId: 'pay-buyer',
      name: 'Payment test project',
      objective: 'Verify platform service fee payments',
      budget: 'EGP 50000'
    }).returning();
    projectId = project!.id;
  });

  async function startBuyer() {
    const result = await billing.createBuyerServiceFeePaymentIntent(db, {
      userId: 'pay-buyer',
      organizationId: 'pay-buyer-org',
      projectId,
      confirmed: true
    });
    if (result.status !== 'ok') throw new Error(JSON.stringify(result));
    return result;
  }

  function buyerAttempt() {
    return billing.createBuyerServiceFeePaymentIntent(db, {
      userId: 'pay-buyer',
      organizationId: 'pay-buyer-org',
      projectId,
      confirmed: true
    });
  }

  async function deliver(
    type: string,
    object: Record<string, unknown>,
    options: { id?: string; livemode?: boolean } = {}
  ) {
    const id = options.id ?? `evt_${randomUUID()}`;
    const rawBody = JSON.stringify({
      id,
      object: 'event',
      type,
      created: Math.floor(Date.now() / 1000),
      livemode: options.livemode ?? false,
      data: { object }
    });
    const stripe = getStripeClient()!;
    const signature = stripe.webhooks.generateTestHeaderString({
      payload: rawBody,
      secret: 'whsec_local_fixture'
    });
    return billing.processStripeWebhookEvent(db, { rawBody, signature });
  }

  function succeedRemote(id: string) {
    const intent = fake.intents.get(id)!;
    intent.status = 'succeeded';
    intent.amount_received = intent.amount;
    const chargeId = `ch_${id}`;
    intent.latest_charge = chargeId;
    fake.charges.set(chargeId, {
      id: chargeId,
      payment_intent: id,
      amount: intent.amount,
      amount_refunded: 0,
      currency: intent.currency,
      livemode: intent.livemode
    });
    return { ...intent };
  }

  async function state(intentId: string) {
    const [intent] = await db.select().from(s.paymentIntents).where(eq(s.paymentIntents.id, intentId));
    const [invoice] = await db.select().from(s.platformInvoices)
      .where(eq(s.platformInvoices.id, intent!.platformInvoiceId!));
    const [project] = await db.select().from(s.projects).where(eq(s.projects.id, projectId));
    return { intent: intent!, invoice: invoice!, project: project! };
  }

  async function providerInvoice() {
    const [plan] = await db.insert(s.providerFeePlans).values({
      name: 'Provider subscription',
      model: 'subscription',
      amount: '100.00',
      currency: 'USD',
      billingPeriod: 'monthly',
      active: true
    }).returning();
    const [invoice] = await db.insert(s.platformInvoices).values({
      invoiceNumber: `INV-${randomUUID().slice(0, 20)}`,
      organizationId: 'pay-provider-org',
      payerUserId: 'pay-provider',
      purpose: 'PROVIDER_SUBSCRIPTION',
      status: 'issued',
      currency: 'USD',
      subtotal: '100.00',
      total: '100.00',
      pricingSnapshotJson: JSON.stringify({ providerFeePlanId: plan!.id }),
      description: 'Provider platform fee'
    }).returning();
    await db.insert(s.providerFeeCharges).values({
      organizationId: 'pay-provider-org',
      planId: plan!.id,
      invoiceId: invoice!.id,
      amount: '100.00',
      currency: 'USD',
      dedupeKey: randomUUID(),
      expiresAt: new Date(Date.now() + 86400000)
    });
    return invoice!;
  }

  function payCheckout(sessionId: string) {
    const session = fake.sessions.get(sessionId)!;
    const pi = `pi_checkout_${++fake.sequence}`;
    session.status = 'complete';
    session.payment_status = 'paid';
    session.payment_intent = pi;
    session.url = null;
    fake.intents.set(pi, {
      id: pi,
      amount: session.amount_total,
      amount_received: session.amount_total,
      currency: session.currency,
      livemode: false,
      metadata: {},
      status: 'succeeded',
      latest_charge: null
    });
    succeedRemote(pi);
    return { ...session };
  }

  it('creates a platform fee separate from the project budget and fulfills it once', async () => {
    const payment = await startBuyer();
    expect(payment.invoice.total).toBe('1000.00');
    expect(payment.invoice.referenceAmount).toBe('50000.00');
    expect(fake.calls.find((call) => call.operation === 'payment_intents.create')?.key)
      .toBe(`blinkera-payment-${payment.payment.id}`);

    const remote = succeedRemote(payment.payment.providerReference!);
    const eventId = `evt_${randomUUID()}`;
    expect(await deliver('payment_intent.succeeded', remote, { id: eventId }))
      .toMatchObject({ status: 'ok', outcome: 'succeeded' });
    expect(await deliver('payment_intent.succeeded', remote, { id: eventId }))
      .toMatchObject({ status: 'duplicate' });
    expect(await deliver('payment_intent.succeeded', remote))
      .toMatchObject({ status: 'ok', outcome: 'already_succeeded' });

    const current = await state(payment.payment.id);
    expect(current.intent.status).toBe('SUCCEEDED');
    expect(current.invoice.status).toBe('paid');
    expect(current.project.buyerServiceFeeStatus).toBe('paid');
    expect((await billing.projectHasVerifiedBuyerServiceFee(db, projectId)).paid).toBe(true);
    const notes = await db.select().from(s.notifications);
    expect(notes).toHaveLength(1);
  });

  it('retries a webhook after a transient Stripe failure and reclaims legacy unprocessed events', async () => {
    const payment = await startBuyer();
    const remote = succeedRemote(payment.payment.providerReference!);
    const id = `evt_${randomUUID()}`;
    fake.failRetrieve = true;
    await expect(deliver('payment_intent.succeeded', remote, { id })).rejects.toThrow();
    fake.failRetrieve = false;

    await db.insert(s.paymentWebhookEvents).values({
      providerId: 'stripe',
      idempotencyKey: id,
      eventType: 'payment_intent.succeeded',
      payloadJson: '{}'
    });
    expect(await deliver('payment_intent.succeeded', remote, { id }))
      .toMatchObject({ status: 'ok', outcome: 'succeeded' });
    const [event] = await db.select().from(s.paymentWebhookEvents)
      .where(eq(s.paymentWebhookEvents.idempotencyKey, id));
    expect(event!.processedAt).not.toBeNull();
  });

  it('rolls back all payment changes when one fulfillment write fails and succeeds on retry', async () => {
    const payment = await startBuyer();
    const remote = succeedRemote(payment.payment.providerReference!);
    const id = `evt_${randomUUID()}`;
    await client.exec(`
      CREATE OR REPLACE FUNCTION test_payment_failure() RETURNS trigger AS $$
      BEGIN RAISE EXCEPTION 'simulated write failure'; END;
      $$ LANGUAGE plpgsql;
      CREATE TRIGGER test_fail_invoice BEFORE UPDATE ON platform_invoices
      FOR EACH ROW WHEN (NEW.status = 'paid') EXECUTE FUNCTION test_payment_failure();
    `);
    await expect(deliver('payment_intent.succeeded', remote, { id })).rejects.toThrow();
    let current = await state(payment.payment.id);
    expect(current.intent.status).toBe('PENDING');
    expect(current.invoice.status).toBe('issued');
    expect(current.project.buyerServiceFeeStatus).toBe('pending');

    await client.exec('DROP TRIGGER test_fail_invoice ON platform_invoices');
    expect(await deliver('payment_intent.succeeded', remote, { id }))
      .toMatchObject({ status: 'ok', outcome: 'succeeded' });
    current = await state(payment.payment.id);
    expect(current.project.buyerServiceFeeStatus).toBe('paid');
  });

  it('keeps the committed payment when notification delivery fails', async () => {
    const payment = await startBuyer();
    const remote = succeedRemote(payment.payment.providerReference!);
    await client.exec(`
      CREATE OR REPLACE FUNCTION test_payment_failure() RETURNS trigger AS $$
      BEGIN RAISE EXCEPTION 'simulated write failure'; END;
      $$ LANGUAGE plpgsql;
      CREATE TRIGGER test_fail_notification BEFORE INSERT ON notifications
      FOR EACH ROW EXECUTE FUNCTION test_payment_failure();
    `);
    expect(await deliver('payment_intent.succeeded', remote))
      .toMatchObject({ status: 'ok', outcome: 'succeeded' });
    expect((await state(payment.payment.id)).invoice.status).toBe('paid');
  });

  it('fulfills a verified payment before the creating request stores its Stripe reference', async () => {
    const payment = await startBuyer();
    await db.update(s.paymentIntents).set({ status: 'CREATED', providerReference: null })
      .where(eq(s.paymentIntents.id, payment.payment.id));
    const remote = succeedRemote(payment.payment.providerReference!);
    expect(await deliver('payment_intent.succeeded', remote))
      .toMatchObject({ status: 'ok', outcome: 'succeeded' });
    expect((await state(payment.payment.id)).intent.providerReference).toBe(remote.id);
  });

  it('allows a declined payment to succeed later and ignores stale failure events', async () => {
    const payment = await startBuyer();
    const ref = payment.payment.providerReference!;
    const declined = { ...fake.intents.get(ref)!, last_payment_error: { message: 'Card declined' } };
    expect(await deliver('payment_intent.payment_failed', declined))
      .toMatchObject({ status: 'ok', outcome: 'failed' });
    expect((await state(payment.payment.id)).project.buyerServiceFeeStatus).toBe('failed');

    const reused = await startBuyer();
    expect(reused.payment.id).toBe(payment.payment.id);

    const remote = succeedRemote(ref);
    expect(await deliver('payment_intent.succeeded', remote))
      .toMatchObject({ status: 'ok', outcome: 'succeeded' });
    await deliver('payment_intent.payment_failed', declined);
    const current = await state(payment.payment.id);
    expect(current.intent.status).toBe('SUCCEEDED');
    expect(current.project.buyerServiceFeeStatus).toBe('paid');
  });

  it('repairs a legacy partial success without duplicating the payment', async () => {
    const payment = await startBuyer();
    const remote = succeedRemote(payment.payment.providerReference!);
    await db.update(s.paymentIntents).set({ status: 'SUCCEEDED', confirmedAt: new Date() })
      .where(eq(s.paymentIntents.id, payment.payment.id));
    expect(await deliver('payment_intent.succeeded', remote))
      .toMatchObject({ status: 'ok', outcome: 'succeeded' });
    const current = await state(payment.payment.id);
    expect(current.invoice.status).toBe('paid');
    expect(current.project.buyerServiceFeeStatus).toBe('paid');
  });

  it('serializes concurrent buyer requests and reuses processing payments without another charge', async () => {
    let release!: () => void;
    let entered!: () => void;
    const started = new Promise<void>((resolve) => { entered = resolve; });
    const gate = new Promise<void>((resolve) => { release = resolve; });
    fake.onCreate = async () => {
      entered();
      await gate;
    };
    const first = startBuyer();
    await started;
    const concurrent = await buyerAttempt();
    expect(concurrent.status).toBe('invalid');
    release();
    const payment = await first;
    fake.onCreate = null;

    fake.intents.get(payment.payment.providerReference!)!.status = 'processing';
    expect((await buyerAttempt()).status).toBe('invalid');

    succeedRemote(payment.payment.providerReference!);
    expect((await buyerAttempt()).status).toBe('invalid');
    expect((await state(payment.payment.id)).intent.status).toBe('SUCCEEDED');
    expect(fake.calls.filter((call) => call.operation === 'payment_intents.create')).toHaveLength(1);
  });

  it('cancels the superseded Stripe payment before replacing a changed quote', async () => {
    const first = await startBuyer();
    await db.update(s.projects).set({ budget: 'EGP 60000' }).where(eq(s.projects.id, projectId));

    fake.failCancel = true;
    expect((await buyerAttempt()).status).toBe('invalid');
    expect(fake.intents.size).toBe(1);

    fake.failCancel = false;
    const second = await startBuyer();
    expect(second.payment.id).not.toBe(first.payment.id);
    expect(second.invoice.total).toBe('1200.00');
    expect(fake.intents.get(first.payment.providerReference!)!.status).toBe('canceled');
    expect((await state(first.payment.id)).invoice.status).toBe('void');

    await deliver('payment_intent.canceled', { ...fake.intents.get(first.payment.providerReference!)! });
    const current = await state(second.payment.id);
    expect(current.project.buyerServiceFeeStatus).toBe('pending');
    expect(current.project.buyerServiceFeeInvoiceId).toBe(second.invoice.id);
  });

  it('recovers an ambiguous Stripe creation with the same idempotency key', async () => {
    fake.failCreate = 'ambiguous';
    expect((await buyerAttempt()).status).toBe('invalid');
    fake.failCreate = null;
    const recovered = await startBuyer();
    expect(fake.intents.size).toBe(1);
    const creates = fake.calls.filter((call) => call.operation === 'payment_intents.create');
    expect(creates).toHaveLength(2);
    expect(creates[0]!.key).toBe(creates[1]!.key);
    expect(recovered.payment.providerReference).toBe([...fake.intents.keys()][0]);
  });

  it.each(['amount', 'currency', 'binding', 'mode', 'void'] as const)(
    'rejects fulfillment with a mismatched %s and records manual review',
    async (kind) => {
      const payment = await startBuyer();
      const original = succeedRemote(payment.payment.providerReference!);
      let eventObject = original;
      if (kind === 'amount') {
        fake.intents.get(original.id)!.amount = 1;
        fake.intents.get(original.id)!.amount_received = 1;
      } else if (kind === 'currency') {
        fake.intents.get(original.id)!.currency = 'usd';
      } else if (kind === 'binding') {
        const other = { ...original, id: 'pi_other_object' };
        fake.intents.set(other.id, other);
        eventObject = other;
      } else if (kind === 'mode') {
        fake.intents.get(original.id)!.livemode = true;
      } else {
        await db.update(s.platformInvoices).set({ status: 'void' })
          .where(eq(s.platformInvoices.id, payment.invoice.id));
      }
      expect(await deliver('payment_intent.succeeded', eventObject))
        .toMatchObject({ status: 'ok', outcome: 'invalid' });
      expect((await billing.projectHasVerifiedBuyerServiceFee(db, projectId)).paid).toBe(false);
      const reviews = await db.select().from(s.reconciliationRecords);
      expect(reviews).toHaveLength(1);
    }
  );

  it('applies the same verification during buyer reconciliation', async () => {
    const payment = await startBuyer();
    const remote = succeedRemote(payment.payment.providerReference!);
    fake.intents.get(remote.id)!.currency = 'usd';
    expect(await billing.reconcileBuyerServiceFeeFromStripe(db, projectId))
      .toMatchObject({ status: 'invalid' });
    expect((await state(payment.payment.id)).intent.status).toBe('PENDING');
    fake.intents.get(remote.id)!.currency = 'egp';
    expect(await billing.reconcileBuyerServiceFeeFromStripe(db, projectId))
      .toMatchObject({ status: 'ok' });
  });

  it('flags an additional successful payment and preserves the original entitlement', async () => {
    const first = await startBuyer();
    const [extraInvoice] = await db.insert(s.platformInvoices).values({
      ...first.invoice,
      id: randomUUID(),
      invoiceNumber: `INV-${randomUUID().slice(0, 20)}`
    }).returning();
    const [extra] = await db.insert(s.paymentIntents).values({
      ...first.payment,
      id: randomUUID(),
      platformInvoiceId: extraInvoice!.id,
      publicReference: `BLP-${randomUUID().slice(0, 18)}`,
      providerReference: 'pi_extra_payment'
    }).returning();
    const originalRemote = fake.intents.get(first.payment.providerReference!)!;
    fake.intents.set('pi_extra_payment', {
      ...originalRemote,
      id: 'pi_extra_payment',
      metadata: {
        ...originalRemote.metadata,
        blinkera_payment_intent_id: extra!.id,
        blinkera_invoice_id: extraInvoice!.id
      }
    });

    await deliver('payment_intent.succeeded', succeedRemote(first.payment.providerReference!));
    expect(await deliver('payment_intent.succeeded', succeedRemote('pi_extra_payment')))
      .toMatchObject({ status: 'ok', outcome: 'duplicate_payment' });
    const current = await state(first.payment.id);
    expect(current.project.buyerServiceFeeInvoiceId).toBe(first.invoice.id);
    expect((await state(extra!.id)).invoice.status).toBe('issued');
  });

  it('reuses provider checkout, expires a session when replacing it, and verifies checkout payment', async () => {
    const invoice = await providerInvoice();
    const actor = { userId: 'pay-provider', organizationId: 'pay-provider-org' };
    const first = await checkoutEcoProviderInvoice(db, actor, invoice.id, 'en');
    const second = await checkoutEcoProviderInvoice(db, actor, invoice.id, 'en');
    expect(second).toEqual(first);
    expect(fake.sessions.size).toBe(1);

    const third = await checkoutEcoProviderInvoice(db, actor, invoice.id, 'ar');
    expect(third).not.toEqual(first);
    const sessions = [...fake.sessions.values()];
    expect(sessions[0]!.status).toBe('expired');
    expect(sessions[1]!.status).toBe('open');

    const paid = payCheckout(sessions[1]!.id);
    expect(await deliver('checkout.session.completed', paid))
      .toMatchObject({ status: 'ok', outcome: 'succeeded' });
    const [updated] = await db.select().from(s.platformInvoices).where(eq(s.platformInvoices.id, invoice.id));
    expect(updated!.status).toBe('paid');
  });

  it('does not fulfill a checkout unless Stripe currently reports it paid', async () => {
    const invoice = await providerInvoice();
    await checkoutEcoProviderInvoice(
      db, { userId: 'pay-provider', organizationId: 'pay-provider-org' }, invoice.id, 'en'
    );
    const session = [...fake.sessions.values()][0]!;
    await expect(deliver('checkout.session.completed', { ...session, payment_status: 'paid' }))
      .rejects.toThrow();
    const [updated] = await db.select().from(s.platformInvoices).where(eq(s.platformInvoices.id, invoice.id));
    expect(updated!.status).toBe('issued');
  });

  it('reuses an equivalent organization checkout', async () => {
    const [rule] = await db.insert(s.platformPricingRules).values({
      code: `provider_${randomUUID()}`,
      purpose: 'PROVIDER_SUBSCRIPTION',
      method: 'FIXED_AMOUNT',
      currency: 'USD',
      fixedAmount: '25.00',
      active: true
    }).returning();
    const input = {
      userId: 'pay-provider',
      organizationId: 'pay-provider-org',
      purpose: 'PROVIDER_SUBSCRIPTION' as const,
      pricingRuleId: rule!.id,
      locale: 'en'
    };
    const first = await billing.createPlatformFeeCheckout(db, input);
    const second = await billing.createPlatformFeeCheckout(db, input);
    expect(first.status).toBe('ok');
    expect(second.status).toBe('ok');
    if (first.status === 'ok' && second.status === 'ok') {
      expect(second.payment.id).toBe(first.payment.id);
    }
    expect(fake.sessions.size).toBe(1);
  });

  it('records partial refunds, suspends disputed access, restores won disputes, and revokes full refunds', async () => {
    const payment = await startBuyer();
    const remote = succeedRemote(payment.payment.providerReference!);
    await deliver('payment_intent.succeeded', remote);
    const charge = fake.charges.get(`ch_${remote.id}`)!;

    charge.amount_refunded = 1000;
    expect(await deliver('charge.refunded', { ...charge }))
      .toMatchObject({ status: 'ok', outcome: 'partially_refunded' });
    expect((await state(payment.payment.id)).invoice.status).toBe('partially_refunded');
    expect((await billing.projectHasVerifiedBuyerServiceFee(db, projectId)).paid).toBe(true);

    const dispute = {
      id: 'dp_test_1',
      charge: charge.id,
      payment_intent: remote.id,
      amount: remote.amount,
      currency: remote.currency,
      livemode: false,
      status: 'needs_response'
    };
    fake.disputes.set(dispute.id, dispute);
    expect(await deliver('charge.dispute.created', dispute))
      .toMatchObject({ status: 'ok', outcome: 'disputed' });
    expect((await billing.projectHasVerifiedBuyerServiceFee(db, projectId)).paid).toBe(false);
    expect((await buyerAttempt()).status).toBe('invalid');

    dispute.status = 'won';
    expect(await deliver('charge.dispute.closed', dispute))
      .toMatchObject({ status: 'ok', outcome: 'partially_refunded' });
    expect((await billing.projectHasVerifiedBuyerServiceFee(db, projectId)).paid).toBe(true);

    charge.amount_refunded = charge.amount;
    expect(await deliver('charge.refunded', { ...charge }))
      .toMatchObject({ status: 'ok', outcome: 'refunded' });
    await deliver('payment_intent.succeeded', remote);
    const current = await state(payment.payment.id);
    expect(current.intent.status).toBe('REFUNDED');
    expect(current.invoice.status).toBe('refunded');
    expect(current.project.buyerServiceFeeStatus).toBe('refunded');
    expect((await billing.projectHasVerifiedBuyerServiceFee(db, projectId)).paid).toBe(false);
  });

  it('handles a refund that arrives before the success webhook and revokes provider access', async () => {
    const invoice = await providerInvoice();
    await checkoutEcoProviderInvoice(
      db, { userId: 'pay-provider', organizationId: 'pay-provider-org' }, invoice.id, 'en'
    );
    const session = payCheckout([...fake.sessions.keys()][0]!);
    const charge = fake.charges.get(`ch_${session.payment_intent}`)!;

    const dispute = {
      id: 'dp_provider',
      charge: charge.id,
      payment_intent: session.payment_intent,
      amount: charge.amount,
      currency: charge.currency,
      livemode: false,
      status: 'needs_response'
    };
    fake.disputes.set(dispute.id, dispute);
    await deliver('charge.dispute.created', dispute);

    const [accessPlan] = await db.insert(s.providerFeePlans).values({
      name: 'Access fee',
      model: 'qualified_access',
      amount: '10.00',
      currency: 'USD',
      active: true
    }).returning();
    // Attach a separate access charge to inspect the provider entitlement calculation.
    await db.insert(s.providerFeeCharges).values({
      organizationId: 'pay-provider-org',
      planId: accessPlan!.id,
      invoiceId: invoice.id,
      amount: '10.00',
      currency: 'USD',
      dedupeKey: randomUUID()
    });

    charge.amount_refunded = charge.amount;
    expect(await deliver('charge.refunded', { ...charge }))
      .toMatchObject({ status: 'ok', outcome: 'refunded' });
    const [updated] = await db.select().from(s.platformInvoices).where(eq(s.platformInvoices.id, invoice.id));
    expect(updated!.status).toBe('refunded');

    const fees = await applicableProviderFees(db, 'pay-provider-org', randomUUID(), null);
    expect(fees.every((fee) => fee.status !== 'paid')).toBe(true);
  });

  it('disables sandbox operations in production and restricts sandbox confirmation', async () => {
    const payment = await startBuyer();
    const stripeRef = payment.payment.providerReference!;
    expect(await legacy.processSandboxWebhook(db, {
      idempotencyKey: randomUUID(),
      paymentIntentId: payment.payment.id,
      eventType: 'payment.succeeded',
      signature: 'sandbox-dev-signature'
    })).toMatchObject({ status: 'invalid' });

    await deliver('payment_intent.succeeded', succeedRemote(stripeRef));
    const requested = await legacy.requestRefund(db, {
      userId: 'pay-staff',
      paymentIntentId: payment.payment.id,
      amount: '100.00',
      reason: 'Requested refund'
    });
    expect(requested.status).toBe('ok');
    if (requested.status !== 'ok') throw new Error('refund request failed');
    expect(await legacy.approveRefundSandbox(db, {
      userId: 'pay-staff', refundId: requested.refund!.id
    })).toMatchObject({ status: 'invalid' });
    expect((await state(payment.payment.id)).intent.status).toBe('SUCCEEDED');

    const [sandbox] = await db.insert(s.paymentIntents).values({
      payerOrganizationId: 'pay-buyer-org',
      providerId: 'sandbox',
      amount: '50.00',
      currency: 'EGP',
      method: 'sandbox_card',
      status: 'PENDING',
      createdByUserId: 'pay-buyer'
    }).returning();
    Reflect.set(process.env, 'NODE_ENV', 'production');
    expect(legacy.getEnabledPaymentProviders().some((provider) => provider.id === 'sandbox')).toBe(false);
    expect(await legacy.processSandboxWebhook(db, {
      idempotencyKey: randomUUID(),
      paymentIntentId: sandbox!.id,
      eventType: 'payment.succeeded',
      signature: 'sandbox-dev-signature'
    })).toMatchObject({ status: 'invalid' });
  });

  it('validates sandbox creation against the commerce transaction and blocks it in production', async () => {
    // The isolated test database receives a minimal legacy transaction fixture.
    const transactionId = randomUUID();
    await client.exec('SET session_replication_role = replica');
    try {
      await client.query(
        `INSERT INTO commerce_transactions
          (id, agreement_id, proposal_id, project_id, opportunity_id, buyer_organization_id,
           provider_organization_id, currency, agreed_amount, created_by_user_id)
         VALUES ($1, $2, $3, $4, $5, 'pay-buyer-org', 'pay-provider-org', 'EGP', '200.00', 'pay-staff')`,
        [transactionId, randomUUID(), randomUUID(), projectId, randomUUID()]
      );
    } finally {
      await client.exec('SET session_replication_role = origin');
    }
    const input = {
      userId: 'pay-buyer',
      organizationId: 'pay-buyer-org',
      commerceTransactionId: transactionId,
      amount: '100.00',
      currency: 'EGP',
      method: 'sandbox_card'
    };
    expect((await legacy.createPaymentIntent(db, { ...input, amount: '-1' })).status).toBe('invalid');
    expect((await legacy.createPaymentIntent(db, { ...input, amount: '201.00' })).status).toBe('invalid');
    expect((await legacy.createPaymentIntent(db, { ...input, currency: 'USD' })).status).toBe('invalid');
    expect((await legacy.createPaymentIntent(db, input)).status).toBe('ok');

    Reflect.set(process.env, 'NODE_ENV', 'production');
    expect((await legacy.createPaymentIntent(db, input)).status).toBe('invalid');
  });

  it('validates cumulative refunds and prevents repeated sandbox approval', async () => {
    const [payment] = await db.insert(s.paymentIntents).values({
      payerOrganizationId: 'pay-buyer-org',
      providerId: 'sandbox',
      amount: '50.00',
      currency: 'EGP',
      method: 'sandbox_card',
      status: 'SUCCEEDED',
      createdByUserId: 'pay-buyer'
    }).returning();
    const request = (amount: string) => legacy.requestRefund(db, {
      userId: 'pay-staff',
      paymentIntentId: payment!.id,
      amount,
      reason: 'Test refund'
    });
    for (const amount of ['0', '-5', '1.001', '50.01', 'abc']) {
      expect((await request(amount)).status).toBe('invalid');
    }
    const first = await request('20.00');
    const second = await request('30.00');
    expect(first.status).toBe('ok');
    expect(second.status).toBe('ok');
    expect((await request('0.01')).status).toBe('invalid');
    if (first.status !== 'ok' || second.status !== 'ok') throw new Error('refund request failed');

    expect((await legacy.approveRefundSandbox(db, {
      userId: 'pay-staff', refundId: first.refund!.id
    })).status).toBe('ok');
    expect((await legacy.approveRefundSandbox(db, {
      userId: 'pay-staff', refundId: first.refund!.id
    })).status).toBe('invalid');
    let [current] = await db.select().from(s.paymentIntents).where(eq(s.paymentIntents.id, payment!.id));
    expect(current!.status).toBe('PARTIALLY_REFUNDED');

    expect((await legacy.approveRefundSandbox(db, {
      userId: 'pay-staff', refundId: second.refund!.id
    })).status).toBe('ok');
    [current] = await db.select().from(s.paymentIntents).where(eq(s.paymentIntents.id, payment!.id));
    expect(current!.status).toBe('REFUNDED');
  });

  it('rolls back pricing changes when inserting the new version fails', async () => {
    const input = {
      userId: 'pay-staff',
      currency: 'EGP',
      percentageRate: '3.00',
      code: 'atomic_pricing_test'
    };
    const first = await billing.upsertBuyerServiceFeePricingRule(db, input);
    expect(first.status).toBe('ok');

    await client.exec(`
      CREATE OR REPLACE FUNCTION test_payment_failure() RETURNS trigger AS $$
      BEGIN RAISE EXCEPTION 'simulated write failure'; END;
      $$ LANGUAGE plpgsql;
      CREATE TRIGGER test_fail_pricing BEFORE INSERT ON platform_pricing_rules
      FOR EACH ROW EXECUTE FUNCTION test_payment_failure();
    `);
    await expect(billing.upsertBuyerServiceFeePricingRule(db, { ...input, percentageRate: '4.00' }))
      .rejects.toThrow();
    const active = await db.select().from(s.platformPricingRules).where(and(
      eq(s.platformPricingRules.code, input.code),
      eq(s.platformPricingRules.active, true)
    ));
    expect(active).toHaveLength(1);
    expect(active[0]!.version).toBe(1);

    await client.exec('DROP TRIGGER test_fail_pricing ON platform_pricing_rules');
    const results = await Promise.all([
      billing.upsertBuyerServiceFeePricingRule(db, { ...input, percentageRate: '4.00' }),
      billing.upsertBuyerServiceFeePricingRule(db, { ...input, percentageRate: '5.00' })
    ]);
    expect(results.every((result) => result.status === 'ok')).toBe(true);
    const after = await db.select().from(s.platformPricingRules).where(and(
      eq(s.platformPricingRules.code, input.code),
      eq(s.platformPricingRules.active, true)
    ));
    expect(after).toHaveLength(1);
    expect(after[0]!.version).toBe(3);
  });

  it('sends stable idempotency keys for Stripe refunds', async () => {
    await createStripeRefund({ paymentIntentId: 'pi_refund', amountMinor: 100, idempotencyKey: 'refund-1' });
    await createStripeRefund({ paymentIntentId: 'pi_refund' });
    expect(fake.calls.filter((call) => call.operation === 'refunds.create').map((call) => call.key))
      .toEqual(['refund-1', 'blinkera-refund-full-pi_refund']);
    expect(await createStripeRefund({ paymentIntentId: 'pi_refund', amountMinor: 100 }))
      .toHaveProperty('error');
  });
});
