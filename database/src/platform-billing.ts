import { and, desc, eq, inArray, or } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { readStripeEnvironment, resolveStripeOperationalMode } from '@blinkera/config/env';
import type { PlatformPaymentPurpose } from '@blinkera/domain/payments';
import { minorUnitsToMoney, moneyToMinorUnits } from '@blinkera/domain/commerce';
import {
  parseProjectBudgetAmount,
  parseProjectBudgetCurrency,
  quotePlatformPrice,
  type PlatformPricingMethod
} from '@blinkera/domain/platform-pricing';
import {
  buyerServiceFeeAllowsOpsSubmit,
  isBuyerServiceFeeStatus,
  type BuyerServiceFeeStatus
} from '@blinkera/domain/projects';
import { authorizeOrganizationAction, authorizePlatformAction } from './access';
import { createOrganizationNotifications } from './notifications';
import {
  paymentIntents,
  paymentWebhookEvents,
  platformInvoiceLines,
  platformInvoices,
  platformPricingRules,
  projects,
  reconciliationRecords,
  refunds
} from './schema';
import {
  cancelStripePaymentIntent,
  constructStripeWebhookEvent,
  createStripePaymentIntent,
  expireStripeCheckoutSession,
  findStripeCheckoutSessionForPaymentIntent,
  listStripeDisputes,
  retrieveStripeCharge,
  retrieveStripeCheckoutSession,
  retrieveStripeDispute,
  retrieveStripePaymentIntent
} from './stripe-adapter';
import { completeCheckoutCreation } from './platform-checkout';
import {
  CREATION_LEASE_MS,
  isPaymentUuid,
  lockPaymentScope,
  logPaymentError,
  paymentScopeKey,
  readStripeCreation,
  stripeObjectId,
  tryLockPaymentScope,
  withStripeCreation,
  type AnyPaymentDb
} from './payment-locks';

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

export async function listPlatformPricingRulesForAdmin<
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
  const rows = await db
    .select()
    .from(platformPricingRules)
    .orderBy(desc(platformPricingRules.purpose), desc(platformPricingRules.version));
  return { status: 'ok' as const, rows };
}

/**
 * Create a new versioned buyer service fee rule and deactivate previous active versions of the same code.
 */
export async function upsertBuyerServiceFeePricingRule<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    currency: string;
    percentageRate: string;
    minimumFee?: string | null;
    maximumFee?: string | null;
    description?: string;
    code?: string;
  }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'commerce:manage'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const currency = input.currency.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) {
    return { status: 'invalid' as const, reason: 'Currency must be a 3-letter ISO code.' };
  }
  const probe = quotePlatformPrice({
    purpose: 'BUYER_SERVICE_FEE',
    method: 'PERCENTAGE_OF_REFERENCE',
    currency,
    percentageRate: input.percentageRate,
    minimumFee: input.minimumFee,
    maximumFee: input.maximumFee,
    referenceAmount: '10000.00'
  });
  if ('error' in probe) {
    return { status: 'invalid' as const, reason: probe.error };
  }

  const code = (input.code ?? 'buyer_service_fee_default').trim() || 'buyer_service_fee_default';
  return db.transaction(async (tx) => {
  await lockPaymentScope(tx, `platform-pricing:${code}`);
  const [latest] = await tx
    .select({ version: platformPricingRules.version })
    .from(platformPricingRules)
    .where(eq(platformPricingRules.code, code))
    .orderBy(desc(platformPricingRules.version))
    .limit(1);
  const nextVersion = (latest?.version ?? 0) + 1;

  await tx
    .update(platformPricingRules)
    .set({ active: false, updatedAt: new Date() })
    .where(
      and(
        eq(platformPricingRules.code, code),
        eq(platformPricingRules.purpose, 'BUYER_SERVICE_FEE'),
        eq(platformPricingRules.active, true)
      )
    );

  const [created] = await tx
    .insert(platformPricingRules)
    .values({
      code,
      purpose: 'BUYER_SERVICE_FEE',
      method: 'PERCENTAGE_OF_REFERENCE',
      currency,
      percentageRate: input.percentageRate.trim(),
      minimumFee: input.minimumFee?.trim() || null,
      maximumFee: input.maximumFee?.trim() || null,
      description:
        input.description?.trim()
        || 'Blinkera buyer service fee as a percentage of project budget. Not a project budget charge.',
      active: true,
      version: nextVersion,
      createdByUserId: input.userId,
      effectiveFrom: new Date()
    })
    .returning();

  if (!created) {
    throw new Error('Pricing rule could not be created.');
  }
  return { status: 'ok' as const, rule: created };
  });
}

export async function quoteBuyerServiceFeeForProject<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; organizationId: string; projectId: string }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'project:read',
    expectedKind: 'customer'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const [project] = await db
    .select()
    .from(projects)
    .where(
      and(eq(projects.id, input.projectId), eq(projects.organizationId, input.organizationId))
    )
    .limit(1);
  if (!project) {
    return { status: 'not_found' as const };
  }

  const budget = parseProjectBudgetAmount(project.budget);
  if (typeof budget !== 'string') {
    return { status: 'invalid' as const, reason: budget.error };
  }
  const detected = parseProjectBudgetCurrency(project.budget);
  if ('error' in detected) {
    return { status: 'invalid' as const, reason: detected.error };
  }

  const activeRules = await db
    .select()
    .from(platformPricingRules)
    .where(
      and(
        eq(platformPricingRules.active, true),
        eq(platformPricingRules.purpose, 'BUYER_SERVICE_FEE')
      )
    )
    .orderBy(desc(platformPricingRules.version), desc(platformPricingRules.createdAt));
  const defaultRule = activeRules.find((r) => !r.code.startsWith('buyer_service_fee_currency_')) ?? activeRules[0];
  const specificRule = detected.currency
    ? activeRules.find((r) => r.code === `buyer_service_fee_currency_${detected.currency!.toLowerCase()}`)
    : undefined;
  const rule = specificRule ?? defaultRule;
  if (!rule) {
    return { status: 'invalid' as const, reason: 'No active Blinkera buyer service fee pricing rule.' };
  }

  const percentage = rule.method === 'PERCENTAGE_OF_REFERENCE' || rule.method === 'TIERED_PERCENTAGE';
  const differentCurrency = percentage && detected.currency !== null
    && detected.currency !== rule.currency.toUpperCase();
  // A percentage is currency-independent. Absolute limits belong only to the currency
  // in which Finance configured them; never invent an exchange rate.
  const effectiveCurrency = differentCurrency ? detected.currency! : rule.currency;
  const minimumFee = differentCurrency ? null : rule.minimumFee;
  const maximumFee = differentCurrency ? null : rule.maximumFee;

  const quote = quotePlatformPrice({
    purpose: 'BUYER_SERVICE_FEE',
    method: rule.method as PlatformPricingMethod,
    currency: effectiveCurrency,
    fixedAmount: rule.fixedAmount,
    percentageRate: rule.percentageRate,
    minimumFee,
    maximumFee,
    referenceAmount: budget
  });
  if ('error' in quote) {
    return { status: 'invalid' as const, reason: quote.error };
  }

  const feeStatus = isBuyerServiceFeeStatus(project.buyerServiceFeeStatus)
    ? project.buyerServiceFeeStatus
    : 'required';

  return {
    status: 'ok' as const,
    project: {
      id: project.id,
      name: project.name,
      budgetText: project.budget,
      budgetAmount: budget,
      status: project.status,
      buyerServiceFeeStatus: feeStatus as BuyerServiceFeeStatus,
      buyerServiceFeePaidAt: project.buyerServiceFeePaidAt
    },
    rule: {
      id: rule.id,
      code: rule.code,
      version: rule.version,
      method: rule.method,
      currency: effectiveCurrency,
      percentageRate: rule.percentageRate,
      fixedAmount: rule.fixedAmount,
      minimumFee,
      maximumFee,
      description: rule.description
    },
    quote,
    taxTotal: '0.00',
    totalDue: quote.amount,
    allowsOpsSubmit: buyerServiceFeeAllowsOpsSubmit(feeStatus)
  };
}

export async function projectHasVerifiedBuyerServiceFee<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(db: Database<TQueryResult, TFullSchema, TSchema>, projectId: string) {
  const [project] = await db
    .select({
      id: projects.id,
      budget: projects.budget,
      buyerServiceFeeStatus: projects.buyerServiceFeeStatus,
      buyerServiceFeeInvoiceId: projects.buyerServiceFeeInvoiceId
    })
    .from(projects)
    .where(eq(projects.id, projectId))
    .limit(1);
  if (!project) {
    return { paid: false as const, reason: 'not_found' as const };
  }
  if (project.buyerServiceFeeStatus === 'not_required_legacy') {
    return { paid: true as const, reason: 'legacy' as const };
  }
  if (project.buyerServiceFeeStatus !== 'paid' || !project.buyerServiceFeeInvoiceId) {
    return { paid: false as const, reason: 'unpaid' as const };
  }

  const [invoice] = await db
    .select()
    .from(platformInvoices)
    .where(
      and(
        eq(platformInvoices.id, project.buyerServiceFeeInvoiceId),
        eq(platformInvoices.projectId, projectId),
        eq(platformInvoices.purpose, 'BUYER_SERVICE_FEE'),
        inArray(platformInvoices.status, ['paid', 'partially_refunded'])
      )
    )
    .limit(1);
  if (!invoice) {
    return { paid: false as const, reason: 'invoice_missing' as const };
  }

  const [intent] = await db
    .select()
    .from(paymentIntents)
    .where(
      and(
        eq(paymentIntents.platformInvoiceId, invoice.id),
        eq(paymentIntents.projectId, projectId),
        inArray(paymentIntents.status, ['SUCCEEDED', 'PARTIALLY_REFUNDED'])
      )
    )
    .limit(1);
  if (!intent) {
    return { paid: false as const, reason: 'intent_unpaid' as const };
  }

  const currentBudget = parseProjectBudgetAmount(project.budget);
  const snapshot = (() => {
    try {
      const value: unknown = JSON.parse(invoice.pricingSnapshotJson);
      return value && typeof value === 'object' && !Array.isArray(value)
        ? value as { budgetText?: unknown; budgetCurrencyAware?: unknown; method?: unknown }
        : null;
    } catch {
      return null;
    }
  })();
  const unchangedHistoricalBudget = snapshot?.budgetCurrencyAware !== true
    && typeof snapshot?.budgetText === 'string'
    && snapshot.budgetText === project.budget;
  if (!unchangedHistoricalBudget) {
    if (typeof currentBudget === 'string' && invoice.referenceAmount && invoice.referenceAmount !== currentBudget) {
      return { paid: false as const, reason: 'budget_changed' as const };
    }
    if (snapshot?.budgetCurrencyAware === true) {
      const detected = parseProjectBudgetCurrency(project.budget);
      if ('error' in detected) {
        return { paid: false as const, reason: 'budget_changed' as const };
      }
      if (detected.currency && detected.currency !== invoice.currency) {
        const fixed = (snapshot as { method?: unknown }).method;
        if (fixed === 'PERCENTAGE_OF_REFERENCE' || fixed === 'TIERED_PERCENTAGE') {
          return { paid: false as const, reason: 'budget_changed' as const };
        }
      }
    }
  }

  return { paid: true as const, reason: 'verified' as const, invoice, intent };
}

/**
 * Reconciles a pending buyer service fee payment with Stripe on the server.
 * The Stripe webhook is the primary path, but it cannot reach localhost and can be delayed or
 * misconfigured. This asks Stripe directly (the browser is never trusted) and, only when Stripe
 * reports `succeeded`, applies the same idempotent success transition the webhook uses.
 */
export async function reconcileBuyerServiceFeeFromStripe<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(db: Database<TQueryResult, TFullSchema, TSchema>, projectId: string) {
  const candidates = await db
    .select({ intent: paymentIntents, invoiceStatus: platformInvoices.status })
    .from(paymentIntents)
    .innerJoin(platformInvoices, eq(platformInvoices.id, paymentIntents.platformInvoiceId))
    .where(
      and(
        eq(paymentIntents.projectId, projectId),
        eq(paymentIntents.purpose, 'BUYER_SERVICE_FEE'),
        eq(paymentIntents.providerId, 'stripe'),
        or(
          inArray(paymentIntents.status, ['CREATED', 'PENDING', 'REQUIRES_ACTION', 'PROCESSING', 'FAILED']),
          and(eq(paymentIntents.status, 'SUCCEEDED'), eq(platformInvoices.status, 'issued')),
          and(
            eq(paymentIntents.status, 'CANCELLED'),
            eq(paymentIntents.failureReason, 'Superseded by new fee quote')
          )
        )
      )
    )
    .orderBy(desc(paymentIntents.createdAt))
    .limit(20);

  const pending = candidates
    .map((row) => row.intent)
    .filter((intent) => intent.providerReference?.startsWith('pi_'));
  if (pending.length === 0) {
    return { status: 'nothing_pending' as const };
  }

  try {
    let remoteStatus: string | null = null;
    let rejected: SuccessResult | null = null;
    for (const intent of pending) {
      const remote = requireRemote(
        await retrieveStripePaymentIntent(intent.providerReference!),
        'PaymentIntent'
      );
      remoteStatus ??= remote.status;
      if (remote.status !== 'succeeded') continue;
      const result = await markPlatformPaymentSucceeded(db, intent.id, paymentIntentEvidence(remote));
      if (result.status === 'ok') {
        return { status: result.status, duplicate: result.duplicate };
      }
      rejected = result;
    }
    if (rejected) {
      return { status: rejected.status, duplicate: false };
    }
    return { status: 'not_succeeded' as const, remoteStatus };
  } catch {
    logPaymentError('buyer_fee_reconciliation_failed', { projectId });
    return { status: 'error' as const };
  }
}

const SUPERSEDED = 'Superseded by new fee quote';
const SUPERSEDED_CANCELED = 'Superseded by new fee quote; Stripe payment canceled';
const PAYMENT_IN_PROGRESS = 'A payment for this fee is already being prepared or processed. Please try again shortly.';

function buyerMetadata(intent: Intent, invoice: Invoice): Record<string, string> {
  return {
    blinkera_payment_intent_id: intent.id,
    blinkera_invoice_id: invoice.id,
    blinkera_public_reference: intent.publicReference ?? '',
    blinkera_purpose: 'BUYER_SERVICE_FEE',
    blinkera_organization_id: intent.payerOrganizationId,
    blinkera_project_id: intent.projectId ?? ''
  };
}

async function loadBuyerPaymentState(db: AnyPaymentDb, projectId: string) {
  const [project] = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);
  const invoices: Invoice[] = await db.select().from(platformInvoices)
    .where(and(
      eq(platformInvoices.projectId, projectId),
      eq(platformInvoices.purpose, 'BUYER_SERVICE_FEE')
    ))
    .orderBy(desc(platformInvoices.createdAt), desc(platformInvoices.id));
  const invoiceIds = invoices.map((invoice) => invoice.id);
  const intents: Intent[] = await db.select().from(paymentIntents)
    .where(or(
      and(
        eq(paymentIntents.projectId, projectId),
        eq(paymentIntents.purpose, 'BUYER_SERVICE_FEE')
      ),
      invoiceIds.length ? inArray(paymentIntents.platformInvoiceId, invoiceIds) : undefined
    ))
    .orderBy(desc(paymentIntents.createdAt), desc(paymentIntents.id));
  return { project: project as Project | undefined, invoices, intents };
}

function buyerStateVersion(state: Awaited<ReturnType<typeof loadBuyerPaymentState>>): string {
  return JSON.stringify({
    project: state.project
      ? [
          state.project.budget,
          state.project.buyerServiceFeeStatus,
          state.project.buyerServiceFeeInvoiceId
        ]
      : null,
    invoices: state.invoices.map((invoice) => [invoice.id, invoice.status, invoice.updatedAt]),
    intents: state.intents.map((intent) => [
      intent.id, intent.status, intent.providerReference, intent.checkoutSessionId, intent.updatedAt
    ])
  });
}

function creationInProgress(intent: Intent): boolean {
  return intent.status === 'CREATED'
    && !intent.providerReference
    && !intent.checkoutSessionId
    && !intent.failureReason
    && Date.now() - intent.updatedAt.getTime() < CREATION_LEASE_MS;
}

function remoteBuyerMismatch(
  intent: Intent,
  invoice: Invoice,
  remote: NonNullable<Awaited<ReturnType<typeof retrieveStripePaymentIntent>>>
): string | null {
  const expected = moneyToMinorUnits(invoice.total);
  return bindingMismatch(intent, 'payment_intent', remote.id, remote.metadata)
    ?? modeMismatch(remote.livemode, intent)
    ?? metadataMismatch(remote.metadata, intent)
    ?? (
      expected === null || remote.amount !== expected
      || remote.currency.toUpperCase() !== invoice.currency.toUpperCase()
        ? 'Stripe payment amount or currency does not match the invoice.'
        : null
    );
}

export async function createBuyerServiceFeePaymentIntent<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    organizationId: string;
    projectId: string;
    customerEmail?: string | null;
    confirmed: boolean;
  }
) {
  if (!input.confirmed) {
    return { status: 'invalid' as const, reason: 'Buyer must confirm the fee breakdown before payment.' };
  }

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
    permission: 'project:update',
    expectedKind: 'customer'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const quoted = await quoteBuyerServiceFeeForProject(db, input);
  if (quoted.status !== 'ok') {
    return quoted;
  }
  if (quoted.allowsOpsSubmit && quoted.project.buyerServiceFeeStatus === 'paid') {
    return { status: 'invalid' as const, reason: 'Buyer service fee is already paid for this project.' };
  }

  const scope = paymentScopeKey({ projectId: input.projectId, purpose: 'BUYER_SERVICE_FEE' });
  const state = await db.transaction(async (tx) => {
    await lockPaymentScope(tx, scope);
    return loadBuyerPaymentState(tx, input.projectId);
  });
  if (!state.project) return { status: 'not_found' as const };
  if (state.project.buyerServiceFeeStatus === 'paid') {
    return { status: 'invalid' as const, reason: 'Buyer service fee is already paid for this project.' };
  }
  if (state.intents.some((intent) => intent.status === 'DISPUTED')) {
    return {
      status: 'invalid' as const,
      reason: 'A payment for this project is disputed. Contact Blinkera support before paying again.'
    };
  }
  if (state.invoices.some((invoice) => ['paid', 'partially_refunded'].includes(invoice.status))) {
    return {
      status: 'invalid' as const,
      reason: 'A payment for this project has already been recorded. Contact Blinkera support before paying again.'
    };
  }

  const matchesQuote = (invoice: Invoice) =>
    invoice.referenceAmount === quoted.project.budgetAmount
    && invoice.pricingRuleId === quoted.rule.id
    && invoice.currency === quoted.quote.currency
    && invoice.total === quoted.totalDue;

  type Closure = { intentId: string; reason: string };
  const closures: Closure[] = [];
  const closeInvoices = new Set<string>();
  let reuse: { intent: Intent; invoice: Invoice; clientSecret: string } | null = null;
  let recover: { intent: Intent; invoice: Invoice } | null = null;

  const invalid = (reason: string) => ({ status: 'invalid' as const, reason });

  try {
    for (const invoice of state.invoices) {
      const open = invoice.status === 'draft' || invoice.status === 'issued';
      const intents = state.intents.filter((intent) => intent.platformInvoiceId === invoice.id);
      const relevant = intents.filter((intent) =>
        (open && !settledStatuses.includes(intent.status)
          && intent.status !== 'CANCELLED' && intent.status !== 'EXPIRED')
        || (intent.status === 'CANCELLED' && intent.failureReason === SUPERSEDED)
      );

      if (open && !matchesQuote(invoice)) closeInvoices.add(invoice.id);

      for (const intent of relevant) {
        if (intent.providerId !== 'stripe') {
          return invalid('An existing payment requires manual review before starting another payment.');
        }

        if (intent.method === 'stripe_checkout') {
          // Legacy hosted checkout for a project fee must be closed before creating another payment.
          if (intent.checkoutSessionId) {
            const session = await expireStripeCheckoutSession(intent.checkoutSessionId);
            if (session.payment_status === 'paid') {
              const result = await markPlatformPaymentSucceeded(db, intent.id, checkoutEvidence(session));
              return invalid(result.status === 'ok'
                ? 'Buyer service fee is already paid for this project.'
                : 'An existing payment requires manual review before starting another payment.');
            }
            if (session.status !== 'expired') return invalid(PAYMENT_IN_PROGRESS);
          } else if (creationInProgress(intent)) {
            return invalid(PAYMENT_IN_PROGRESS);
          } else if (intent.status === 'CREATED') {
            return invalid('An existing checkout requires manual review before starting another payment.');
          }
          closures.push({ intentId: intent.id, reason: SUPERSEDED_CANCELED });
          continue;
        }

        if (!intent.providerReference) {
          if (intent.status === 'CREATED') {
            if (creationInProgress(intent)) return invalid(PAYMENT_IN_PROGRESS);
            if (recover) {
              return invalid('An existing payment requires manual review before starting another payment.');
            }
            recover = { intent, invoice };
          }
          // Definite creation failures never returned a client secret to the buyer.
          continue;
        }

        const remote = requireRemote(
          await retrieveStripePaymentIntent(intent.providerReference),
          'PaymentIntent'
        );
        const mismatch = remoteBuyerMismatch(intent, invoice, remote);
        if (mismatch) {
          await db.transaction(async (tx) => {
            const context = await lockPayment(tx, intent.id);
            if (context) await recordPaymentReview(tx, context, mismatch, remote.id);
          });
          return invalid('An existing payment requires manual review before starting another payment.');
        }

        if (remote.status === 'succeeded') {
          const result = await markPlatformPaymentSucceeded(db, intent.id, paymentIntentEvidence(remote));
          return invalid(result.status === 'ok'
            ? 'Buyer service fee is already paid for this project.'
            : 'An existing payment requires manual review before starting another payment.');
        }
        if (remote.status === 'processing' || remote.status === 'requires_capture') {
          return invalid('Your payment is processing. Please wait for confirmation before starting another payment.');
        }
        if (remote.status === 'canceled') {
          closures.push({ intentId: intent.id, reason: SUPERSEDED_CANCELED });
          continue;
        }

        const payable = ['requires_payment_method', 'requires_confirmation', 'requires_action']
          .includes(remote.status);
        if (!payable) return invalid(PAYMENT_IN_PROGRESS);

        if (
          open
          && matchesQuote(invoice)
          && !reuse
          && !recover
          && intent.status !== 'CANCELLED'
          && remote.client_secret
        ) {
          reuse = { intent, invoice, clientSecret: remote.client_secret };
          continue;
        }

        const canceled = await cancelStripePaymentIntent(remote.id);
        if (canceled.status === 'succeeded') {
          const result = await markPlatformPaymentSucceeded(db, intent.id, paymentIntentEvidence(canceled));
          return invalid(result.status === 'ok'
            ? 'Buyer service fee is already paid for this project.'
            : 'An existing payment requires manual review before starting another payment.');
        }
        if (canceled.status !== 'canceled') {
          return invalid('Your payment is processing. Please wait for confirmation before starting another payment.');
        }
        closures.push({ intentId: intent.id, reason: SUPERSEDED_CANCELED });
      }
    }
  } catch {
    logPaymentError('buyer_fee_preparation_failed', { projectId: input.projectId });
    return invalid('Unable to verify the existing payment with Stripe. Please try again.');
  }

  // An unresolved creation is retried with its original idempotency key before any replacement.
  if (recover && reuse) {
    return invalid(PAYMENT_IN_PROGRESS);
  }

  const selectedReuse = reuse as { intent: Intent; invoice: Invoice; clientSecret: string } | null;
  const selectedRecover = recover as { intent: Intent; invoice: Invoice } | null;

  const reserved = await db.transaction(async (tx) => {
    await lockPaymentScope(tx, scope);
    await tx.select({ id: projects.id }).from(projects)
      .where(eq(projects.id, input.projectId)).for('no key update');
    const current = await loadBuyerPaymentState(tx, input.projectId);
    if (!current.project) return { kind: 'error' as const, result: { status: 'not_found' as const } };
    if (current.project.buyerServiceFeeStatus === 'paid') {
      return {
        kind: 'error' as const,
        result: invalid('Buyer service fee is already paid for this project.')
      };
    }
    if (buyerStateVersion(current) !== buyerStateVersion(state)) {
      return { kind: 'error' as const, result: invalid(PAYMENT_IN_PROGRESS) };
    }
    const freshQuote = await quoteBuyerServiceFeeForProject(tx, input);
    if (freshQuote.status !== 'ok') {
      return { kind: 'error' as const, result: freshQuote };
    }
    if (
      freshQuote.rule.id !== quoted.rule.id
      || freshQuote.totalDue !== quoted.totalDue
      || freshQuote.quote.currency !== quoted.quote.currency
      || freshQuote.project.budgetAmount !== quoted.project.budgetAmount
    ) {
      return {
        kind: 'error' as const,
        result: invalid('The service fee has changed. Review the current fee and confirm again.')
      };
    }

    const now = new Date();
    for (const closure of closures) {
      await tx.update(paymentIntents)
        .set({ status: 'CANCELLED', failureReason: closure.reason, updatedAt: now })
        .where(and(
          eq(paymentIntents.id, closure.intentId),
          inArray(paymentIntents.status, [
            'CREATED', 'PENDING', 'REQUIRES_ACTION', 'PROCESSING', 'FAILED', 'CANCELLED'
          ])
        ));
    }

    const keepInvoiceId = selectedReuse?.invoice.id ?? selectedRecover?.invoice.id ?? null;
    for (const invoice of current.invoices) {
      if (
        (invoice.status === 'draft' || invoice.status === 'issued')
        && invoice.id !== keepInvoiceId
      ) {
        // Every payable Stripe object belonging to these invoices was canceled above.
        closeInvoices.add(invoice.id);
      }
    }
    for (const invoiceId of closeInvoices) {
      if (invoiceId === keepInvoiceId) continue;
      await tx.update(platformInvoices)
        .set({ status: 'void', updatedAt: now })
        .where(and(
          eq(platformInvoices.id, invoiceId),
          inArray(platformInvoices.status, ['draft', 'issued'])
        ));
    }

    if (selectedReuse) {
      const [intent] = await tx.update(paymentIntents)
        .set({
          status: selectedReuse.intent.status === 'FAILED' || selectedReuse.intent.status === 'CREATED'
            ? 'PENDING'
            : selectedReuse.intent.status,
          updatedAt: now
        })
        .where(and(
          eq(paymentIntents.id, selectedReuse.intent.id),
          eq(paymentIntents.status, selectedReuse.intent.status)
        ))
        .returning();
      if (!intent) throw new Error('Payment state changed while reusing payment.');
      if (!(await projectHasPaidFee(tx, current.project))) {
        await tx.update(projects).set({
          buyerServiceFeeStatus: 'pending',
          buyerServiceFeeInvoiceId: selectedReuse.invoice.id,
          updatedAt: now
        }).where(eq(projects.id, input.projectId));
      }
      return { kind: 'reuse' as const, intent, invoice: selectedReuse.invoice };
    }

    if (selectedRecover) {
      const [intent] = await tx.update(paymentIntents)
        .set({ failureReason: null, updatedAt: now })
        .where(and(
          eq(paymentIntents.id, selectedRecover.intent.id),
          eq(paymentIntents.status, 'CREATED')
        ))
        .returning();
      if (!intent) throw new Error('Payment state changed while recovering payment.');
      return {
        kind: 'create' as const,
        intent,
        invoice: selectedRecover.invoice,
        retrying: true
      };
    }

    const [invoice] = await tx.insert(platformInvoices).values({
      invoiceNumber: invoiceNumber(),
      organizationId: input.organizationId,
      payerUserId: input.userId,
      projectId: input.projectId,
      purpose: 'BUYER_SERVICE_FEE',
      status: 'issued',
      currency: quoted.quote.currency,
      subtotal: quoted.quote.amount,
      taxTotal: quoted.taxTotal,
      total: quoted.totalDue,
      referenceAmount: quoted.project.budgetAmount,
      pricingRuleId: quoted.rule.id,
      pricingSnapshotJson: JSON.stringify({
        ...quoted.quote.snapshot,
        projectId: input.projectId,
        projectName: quoted.project.name,
        budgetText: quoted.project.budgetText,
        budgetCurrencyAware: true,
        pricingRuleVersion: quoted.rule.version
      }),
      description:
        quoted.rule.description
        || 'Blinkera service fee for analysis, planning, requirements structuring, and qualified provider discovery.',
      issuedAt: now,
      dueAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)
    }).returning();
    if (!invoice) throw new Error('Platform invoice could not be created.');

    await tx.insert(platformInvoiceLines).values({
      invoiceId: invoice.id,
      description: invoice.description,
      quantity: 1,
      unitAmount: quoted.quote.amount,
      lineTotal: quoted.quote.amount
    });

    const [intent] = await tx.insert(paymentIntents).values({
      platformInvoiceId: invoice.id,
      projectId: input.projectId,
      payerOrganizationId: input.organizationId,
      purpose: 'BUYER_SERVICE_FEE',
      publicReference: publicPaymentReference(),
      providerId: 'stripe',
      amount: quoted.quote.amount,
      currency: quoted.quote.currency,
      method: 'stripe_payment_element',
      status: 'CREATED',
      pricingSnapshotJson: withStripeCreation(invoice.pricingSnapshotJson, {
        mode,
        customerEmail: input.customerEmail ?? null
      }),
      createdByUserId: input.userId
    }).returning();
    if (!intent) throw new Error('Payment intent could not be created.');

    if (!(await projectHasPaidFee(tx, current.project))) {
      await tx.update(projects).set({
        buyerServiceFeeStatus: 'pending',
        buyerServiceFeeInvoiceId: invoice.id,
        updatedAt: now
      }).where(eq(projects.id, input.projectId));
    }
    return { kind: 'create' as const, intent, invoice, retrying: false };
  });

  if (reserved.kind === 'error') return reserved.result;
  if (reserved.kind === 'reuse') {
    return {
      status: 'ok' as const,
      clientSecret: selectedReuse!.clientSecret,
      payment: reserved.intent,
      invoice: reserved.invoice,
      quote: quoted.quote,
      publishableKey: readStripeEnvironment().STRIPE_PUBLISHABLE_KEY ?? null
    };
  }

  const { intent, invoice } = reserved;
  const creation = readStripeCreation(intent.pricingSnapshotJson);
  if (creation && creation.mode !== mode) {
    await db.update(paymentIntents)
      .set({
        failureReason: 'Payment creation mode differs from the current Stripe mode.',
        updatedAt: new Date()
      })
      .where(and(eq(paymentIntents.id, intent.id), eq(paymentIntents.status, 'CREATED')));
    return invalid('An existing payment requires manual review before starting another payment.');
  }

  const amountMinor = moneyToMinorUnits(invoice.total);
  const stripePi = amountMinor === null
    ? { error: 'Invoice amount is invalid.', ambiguous: reserved.retrying }
    : await createStripePaymentIntent({
        amountMinor,
        currency: invoice.currency,
        description: invoice.description,
        customerEmail: creation ? creation.customerEmail : input.customerEmail,
        idempotencyKey: `blinkera-payment-${intent.id}`,
        metadata: buyerMetadata(intent, invoice)
      });

  if ('error' in stripePi) {
    const ambiguous = Boolean(stripePi.ambiguous || reserved.retrying);
    await db.transaction(async (tx) => {
      const context = await lockPayment(tx, intent.id);
      if (!context) return;
      const current = context.intent;
      if (settledStatuses.includes(current.status) || current.status === 'CANCELLED') return;
      // A webhook may already have bound the Stripe object.
      if (current.providerReference) return;

      const now = new Date();
      await tx.update(paymentIntents).set({
        status: ambiguous ? 'CREATED' : 'FAILED',
        failureReason: truncate(stripePi.error),
        updatedAt: now
      }).where(and(eq(paymentIntents.id, intent.id), eq(paymentIntents.status, current.status)));

      if (!ambiguous) {
        await tx.update(platformInvoices)
          .set({ status: 'void', updatedAt: now })
          .where(and(eq(platformInvoices.id, invoice.id), eq(platformInvoices.status, 'issued')));
      }
      if (
        context.project
        && context.project.buyerServiceFeeInvoiceId === invoice.id
        && !(await projectHasPaidFee(tx, context.project))
      ) {
        await tx.update(projects)
          .set({ buyerServiceFeeStatus: ambiguous ? 'pending' : 'failed', updatedAt: now })
          .where(eq(projects.id, context.project.id));
      }
    });
    return invalid(stripePi.error);
  }

  const stored = await db.transaction(async (tx) => {
    const context = await lockPayment(tx, intent.id);
    if (!context) throw new Error('Payment intent disappeared during creation.');
    const current = context.intent;
    if (current.providerReference && current.providerReference !== stripePi.paymentIntentId) {
      throw new Error('Stripe PaymentIntent does not match the stored payment.');
    }
    const now = new Date();
    const [updated] = await tx.update(paymentIntents).set({
      providerReference: stripePi.paymentIntentId,
      status: current.status === 'CREATED' ? 'PENDING' : current.status,
      failureReason: current.status === 'CREATED' ? null : current.failureReason,
      updatedAt: now
    }).where(and(
      eq(paymentIntents.id, intent.id),
      eq(paymentIntents.status, current.status)
    )).returning();
    if (!updated) throw new Error('Payment state changed during creation.');

    if (
      context.project
      && context.project.buyerServiceFeeInvoiceId === invoice.id
      && !(await projectHasPaidFee(tx, context.project))
    ) {
      await tx.update(projects).set({
        buyerServiceFeeStatus: updated.status === 'FAILED' ? 'failed' : 'pending',
        buyerServiceFeeInvoiceId: invoice.id,
        updatedAt: now
      }).where(eq(projects.id, input.projectId));
    }
    return { updated, invoice: context.invoice };
  });

  if (
    stored.updated.status === 'SUCCEEDED'
    || settledStatuses.includes(stored.updated.status)
  ) {
    return invalid('Buyer service fee is already paid for this project.');
  }
  if (
    stored.updated.status === 'CANCELLED'
    || !stored.invoice
    || stored.invoice.status !== 'issued'
  ) {
    return invalid('The service fee has changed. Review the current fee and confirm again.');
  }

  // If recovery completed an older quote, cancel that object instead of exposing it.
  if (!matchesQuote(invoice)) {
    try {
      const canceled = await cancelStripePaymentIntent(stripePi.paymentIntentId);
      if (canceled.status === 'canceled') {
        await db.transaction(async (tx) => {
          const context = await lockPayment(tx, intent.id);
          if (!context || settledStatuses.includes(context.intent.status)) return;
          await tx.update(paymentIntents).set({
            status: 'CANCELLED',
            failureReason: SUPERSEDED_CANCELED,
            updatedAt: new Date()
          }).where(and(
            eq(paymentIntents.id, intent.id),
            eq(paymentIntents.status, context.intent.status)
          ));
          await tx.update(platformInvoices).set({ status: 'void', updatedAt: new Date() })
            .where(and(eq(platformInvoices.id, invoice.id), eq(platformInvoices.status, 'issued')));
        });
      }
    } catch {
      logPaymentError('superseded_payment_cancellation_failed', { paymentIntentId: intent.id });
    }
    return invalid('The service fee has changed. Review the current fee and confirm again.');
  }

  return {
    status: 'ok' as const,
    clientSecret: stripePi.clientSecret,
    payment: stored.updated,
    invoice,
    quote: quoted.quote,
    publishableKey: readStripeEnvironment().STRIPE_PUBLISHABLE_KEY ?? null
  };
}

export async function listLegacyUnpaidOpsProjects<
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
  const rows = await db
    .select({
      id: projects.id,
      name: projects.name,
      organizationId: projects.organizationId,
      status: projects.status,
      budget: projects.budget,
      buyerServiceFeeStatus: projects.buyerServiceFeeStatus,
      updatedAt: projects.updatedAt
    })
    .from(projects)
    .where(
      and(
        eq(projects.buyerServiceFeeStatus, 'not_required_legacy'),
        inArray(projects.status, ['approved', 'active', 'completed'])
      )
    )
    .orderBy(desc(projects.updatedAt))
    .limit(100);
  return { status: 'ok' as const, rows };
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
    permission: 'finance:self:read',
    expectedKind: ['customer', 'provider']
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }
  const roles = membership.role.split(',').map((role) => role.trim());
  if (!roles.some((role) => ['owner', 'admin', 'finance'].includes(role))) {
    return { status: 'forbidden' as const };
  }
  if (
    (input.purpose === 'BUYER_SERVICE_FEE' && membership.kind !== 'customer') ||
    (['PROVIDER_OPPORTUNITY_ACCESS', 'PROVIDER_SUBSCRIPTION'].includes(input.purpose) &&
      membership.kind !== 'provider')
  ) {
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
  if (rule.purpose !== input.purpose) {
    return { status: 'invalid' as const, reason: 'The pricing rule does not match the payment purpose.' };
  }
  if (rule.method === 'PERCENTAGE_OF_REFERENCE' || rule.method === 'TIERED_PERCENTAGE') {
    return {
      status: 'invalid' as const,
      reason: 'Percentage-based fees must be calculated from a stored project or approved invoice.'
    };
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

  const selectedRule = rule;
  const scope = `platform-checkout:${input.organizationId}:${input.purpose}`;

  // Reuse an equivalent unpaid checkout so repeated clicks do not create multiple payable sessions.
  const existing = await db.transaction(async (tx) => {
    await lockPaymentScope(tx, scope);
    const rows = await tx.select({ invoice: platformInvoices, intent: paymentIntents })
      .from(platformInvoices)
      .innerJoin(paymentIntents, eq(paymentIntents.platformInvoiceId, platformInvoices.id))
      .where(and(
        eq(platformInvoices.organizationId, input.organizationId),
        eq(platformInvoices.payerUserId, input.userId),
        eq(platformInvoices.purpose, input.purpose),
        eq(platformInvoices.pricingRuleId, selectedRule.id),
        eq(platformInvoices.status, 'issued'),
        eq(platformInvoices.currency, quote.currency),
        eq(platformInvoices.total, quote.amount),
        inArray(paymentIntents.status, ['CREATED', 'PENDING', 'REQUIRES_ACTION', 'PROCESSING'])
      ))
      .orderBy(desc(platformInvoices.createdAt));
    return rows;
  });

  for (const row of existing) {
    const previous = readStripeCreation(row.intent.pricingSnapshotJson);
    if (!row.intent.checkoutSessionId) {
      if (row.intent.status === 'CREATED') {
        if (creationInProgress(row.intent) || !previous) {
          return { status: 'invalid' as const, reason: PAYMENT_IN_PROGRESS };
        }
        const claimed = await db.transaction(async (tx) => {
          await lockPaymentScope(tx, scope);
          const context = await lockPayment(tx, row.intent.id);
          if (
            !context
            || context.intent.status !== 'CREATED'
            || context.intent.checkoutSessionId
            || creationInProgress(context.intent)
          ) return null;
          const [updated] = await tx.update(paymentIntents)
            .set({ failureReason: null, updatedAt: new Date() })
            .where(eq(paymentIntents.id, row.intent.id))
            .returning();
          return updated ?? null;
        });
        if (!claimed) return { status: 'invalid' as const, reason: PAYMENT_IN_PROGRESS };
        const recovered = await completeCheckoutCreation(db, claimed, row.invoice, true);
        if (recovered.status !== 'ok') {
          return { status: 'invalid' as const, reason: recovered.reason };
        }
        return {
          status: 'ok' as const,
          checkoutUrl: recovered.checkoutUrl,
          payment: recovered.payment,
          invoice: row.invoice,
          quote
        };
      }
      continue;
    }
    let session;
    try {
      session = requireRemote(
        await retrieveStripeCheckoutSession(row.intent.checkoutSessionId),
        'Checkout Session'
      );
    } catch {
      return {
        status: 'invalid' as const,
        reason: 'Unable to verify the existing checkout with Stripe. Please try again.'
      };
    }
    if (session.payment_status === 'paid' || session.status === 'complete') {
      return {
        status: 'invalid' as const,
        reason: 'An existing payment is awaiting confirmation. Please wait before starting another payment.'
      };
    }
    if (session.status === 'open' && session.url) {
      const sameDestination = !previous || (
        previous.successUrl === `${appUrl}${successPath}?ref=${encodeURIComponent(row.intent.publicReference ?? '')}&session_id={CHECKOUT_SESSION_ID}`
        && previous.cancelUrl === `${appUrl}${cancelPath}?ref=${encodeURIComponent(row.intent.publicReference ?? '')}`
      );
      if (
        sameDestination
        && session.livemode === (mode === 'live')
        && (session.currency_conversion?.amount_total ?? session.amount_total) === quote.amountMinor
        && (session.currency_conversion?.source_currency ?? session.currency)?.toUpperCase() === quote.currency.toUpperCase()
      ) {
        return {
          status: 'ok' as const,
          checkoutUrl: session.url,
          payment: row.intent,
          invoice: row.invoice,
          quote
        };
      }
      try {
        const expired = await expireStripeCheckoutSession(session.id);
        if (expired.status !== 'expired') {
          return { status: 'invalid' as const, reason: PAYMENT_IN_PROGRESS };
        }
      } catch {
        return {
          status: 'invalid' as const,
          reason: 'Unable to close the existing checkout with Stripe. Please try again.'
        };
      }
    }
    await db.transaction(async (tx) => {
      await lockPaymentScope(tx, scope);
      const context = await lockPayment(tx, row.intent.id);
      if (!context || settledStatuses.includes(context.intent.status)) return;
      await tx.update(paymentIntents).set({
        status: 'EXPIRED',
        failureReason: 'Stripe Checkout Session expired or ended',
        updatedAt: new Date()
      }).where(and(
        eq(paymentIntents.id, row.intent.id),
        eq(paymentIntents.status, context.intent.status)
      ));
      await tx.update(platformInvoices).set({ status: 'void', updatedAt: new Date() })
        .where(and(eq(platformInvoices.id, row.invoice.id), eq(platformInvoices.status, 'issued')));
    });
  }

  const reserved = await db.transaction(async (tx) => {
    await lockPaymentScope(tx, scope);
    const active = await tx.select({ id: paymentIntents.id })
      .from(platformInvoices)
      .innerJoin(paymentIntents, eq(paymentIntents.platformInvoiceId, platformInvoices.id))
      .where(and(
        eq(platformInvoices.organizationId, input.organizationId),
        eq(platformInvoices.payerUserId, input.userId),
        eq(platformInvoices.purpose, input.purpose),
        eq(platformInvoices.pricingRuleId, selectedRule.id),
        eq(platformInvoices.status, 'issued'),
        eq(platformInvoices.currency, quote.currency),
        eq(platformInvoices.total, quote.amount),
        inArray(paymentIntents.status, ['CREATED', 'PENDING', 'REQUIRES_ACTION', 'PROCESSING'])
      )).limit(1);
    if (active.length) return null;

    const [invoice] = await tx.insert(platformInvoices).values({
      invoiceNumber: invoiceNumber(),
      organizationId: input.organizationId,
      payerUserId: input.userId,
      purpose: input.purpose,
      status: 'issued',
      currency: quote.currency,
      subtotal: quote.amount,
      taxTotal: '0.00',
      total: quote.amount,
      pricingRuleId: selectedRule.id,
      pricingSnapshotJson: JSON.stringify(quote.snapshot),
      description: selectedRule.description || `Blinkera platform fee (${input.purpose})`,
      issuedAt: new Date(),
      dueAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    }).returning();
    if (!invoice) throw new Error('Platform invoice could not be created.');

    await tx.insert(platformInvoiceLines).values({
      invoiceId: invoice.id,
      description: invoice.description,
      quantity: 1,
      unitAmount: quote.amount,
      lineTotal: quote.amount
    });

    const reference = publicPaymentReference();
    const [intent] = await tx.insert(paymentIntents).values({
      platformInvoiceId: invoice.id,
      payerOrganizationId: input.organizationId,
      purpose: input.purpose,
      publicReference: reference,
      providerId: 'stripe',
      amount: quote.amount,
      currency: quote.currency,
      method: 'stripe_checkout',
      status: 'CREATED',
      pricingSnapshotJson: withStripeCreation(JSON.stringify(quote.snapshot), {
        mode,
        customerEmail: input.customerEmail ?? null,
        successUrl: `${appUrl}${successPath}?ref=${encodeURIComponent(reference)}&session_id={CHECKOUT_SESSION_ID}`,
        cancelUrl: `${appUrl}${cancelPath}?ref=${encodeURIComponent(reference)}`
      }),
      createdByUserId: input.userId
    }).returning();
    if (!intent) throw new Error('Payment intent could not be created.');
    return { invoice, intent };
  });

  if (!reserved) {
    return { status: 'invalid' as const, reason: PAYMENT_IN_PROGRESS };
  }
  const checkout = await completeCheckoutCreation(db, reserved.intent, reserved.invoice);
  if (checkout.status !== 'ok') {
    return { status: 'invalid' as const, reason: checkout.reason };
  }
  return {
    status: 'ok' as const,
    checkoutUrl: checkout.checkoutUrl,
    payment: checkout.payment,
    invoice: reserved.invoice,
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


type Intent = typeof paymentIntents.$inferSelect;
type Invoice = typeof platformInvoices.$inferSelect;
type Project = typeof projects.$inferSelect;
type PaymentNotification = Parameters<typeof createOrganizationNotifications>[1];

type PaymentEvidence = {
  kind: 'payment_intent' | 'checkout';
  objectId: string;
  providerPaymentRef: string | null;
  amount: number | null;
  amountReceived: number | null;
  currency: string | null;
  livemode: boolean | null;
  metadata: Record<string, string> | null;
  clientReferenceId?: string | null;
  eventLivemode?: boolean;
  eventObjectId?: string;
  eventMetadata?: Record<string, string> | null;
  eventPaymentRef?: string | null;
};

type PaymentContext = {
  intent: Intent;
  invoice: Invoice | null;
  project: Project | null;
};

type SuccessResult =
  | { status: 'ok'; intent: Intent; duplicate: boolean }
  | { status: 'not_found' }
  | { status: 'invalid'; reason: string }
  | { status: 'duplicate_payment'; reason: string };

const settledStatuses = ['SUCCEEDED', 'PARTIALLY_REFUNDED', 'REFUNDED', 'DISPUTED'];
const successFromStatuses = ['CREATED', 'PENDING', 'REQUIRES_ACTION', 'AUTHORIZED', 'PROCESSING', 'FAILED'];

function truncate(value: string, length = 500): string {
  return value.slice(0, length);
}

async function lockPayment(tx: AnyPaymentDb, intentId: string): Promise<PaymentContext | null> {
  if (!isPaymentUuid(intentId)) return null;
  const [initial] = await tx.select().from(paymentIntents).where(eq(paymentIntents.id, intentId)).limit(1);
  if (!initial) return null;
  await lockPaymentScope(tx, paymentScopeKey(initial));

  let project: Project | null = null;
  if (initial.projectId) {
    const [row] = await tx.select().from(projects)
      .where(eq(projects.id, initial.projectId)).for('no key update');
    project = row ?? null;
  }
  let invoice: Invoice | null = null;
  if (initial.platformInvoiceId) {
    const [row] = await tx.select().from(platformInvoices)
      .where(eq(platformInvoices.id, initial.platformInvoiceId)).for('no key update');
    invoice = row ?? null;
  }
  const [intent] = await tx.select().from(paymentIntents)
    .where(eq(paymentIntents.id, intentId)).for('no key update');
  if (!intent) return null;
  return { intent, invoice, project };
}

/** A paid project must not be downgraded by creation, decline, or cancellation of another attempt. */
async function projectHasPaidFee(tx: AnyPaymentDb, project: Project): Promise<boolean> {
  if (project.buyerServiceFeeStatus === 'paid' || project.buyerServiceFeeStatus === 'not_required_legacy') {
    return true;
  }
  const paid = await tx.select({ id: platformInvoices.id })
    .from(platformInvoices)
    .innerJoin(paymentIntents, eq(paymentIntents.platformInvoiceId, platformInvoices.id))
    .where(and(
      eq(platformInvoices.projectId, project.id),
      eq(platformInvoices.purpose, 'BUYER_SERVICE_FEE'),
      inArray(platformInvoices.status, ['paid', 'partially_refunded']),
      inArray(paymentIntents.status, ['SUCCEEDED', 'PARTIALLY_REFUNDED', 'DISPUTED'])
    ))
    .limit(1);
  return paid.length > 0;
}

function paymentIntentEvidence(
  remote: NonNullable<Awaited<ReturnType<typeof retrieveStripePaymentIntent>>>
): PaymentEvidence {
  return {
    kind: 'payment_intent',
    objectId: remote.id,
    providerPaymentRef: remote.id,
    amount: remote.amount,
    amountReceived: remote.amount_received,
    currency: remote.currency,
    livemode: remote.livemode,
    metadata: remote.metadata ?? null
  };
}

function checkoutEvidence(
  remote: NonNullable<Awaited<ReturnType<typeof retrieveStripeCheckoutSession>>>
): PaymentEvidence {
  const conversion = remote.currency_conversion;
  return {
    kind: 'checkout',
    objectId: remote.id,
    providerPaymentRef: stripeObjectId(remote.payment_intent),
    amount: conversion ? conversion.amount_total : remote.amount_total,
    amountReceived: conversion ? conversion.amount_total : remote.amount_total,
    currency: conversion ? conversion.source_currency : remote.currency,
    livemode: remote.livemode,
    metadata: remote.metadata ?? null,
    clientReferenceId: remote.client_reference_id
  };
}

function metadataMismatch(
  metadata: Record<string, string> | null | undefined,
  intent: Intent
): string | null {
  if (!metadata) return null;
  const expected: Record<string, string | null> = {
    blinkera_payment_intent_id: intent.id,
    blinkera_invoice_id: intent.platformInvoiceId,
    blinkera_purpose: intent.purpose,
    blinkera_organization_id: intent.payerOrganizationId,
    blinkera_project_id: intent.projectId
  };
  for (const [key, value] of Object.entries(expected)) {
    if (metadata[key] !== undefined && metadata[key] !== value) {
      return `Stripe metadata ${key} does not match the local payment.`;
    }
  }
  return null;
}

function modeMismatch(livemode: boolean | null | undefined, intent?: Intent): string | null {
  const mode = resolveStripeOperationalMode();
  if (mode === 'disabled') return 'Stripe is not configured.';
  if (typeof livemode !== 'boolean' || livemode !== (mode === 'live')) {
    return 'Stripe mode does not match the configured payment mode.';
  }
  const creation = intent ? readStripeCreation(intent.pricingSnapshotJson) : null;
  if (creation && creation.mode !== mode) {
    return 'Stripe mode does not match the mode in which the payment was created.';
  }
  return null;
}

function bindingMismatch(
  intent: Intent,
  kind: 'payment_intent' | 'checkout',
  objectId: string,
  metadata: Record<string, string> | null | undefined,
  clientReferenceId?: string | null
): string | null {
  if (intent.providerId !== 'stripe') return 'Local payment is not a Stripe payment.';
  if (kind === 'checkout') {
    if (intent.method !== 'stripe_checkout') return 'Stripe Checkout Session does not match the payment method.';
    if (clientReferenceId && clientReferenceId !== intent.id) {
      return 'Stripe Checkout client reference does not match the local payment.';
    }
    if (intent.checkoutSessionId) {
      return intent.checkoutSessionId === objectId
        ? null
        : 'Stripe Checkout Session does not match the stored Checkout Session.';
    }
    if (intent.providerReference) {
      return 'Stripe Checkout Session does not match the stored payment reference.';
    }
  } else {
    if (intent.method !== 'stripe_payment_element') {
      return 'Stripe PaymentIntent does not match the payment method.';
    }
    if (intent.providerReference) {
      return intent.providerReference === objectId
        ? null
        : 'Stripe PaymentIntent does not match the stored PaymentIntent.';
    }
  }

  // The creating request may not yet have stored the Stripe identifier.
  // Bind only when Stripe's own object carries both local identifiers.
  if (
    metadata?.blinkera_payment_intent_id === intent.id
    && intent.platformInvoiceId
    && metadata.blinkera_invoice_id === intent.platformInvoiceId
  ) {
    return null;
  }
  return 'Stripe object is not bound to the local payment.';
}

function localConsistencyMismatch(context: PaymentContext): string | null {
  const { intent, invoice, project } = context;
  if (!invoice) return 'Local payment has no platform invoice.';
  if (
    invoice.organizationId !== intent.payerOrganizationId
    || invoice.purpose !== intent.purpose
  ) {
    return 'Local payment does not match its invoice.';
  }
  if (intent.purpose === 'BUYER_SERVICE_FEE' && (intent.projectId || invoice.projectId)) {
    if (!intent.projectId || invoice.projectId !== intent.projectId || !project) {
      return 'Local payment does not match its project.';
    }
    if (project.organizationId !== intent.payerOrganizationId) {
      return 'Local payment organization does not match its project.';
    }
  }
  const intentAmount = moneyToMinorUnits(intent.amount);
  const invoiceAmount = moneyToMinorUnits(invoice.total);
  if (
    intentAmount === null || intentAmount <= 0 || intentAmount !== invoiceAmount
    || intent.currency.toUpperCase() !== invoice.currency.toUpperCase()
  ) {
    return 'Local payment amount or currency does not match its invoice.';
  }
  return null;
}

function evidenceMismatch(context: PaymentContext, evidence: PaymentEvidence): string | null {
  const { intent, invoice } = context;
  const local = localConsistencyMismatch(context);
  if (local) return local;
  const binding = bindingMismatch(
    intent, evidence.kind, evidence.objectId, evidence.metadata, evidence.clientReferenceId
  );
  if (binding) return binding;
  const mode = modeMismatch(evidence.livemode, intent);
  if (mode) return mode;
  if (evidence.eventLivemode !== undefined) {
    const eventMode = modeMismatch(evidence.eventLivemode, intent);
    if (eventMode) return eventMode;
  }
  if (evidence.eventObjectId !== undefined && evidence.eventObjectId !== evidence.objectId) {
    return 'Stripe event object does not match the retrieved object.';
  }
  const metadata = metadataMismatch(evidence.metadata, intent)
    ?? metadataMismatch(evidence.eventMetadata, intent);
  if (metadata) return metadata;

  const expected = moneyToMinorUnits(invoice!.total);
  if (
    expected === null
    || evidence.amount !== expected
    || evidence.amountReceived !== expected
  ) {
    return 'Stripe payment amount does not match the invoice.';
  }
  if (!evidence.currency || evidence.currency.toUpperCase() !== invoice!.currency.toUpperCase()) {
    return 'Stripe payment currency does not match the invoice.';
  }
  if (evidence.kind === 'checkout') {
    if (!evidence.providerPaymentRef) return 'Stripe Checkout Session has no PaymentIntent.';
    if (
      evidence.eventPaymentRef
      && evidence.eventPaymentRef !== evidence.providerPaymentRef
    ) {
      return 'Stripe event PaymentIntent does not match the Checkout Session.';
    }
    if (
      intent.providerReference?.startsWith('pi_')
      && intent.providerReference !== evidence.providerPaymentRef
    ) {
      return 'Stripe Checkout PaymentIntent does not match the stored PaymentIntent.';
    }
  }
  return null;
}

async function recordPaymentReview(
  tx: AnyPaymentDb,
  context: PaymentContext,
  reason: string,
  reference?: string | null,
  evidence?: PaymentEvidence
) {
  const { intent } = context;
  const externalReference = truncate(
    reference ?? intent.providerReference ?? intent.checkoutSessionId ?? intent.id,
    160
  );
  const notes = truncate(`Automatic Stripe review: ${reason}`, 1000);
  const [existing] = await tx.select({ id: reconciliationRecords.id })
    .from(reconciliationRecords)
    .where(and(
      eq(reconciliationRecords.source, 'stripe_webhook'),
      eq(reconciliationRecords.externalReference, externalReference),
      eq(reconciliationRecords.internalPaymentIntentId, intent.id),
      eq(reconciliationRecords.notes, notes)
    ))
    .limit(1);
  if (!existing) {
    let amount = intent.amount;
    if (
      evidence && typeof evidence.amount === 'number'
      && Number.isSafeInteger(evidence.amount) && evidence.amount >= 0
    ) {
      try {
        amount = minorUnitsToMoney(evidence.amount);
      } catch {
        amount = intent.amount;
      }
    }
    await tx.insert(reconciliationRecords).values({
      source: 'stripe_webhook',
      externalReference,
      internalPaymentIntentId: intent.id,
      amount,
      currency: (evidence?.currency ?? intent.currency).toUpperCase().slice(0, 3),
      status: 'unmatched',
      notes,
      createdByUserId: intent.createdByUserId
    });
  }
  logPaymentError('payment_manual_review', { paymentIntentId: intent.id, reason });
}

async function applySuccess(
  tx: AnyPaymentDb,
  intentId: string,
  evidence: PaymentEvidence,
  notifications: PaymentNotification[]
): Promise<SuccessResult> {
  const context = await lockPayment(tx, intentId);
  if (!context) return { status: 'not_found' as const };
  const { intent, invoice, project } = context;

  const mismatch = evidenceMismatch(context, evidence);
  if (mismatch) {
    await recordPaymentReview(tx, context, mismatch, evidence.objectId, evidence);
    return { status: 'invalid' as const, reason: mismatch };
  }
  const currentInvoice = invoice!;

  // A different local payment must never be fulfilled by the same Stripe object.
  const providerRef = evidence.providerPaymentRef!;
  const shared = await tx.select({ id: paymentIntents.id })
    .from(paymentIntents)
    .where(and(
      eq(paymentIntents.providerId, 'stripe'),
      eq(paymentIntents.providerReference, providerRef)
    ));
  if (shared.some((row) => row.id !== intent.id)) {
    const reason = 'Stripe PaymentIntent is already associated with another local payment.';
    await recordPaymentReview(tx, context, reason, providerRef, evidence);
    return { status: 'invalid' as const, reason };
  }

  const repairing = intent.status === 'SUCCEEDED';
  if (settledStatuses.includes(intent.status) && !repairing) {
    return { status: 'ok' as const, intent, duplicate: true };
  }

  if (repairing) {
    if (['refunded', 'partially_refunded', 'void'].includes(currentInvoice.status)) {
      return { status: 'ok' as const, intent, duplicate: true };
    }
    const projectNeedsRepair = Boolean(
      project && intent.purpose === 'BUYER_SERVICE_FEE'
      && project.buyerServiceFeeStatus !== 'paid'
      && project.buyerServiceFeeStatus !== 'refunded'
      && project.buyerServiceFeeStatus !== 'not_required_legacy'
    );
    if (currentInvoice.status === 'paid' && !projectNeedsRepair) {
      return { status: 'ok' as const, intent, duplicate: true };
    }
  } else if (!successFromStatuses.includes(intent.status)) {
    const reason = `Cannot transition ${intent.status} → SUCCEEDED`;
    await recordPaymentReview(tx, context, reason, providerRef, evidence);
    return { status: 'invalid' as const, reason };
  }

  const invoicePayments = await tx.select().from(paymentIntents)
    .where(eq(paymentIntents.platformInvoiceId, currentInvoice.id));
  const otherInvoicePayment = invoicePayments.some(
    (row) => row.id !== intent.id && settledStatuses.includes(row.status)
  );

  let otherProjectPayment = false;
  if (project && intent.purpose === 'BUYER_SERVICE_FEE') {
    if (
      project.buyerServiceFeeStatus === 'paid'
      && project.buyerServiceFeeInvoiceId
      && project.buyerServiceFeeInvoiceId !== currentInvoice.id
    ) {
      otherProjectPayment = true;
    }
    const others = await tx.select({ id: platformInvoices.id })
      .from(platformInvoices)
      .where(and(
        eq(platformInvoices.projectId, project.id),
        eq(platformInvoices.purpose, 'BUYER_SERVICE_FEE'),
        inArray(platformInvoices.status, ['paid', 'partially_refunded'])
      ));
    if (others.some((row) => row.id !== currentInvoice.id)) {
      // A previous paid invoice for a different budget could exist only in historical data.
      // Preserve the current entitlement and send the additional charge to manual review.
      otherProjectPayment = true;
    }
  }

  if (otherInvoicePayment || otherProjectPayment) {
    const reason = 'Additional successful payment requires manual review; the existing entitlement was preserved.';
    await recordPaymentReview(tx, context, reason, providerRef, evidence);
    if (!repairing) {
      await tx.update(paymentIntents).set({
        providerReference: providerRef,
        checkoutSessionId: evidence.kind === 'checkout' ? evidence.objectId : intent.checkoutSessionId,
        failureReason: reason,
        updatedAt: new Date()
      }).where(and(eq(paymentIntents.id, intent.id), eq(paymentIntents.status, intent.status)));
    }
    return { status: 'duplicate_payment' as const, reason };
  }

  const payable = currentInvoice.status === 'issued'
    || (repairing && currentInvoice.status === 'paid');
  if (!payable) {
    const reason = `Invoice status ${currentInvoice.status} is not payable.`;
    await recordPaymentReview(tx, context, reason, providerRef, evidence);
    return { status: 'invalid' as const, reason };
  }
  if (
    currentInvoice.status === 'paid' && !repairing
  ) {
    const reason = 'Invoice is already paid.';
    await recordPaymentReview(tx, context, reason, providerRef, evidence);
    return { status: 'duplicate_payment' as const, reason };
  }

  const now = new Date();
  const [updated] = await tx.update(paymentIntents)
    .set({
      status: 'SUCCEEDED',
      providerReference: providerRef,
      checkoutSessionId: evidence.kind === 'checkout' ? evidence.objectId : intent.checkoutSessionId,
      failureReason: null,
      confirmedAt: intent.confirmedAt ?? now,
      updatedAt: now
    })
    .where(and(eq(paymentIntents.id, intent.id), eq(paymentIntents.status, intent.status)))
    .returning();
  if (!updated) throw new Error('Payment state changed during fulfillment.');

  if (currentInvoice.status !== 'paid') {
    const [paidInvoice] = await tx.update(platformInvoices)
      .set({ status: 'paid', paidAt: currentInvoice.paidAt ?? now, updatedAt: now })
      .where(and(
        eq(platformInvoices.id, currentInvoice.id),
        eq(platformInvoices.status, currentInvoice.status)
      ))
      .returning({ id: platformInvoices.id });
    if (!paidInvoice) throw new Error('Invoice state changed during fulfillment.');
  }

  if (project && intent.purpose === 'BUYER_SERVICE_FEE') {
    await tx.update(projects)
      .set({
        buyerServiceFeeStatus: 'paid',
        buyerServiceFeePaidAt: intent.confirmedAt ?? now,
        buyerServiceFeeInvoiceId: currentInvoice.id,
        updatedAt: now
      })
      .where(eq(projects.id, project.id));
  }

  notifications.push({
    organizationId: intent.payerOrganizationId,
    kind: 'payment_updated',
    title: 'Platform payment received',
    body: `Blinkera received your platform fee (${intent.amount} ${intent.currency}). This is not a project budget payment.`,
    href: intent.projectId ? `/projects/${intent.projectId}` : '/billing'
  });

  return { status: 'ok' as const, intent: updated, duplicate: false };
}

async function sendPaymentNotifications(db: AnyPaymentDb, notifications: PaymentNotification[]) {
  for (const notification of notifications) {
    try {
      await createOrganizationNotifications(db, notification);
    } catch {
      logPaymentError('payment_notification_failed', { organizationId: notification.organizationId });
    }
  }
}

async function markPlatformPaymentSucceeded(
  db: AnyPaymentDb,
  intentId: string,
  evidence: PaymentEvidence
): Promise<SuccessResult> {
  const notifications: PaymentNotification[] = [];
  const result = await db.transaction((tx) => applySuccess(tx, intentId, evidence, notifications));
  await sendPaymentNotifications(db, notifications);
  return result;
}

type FailureCheck = {
  kind: 'payment_intent' | 'checkout';
  objectId: string;
  metadata: Record<string, string> | null;
  eventMetadata?: Record<string, string> | null;
  clientReferenceId?: string | null;
  livemode: boolean | null;
  eventLivemode: boolean;
};

async function applyFailure(
  tx: AnyPaymentDb,
  intentId: string,
  reason: string,
  canceled: boolean,
  check: FailureCheck
) {
  const context = await lockPayment(tx, intentId);
  if (!context) return { status: 'not_found' as const };
  const { intent, project } = context;
  const mismatch =
    bindingMismatch(intent, check.kind, check.objectId, check.metadata, check.clientReferenceId)
    ?? modeMismatch(check.livemode, intent)
    ?? modeMismatch(check.eventLivemode, intent)
    ?? metadataMismatch(check.metadata, intent)
    ?? metadataMismatch(check.eventMetadata, intent);
  if (mismatch) {
    await recordPaymentReview(tx, context, mismatch, check.objectId);
    return { status: 'invalid' as const, reason: mismatch };
  }
  if (settledStatuses.includes(intent.status) || intent.status === 'CANCELLED' || intent.status === 'EXPIRED') {
    return { status: 'ok' as const, intent, duplicate: true };
  }

  const nextStatus = canceled ? 'CANCELLED' : 'FAILED';
  const [updated] = await tx.update(paymentIntents)
    .set({
      status: nextStatus,
      failureReason: truncate(reason),
      ...(check.kind === 'checkout'
        ? {
            checkoutSessionId: check.objectId,
            providerReference: intent.providerReference ?? check.objectId
          }
        : { providerReference: check.objectId }),
      updatedAt: new Date()
    })
    .where(and(eq(paymentIntents.id, intent.id), eq(paymentIntents.status, intent.status)))
    .returning();
  if (!updated) throw new Error('Payment state changed during failure handling.');

  if (project && intent.purpose === 'BUYER_SERVICE_FEE') {
    const isCurrent =
      !project.buyerServiceFeeInvoiceId
      || project.buyerServiceFeeInvoiceId === intent.platformInvoiceId;
    if (
      isCurrent
      && project.buyerServiceFeeStatus !== 'refunded'
      && !(await projectHasPaidFee(tx, project))
    ) {
      await tx.update(projects)
        .set({ buyerServiceFeeStatus: 'failed', updatedAt: new Date() })
        .where(and(
          eq(projects.id, project.id),
          eq(projects.buyerServiceFeeStatus, project.buyerServiceFeeStatus)
        ));
    }
  }
  return { status: 'ok' as const, intent: updated, duplicate: false };
}

type ReversalEvidence = {
  chargeId: string;
  paymentIntentId: string;
  amount: number;
  amountRefunded: number;
  currency: string;
  livemode: boolean;
  eventLivemode: boolean;
  disputes: Array<{ id: string; status: string; amount: number; currency: string; livemode: boolean }>;
  initialSuccess: PaymentEvidence | null;
  checkoutSessionId: string | null;
};

const activeDisputeStatuses = new Set([
  'needs_response', 'under_review', 'lost', 'appeal_needs_response', 'appeal_under_review'
]);

async function applyReversal(
  tx: AnyPaymentDb,
  intentId: string,
  reversal: ReversalEvidence,
  notifications: PaymentNotification[]
): Promise<{ status: string; reason?: string }> {
  let context = await lockPayment(tx, intentId);
  if (!context) return { status: 'not_found' };

  const initial = context.intent;
  const modeError = modeMismatch(reversal.livemode, initial)
    ?? modeMismatch(reversal.eventLivemode, initial);
  if (modeError) {
    await recordPaymentReview(tx, context, modeError, reversal.chargeId);
    return { status: 'invalid', reason: modeError };
  }

  if (!settledStatuses.includes(initial.status)) {
    if (reversal.initialSuccess) {
      const applied = await applySuccess(tx, intentId, reversal.initialSuccess, notifications);
      if (applied.status !== 'ok') {
        return { status: applied.status, reason: 'reason' in applied ? applied.reason : undefined };
      }
      context = await lockPayment(tx, intentId);
      if (!context) return { status: 'not_found' };
    } else {
      const reason = 'Refund or dispute received for a payment that is not recorded as successful.';
      await recordPaymentReview(tx, context, reason, reversal.chargeId);
      return { status: 'invalid', reason };
    }
  }

  const { intent, invoice, project } = context;
  const expected = moneyToMinorUnits(intent.amount);
  let mismatch: string | null = localConsistencyMismatch(context);
  if (intent.providerId !== 'stripe' || intent.providerReference !== reversal.paymentIntentId) {
    mismatch = 'Refund or dispute does not match the stored Stripe payment.';
  } else if (
    expected === null
    || reversal.amount !== expected
    || reversal.currency.toUpperCase() !== intent.currency.toUpperCase()
    || !Number.isSafeInteger(reversal.amountRefunded)
    || reversal.amountRefunded < 0
    || reversal.amountRefunded > reversal.amount
  ) {
    mismatch = 'Refund or dispute amount or currency does not match the local payment.';
  } else if (reversal.disputes.some((dispute) =>
    dispute.livemode !== reversal.livemode
    || dispute.currency.toUpperCase() !== reversal.currency.toUpperCase()
    || !Number.isSafeInteger(dispute.amount)
    || dispute.amount < 0
    || dispute.amount > reversal.amount
  )) {
    mismatch = 'Stripe dispute does not match the payment.';
  }
  if (mismatch || !invoice) {
    const reason = mismatch ?? 'Local payment has no platform invoice.';
    await recordPaymentReview(tx, context, reason, reversal.chargeId);
    return { status: 'invalid', reason };
  }

  // Duplicate charges were never granted an entitlement. Refunding them must not
  // revoke the entitlement granted by the original payment.
  const siblings = await tx.select().from(paymentIntents)
    .where(eq(paymentIntents.platformInvoiceId, invoice.id));
  const otherSettled = siblings.some(
    (row) => row.id !== intent.id && settledStatuses.includes(row.status)
  );
  if (otherSettled) {
    const reason = 'Refund or dispute for a payment sharing an invoice requires manual review.';
    await recordPaymentReview(tx, context, reason, reversal.chargeId);
    return { status: 'invalid', reason };
  }
  if (!['paid', 'partially_refunded', 'refunded'].includes(invoice.status)) {
    const reason = `Refund or dispute received for invoice status ${invoice.status}.`;
    await recordPaymentReview(tx, context, reason, reversal.chargeId);
    return { status: 'invalid', reason };
  }

  const fullRefund = reversal.amountRefunded === reversal.amount && reversal.amount > 0;
  const partialRefund = reversal.amountRefunded > 0 && !fullRefund;
  const disputed = reversal.disputes.some((dispute) => activeDisputeStatuses.has(dispute.status));

  // A stale or failed-refund observation must not silently restore a fully refunded entitlement.
  if (intent.status === 'REFUNDED' && !fullRefund) {
    const reason = 'Stripe reports a change to a fully refunded payment; manual review is required.';
    await recordPaymentReview(tx, context, reason, reversal.chargeId);
    return { status: 'invalid', reason };
  }

  const nextPayment = fullRefund
    ? 'REFUNDED'
    : disputed
      ? 'DISPUTED'
      : partialRefund
        ? 'PARTIALLY_REFUNDED'
        : 'SUCCEEDED';
  const nextInvoice = fullRefund
    ? 'refunded'
    : partialRefund
      ? 'partially_refunded'
      : 'paid';

  const now = new Date();
  if (intent.status !== nextPayment) {
    const [updated] = await tx.update(paymentIntents)
      .set({ status: nextPayment, updatedAt: now })
      .where(and(eq(paymentIntents.id, intent.id), eq(paymentIntents.status, intent.status)))
      .returning({ id: paymentIntents.id });
    if (!updated) throw new Error('Payment state changed during refund or dispute handling.');
  }
  if (invoice.status !== nextInvoice) {
    const [updated] = await tx.update(platformInvoices)
      .set({ status: nextInvoice, updatedAt: now })
      .where(and(eq(platformInvoices.id, invoice.id), eq(platformInvoices.status, invoice.status)))
      .returning({ id: platformInvoices.id });
    if (!updated) throw new Error('Invoice state changed during refund or dispute handling.');
  }

  if (
    project
    && intent.purpose === 'BUYER_SERVICE_FEE'
    && project.buyerServiceFeeInvoiceId === invoice.id
    && project.buyerServiceFeeStatus !== 'not_required_legacy'
  ) {
    const nextProject = fullRefund ? 'refunded' : disputed ? 'failed' : 'paid';
    if (project.buyerServiceFeeStatus !== nextProject) {
      await tx.update(projects)
        .set({ buyerServiceFeeStatus: nextProject, updatedAt: now })
        .where(and(
          eq(projects.id, project.id),
          eq(projects.buyerServiceFeeStatus, project.buyerServiceFeeStatus)
        ));
    }
  }

  // Keep matching local refund requests in sync only when Stripe confirms the cumulative amount.
  if (reversal.amountRefunded > 0) {
    const localRefunds = await tx.select().from(refunds)
      .where(eq(refunds.paymentIntentId, intent.id));
    const succeededLocal = localRefunds
      .filter((row) => row.status === 'succeeded')
      .reduce((sum, row) => sum + (moneyToMinorUnits(row.amount) ?? 0), 0);
    if (succeededLocal > reversal.amountRefunded) {
      await recordPaymentReview(
        tx, context, 'Local refund records exceed the amount refunded by Stripe.', reversal.chargeId
      );
    }
  }

  if (intent.status !== nextPayment) {
    const title = fullRefund
      ? 'Platform payment refunded'
      : disputed
        ? 'Platform payment disputed'
        : partialRefund
          ? 'Platform payment partially refunded'
          : 'Platform payment restored';
    notifications.push({
      organizationId: intent.payerOrganizationId,
      kind: disputed ? 'dispute_updated' : 'payment_updated',
      title,
      body: `${title} (${intent.amount} ${intent.currency}). This concerns a Blinkera platform fee only.`,
      href: intent.projectId ? `/projects/${intent.projectId}` : '/billing'
    });
  }

  return {
    status: fullRefund
      ? 'refunded'
      : disputed
        ? 'disputed'
        : partialRefund
          ? 'partially_refunded'
          : 'paid'
  };
}


type StripeEvent = Exclude<ReturnType<typeof constructStripeWebhookEvent>, { error: string }>;

type PreparedWebhook =
  | { action: 'none'; intentId: string | null; outcome: string }
  | { action: 'review'; intentId: string | null; outcome: string; reason: string; reference: string | null }
  | { action: 'success'; intentId: string; evidence: PaymentEvidence }
  | { action: 'failure'; intentId: string; reason: string; canceled: boolean; check: FailureCheck }
  | { action: 'reversal'; intentId: string; reversal: ReversalEvidence };

type EventObject = {
  id?: string;
  payment_status?: string;
  payment_intent?: unknown;
  charge?: unknown;
  metadata?: Record<string, string> | null;
  client_reference_id?: string | null;
  last_payment_error?: { message?: string } | null;
  livemode?: boolean;
};

const reversalEvents = new Set([
  'charge.refunded',
  'charge.refund.updated',
  'refund.created',
  'refund.updated',
  'refund.failed',
  'charge.dispute.created',
  'charge.dispute.updated',
  'charge.dispute.closed',
  'charge.dispute.funds_withdrawn',
  'charge.dispute.funds_reinstated'
]);

async function findIntentByReference(db: AnyPaymentDb, reference: string | null): Promise<Intent | null> {
  if (!reference) return null;
  const rows = await db.select().from(paymentIntents).where(and(
    eq(paymentIntents.providerId, 'stripe'),
    or(
      eq(paymentIntents.providerReference, reference),
      eq(paymentIntents.checkoutSessionId, reference)
    )
  )).limit(2);
  if (rows.length > 1) {
    throw new Error('Multiple local payments reference the same Stripe object.');
  }
  return rows[0] ?? null;
}

async function findIntentById(db: AnyPaymentDb, id: unknown): Promise<Intent | null> {
  if (!isPaymentUuid(id)) return null;
  const [row] = await db.select().from(paymentIntents).where(eq(paymentIntents.id, id)).limit(1);
  return row ?? null;
}

function requireRemote<T>(value: T | null, description: string): T {
  if (!value) {
    throw new Error(`Unable to retrieve Stripe ${description}.`);
  }
  return value;
}

async function prepareCheckoutSuccess(
  intent: Intent,
  sessionId: string,
  event: StripeEvent,
  object: EventObject
): Promise<PreparedWebhook> {
  const latest = requireRemote(await retrieveStripeCheckoutSession(sessionId), 'Checkout Session');
  if (latest.payment_status !== 'paid') {
    if (event.type === 'checkout.session.async_payment_succeeded' || object.payment_status === 'paid') {
      // The signed event and current Stripe state disagree. Retry rather than grant access.
      throw new Error('Stripe Checkout Session is not currently confirmed as paid.');
    }
    return { action: 'none', intentId: intent.id, outcome: 'not_paid_yet' };
  }
  const evidence = checkoutEvidence(latest);
  evidence.eventLivemode = event.livemode;
  if (object.id && (object.id.startsWith('cs_'))) {
    evidence.eventObjectId = object.id;
    evidence.eventMetadata = object.metadata ?? null;
    evidence.eventPaymentRef = stripeObjectId(object.payment_intent);
    if (object.client_reference_id && object.client_reference_id !== intent.id) {
      return {
        action: 'review',
        intentId: intent.id,
        outcome: 'invalid',
        reason: 'Stripe event client reference does not match the local payment.',
        reference: sessionId
      };
    }
  }
  return { action: 'success', intentId: intent.id, evidence };
}

async function prepareReversal(
  db: AnyPaymentDb,
  event: StripeEvent,
  object: EventObject
): Promise<PreparedWebhook> {
  let chargeId: string | null = null;
  let paymentIntentId = stripeObjectId(object.payment_intent);

  if (event.type === 'charge.refunded') {
    chargeId = object.id ?? null;
  } else if (event.type.startsWith('charge.dispute.')) {
    const disputeId = object.id;
    if (!disputeId) return { action: 'none', intentId: null, outcome: 'ignored' };
    const dispute = await retrieveStripeDispute(disputeId);
    chargeId = stripeObjectId(dispute.charge);
    paymentIntentId = stripeObjectId(dispute.payment_intent) ?? paymentIntentId;
  } else {
    chargeId = stripeObjectId(object.charge);
  }

  if (!chargeId && !paymentIntentId) {
    return { action: 'none', intentId: null, outcome: 'ignored' };
  }

  // Ignore unrelated Stripe charges without requiring local fulfillment.
  let intent = await findIntentByReference(db, paymentIntentId);
  let charge = chargeId ? await retrieveStripeCharge(chargeId) : null;
  if (charge) {
    const chargePayment = stripeObjectId(charge.payment_intent);
    if (paymentIntentId && chargePayment !== paymentIntentId) {
      return {
        action: 'review',
        intentId: intent?.id ?? null,
        outcome: 'invalid',
        reason: 'Stripe refund or dispute charge does not match its PaymentIntent.',
        reference: charge.id
      };
    }
    paymentIntentId = chargePayment;
  }
  if (!paymentIntentId) {
    return { action: 'none', intentId: null, outcome: 'ignored' };
  }

  if (!intent) intent = await findIntentByReference(db, paymentIntentId);
  const remote = requireRemote(await retrieveStripePaymentIntent(paymentIntentId), 'PaymentIntent');
  let checkoutSessionId: string | null = null;

  if (!intent) {
    intent = await findIntentById(db, remote.metadata?.blinkera_payment_intent_id);
  }
  if (!intent) {
    const session = await findStripeCheckoutSessionForPaymentIntent(paymentIntentId);
    if (session) {
      checkoutSessionId = session.id;
      intent = await findIntentByReference(db, session.id)
        ?? await findIntentById(db, session.metadata?.blinkera_payment_intent_id);
    }
  }
  if (!intent) {
    return { action: 'none', intentId: null, outcome: 'ignored' };
  }

  if (!charge) {
    const latestCharge = stripeObjectId(remote.latest_charge);
    charge = latestCharge ? await retrieveStripeCharge(latestCharge) : null;
  }
  charge = requireRemote(charge, 'charge');
  if (stripeObjectId(charge.payment_intent) !== paymentIntentId) {
    return {
      action: 'review',
      intentId: intent.id,
      outcome: 'invalid',
      reason: 'Stripe charge does not match its PaymentIntent.',
      reference: charge.id
    };
  }

  const disputes = await listStripeDisputes(charge.id);
  let initialSuccess: PaymentEvidence | null = null;
  if (!settledStatuses.includes(intent.status) && remote.status === 'succeeded') {
    if (intent.method === 'stripe_checkout') {
      const sessionId = intent.checkoutSessionId ?? checkoutSessionId
        ?? (await findStripeCheckoutSessionForPaymentIntent(paymentIntentId))?.id;
      if (sessionId) {
        const session = requireRemote(await retrieveStripeCheckoutSession(sessionId), 'Checkout Session');
        if (session.payment_status === 'paid') initialSuccess = checkoutEvidence(session);
      }
    } else {
      initialSuccess = paymentIntentEvidence(remote);
    }
  }

  return {
    action: 'reversal',
    intentId: intent.id,
    reversal: {
      chargeId: charge.id,
      paymentIntentId,
      amount: charge.amount,
      amountRefunded: charge.amount_refunded,
      currency: charge.currency,
      livemode: charge.livemode,
      eventLivemode: event.livemode,
      disputes: disputes.map((dispute) => ({
        id: dispute.id,
        status: dispute.status,
        amount: dispute.amount,
        currency: dispute.currency,
        livemode: dispute.livemode
      })),
      initialSuccess,
      checkoutSessionId
    }
  };
}

/** All Stripe reads happen here, before the database transaction starts. */
async function prepareWebhook(db: AnyPaymentDb, event: StripeEvent): Promise<PreparedWebhook> {
  const object = event.data.object as unknown as EventObject;

  if (reversalEvents.has(event.type)) {
    return prepareReversal(db, event, object);
  }

  const checkoutEvent =
    event.type === 'checkout.session.completed'
    || event.type === 'checkout.session.async_payment_succeeded'
    || event.type === 'checkout.session.async_payment_failed';
  const intentEvent =
    event.type === 'payment_intent.succeeded'
    || event.type === 'payment_intent.payment_failed'
    || event.type === 'payment_intent.canceled';

  if (!checkoutEvent && !intentEvent) {
    return { action: 'none', intentId: null, outcome: 'ignored' };
  }

  const objectId = object.id;
  if (!objectId) {
    return { action: 'none', intentId: null, outcome: 'ignored' };
  }

  const metadataId = object.metadata?.blinkera_payment_intent_id
    ?? (checkoutEvent ? object.client_reference_id : null)
    ?? null;

  let intent: Intent | null;
  if (metadataId) {
    intent = await findIntentById(db, metadataId);
    if (!intent) {
      return {
        action: 'review',
        intentId: null,
        outcome: 'not_found',
        reason: 'Stripe event refers to an unknown local payment.',
        reference: objectId
      };
    }
  } else {
    intent = await findIntentByReference(db, objectId);
    if (!intent) return { action: 'none', intentId: null, outcome: 'ignored' };
  }

  if (checkoutEvent) {
    if (event.type === 'checkout.session.completed' && object.payment_status === 'unpaid') {
      return { action: 'none', intentId: intent.id, outcome: 'awaiting_async_payment' };
    }
    if (event.type === 'checkout.session.async_payment_failed') {
      const latest = requireRemote(await retrieveStripeCheckoutSession(objectId), 'Checkout Session');
      if (latest.payment_status === 'paid') {
        return { action: 'none', intentId: intent.id, outcome: 'ignored_stale_failure' };
      }
      return {
        action: 'failure',
        intentId: intent.id,
        reason: 'Stripe async payment failed',
        canceled: false,
        check: {
          kind: 'checkout',
          objectId: latest.id,
          metadata: latest.metadata ?? null,
          clientReferenceId: latest.client_reference_id,
          livemode: latest.livemode,
          eventLivemode: event.livemode
        }
      };
    }
    return prepareCheckoutSuccess(intent, objectId, event, object);
  }

  const latest = requireRemote(await retrieveStripePaymentIntent(objectId), 'PaymentIntent');

  // Checkout-generated PaymentIntents are fulfilled through their Checkout Session.
  if (intent.method === 'stripe_checkout') {
    const sessionId = intent.checkoutSessionId;
    if (!sessionId) {
      throw new Error('Checkout Session has not yet been stored for this payment.');
    }
    const session = requireRemote(await retrieveStripeCheckoutSession(sessionId), 'Checkout Session');
    if (stripeObjectId(session.payment_intent) !== latest.id) {
      return {
        action: 'review',
        intentId: intent.id,
        outcome: 'invalid',
        reason: 'Stripe PaymentIntent does not match the stored Checkout Session.',
        reference: latest.id
      };
    }
    if (event.type === 'payment_intent.succeeded') {
      if (latest.status !== 'succeeded') {
        throw new Error('Stripe PaymentIntent is not currently confirmed as succeeded.');
      }
      if (session.payment_status !== 'paid') {
        return { action: 'none', intentId: intent.id, outcome: 'not_paid_yet' };
      }
      const evidence = checkoutEvidence(session);
      evidence.eventLivemode = event.livemode;
      return { action: 'success', intentId: intent.id, evidence };
    }
    if (latest.status === 'succeeded' || latest.status === 'processing') {
      return { action: 'none', intentId: intent.id, outcome: 'ignored_stale_failure' };
    }
    return {
      action: 'failure',
      intentId: intent.id,
      reason: event.type === 'payment_intent.canceled'
        ? 'Stripe PaymentIntent canceled'
        : object.last_payment_error?.message || 'Stripe PaymentIntent payment failed',
      canceled: event.type === 'payment_intent.canceled',
      check: {
        kind: 'checkout',
        objectId: session.id,
        metadata: session.metadata ?? null,
        clientReferenceId: session.client_reference_id,
        livemode: session.livemode,
        eventLivemode: event.livemode
      }
    };
  }

  if (event.type === 'payment_intent.succeeded') {
    if (latest.status !== 'succeeded') {
      throw new Error('Stripe PaymentIntent is not currently confirmed as succeeded.');
    }
    const evidence = paymentIntentEvidence(latest);
    evidence.eventLivemode = event.livemode;
    evidence.eventObjectId = objectId;
    evidence.eventMetadata = object.metadata ?? null;
    return { action: 'success', intentId: intent.id, evidence };
  }

  if (latest.status === 'succeeded') {
    const evidence = paymentIntentEvidence(latest);
    evidence.eventLivemode = event.livemode;
    evidence.eventObjectId = objectId;
    evidence.eventMetadata = object.metadata ?? null;
    return { action: 'success', intentId: intent.id, evidence };
  }
  if (latest.status === 'processing' || latest.status === 'requires_capture') {
    return { action: 'none', intentId: intent.id, outcome: 'ignored_stale_failure' };
  }
  if (event.type === 'payment_intent.canceled' && latest.status !== 'canceled') {
    throw new Error('Stripe PaymentIntent cancellation is not confirmed.');
  }

  return {
    action: 'failure',
    intentId: intent.id,
    reason: event.type === 'payment_intent.canceled'
      ? 'Stripe PaymentIntent canceled'
      : object.last_payment_error?.message || 'Stripe PaymentIntent payment failed',
    canceled: event.type === 'payment_intent.canceled' || latest.status === 'canceled',
    check: {
      kind: 'payment_intent',
      objectId: latest.id,
      metadata: latest.metadata ?? null,
      eventMetadata: object.metadata ?? null,
      livemode: latest.livemode,
      eventLivemode: event.livemode
    }
  };
}

function successOutcome(result: SuccessResult): string {
  return result.status === 'ok'
    ? (result.duplicate ? 'already_succeeded' : 'succeeded')
    : result.status;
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

  const eventCondition = and(
    eq(paymentWebhookEvents.providerId, 'stripe'),
    eq(paymentWebhookEvents.idempotencyKey, event.id)
  );
  const [existing] = await db.select().from(paymentWebhookEvents).where(eventCondition).limit(1);
  if (existing?.processedAt) {
    return { status: 'duplicate' as const, eventId: event.id };
  }

  const prepared = await prepareWebhook(db, event);
  const notifications: PaymentNotification[] = [];

  const result = await db.transaction(async (tx) => {
    const acquired = await tryLockPaymentScope(tx, `stripe-webhook:${event.id}`);
    if (!acquired) {
      return {
        status: 'retry' as const,
        eventId: event.id,
        reason: 'Stripe webhook event is already being processed.'
      };
    }

    await tx.insert(paymentWebhookEvents).values({
      providerId: 'stripe',
      idempotencyKey: event.id,
      eventType: event.type,
      payloadJson: JSON.stringify({ id: event.id, type: event.type, created: event.created })
    }).onConflictDoNothing();

    const [logged] = await tx.select().from(paymentWebhookEvents)
      .where(eventCondition).for('update');
    if (!logged) throw new Error('Stripe webhook event could not be recorded.');
    if (logged.processedAt) {
      return { status: 'duplicate' as const, eventId: event.id };
    }

    let outcome = 'ignored';
    let reason: string | undefined;
    switch (prepared.action) {
      case 'none':
        outcome = prepared.outcome;
        break;
      case 'review': {
        outcome = prepared.outcome;
        reason = prepared.reason;
        if (prepared.intentId) {
          const context = await lockPayment(tx, prepared.intentId);
          if (context) await recordPaymentReview(tx, context, prepared.reason, prepared.reference);
        } else {
          logPaymentError('payment_manual_review', { eventId: event.id, reason: prepared.reason });
        }
        break;
      }
      case 'success': {
        const applied = await applySuccess(tx, prepared.intentId, prepared.evidence, notifications);
        outcome = successOutcome(applied);
        if ('reason' in applied) reason = applied.reason;
        break;
      }
      case 'failure': {
        const applied = await applyFailure(
          tx, prepared.intentId, prepared.reason, prepared.canceled, prepared.check
        );
        if (applied.status === 'ok') {
          outcome = prepared.canceled ? 'canceled' : 'failed';
        } else {
          outcome = applied.status;
          if ('reason' in applied) reason = applied.reason;
        }
        break;
      }
      case 'reversal': {
        const applied = await applyReversal(tx, prepared.intentId, prepared.reversal, notifications);
        outcome = applied.status;
        reason = applied.reason;
        break;
      }
    }

    let storedIntentId: string | null = null;
    if (prepared.intentId && isPaymentUuid(prepared.intentId)) {
      const [found] = await tx.select({ id: paymentIntents.id })
        .from(paymentIntents).where(eq(paymentIntents.id, prepared.intentId)).limit(1);
      storedIntentId = found?.id ?? null;
    }

    const manualReview = ['invalid', 'not_found', 'duplicate_payment'].includes(outcome);
    await tx.update(paymentWebhookEvents)
      .set({
        paymentIntentId: storedIntentId,
        processedAt: new Date(),
        payloadJson: JSON.stringify({
          id: event.id,
          type: event.type,
          created: event.created,
          outcome,
          ...(manualReview ? { manualReview: true } : {}),
          ...(reason ? { reason } : {}),
          ...(prepared.action === 'reversal'
            ? {
                amountRefunded: prepared.reversal.amountRefunded,
                currency: prepared.reversal.currency,
                chargeId: prepared.reversal.chargeId
              }
            : {})
        })
      })
      .where(eq(paymentWebhookEvents.id, logged.id));

    return { status: 'ok' as const, eventId: event.id, outcome };
  });

  await sendPaymentNotifications(db, notifications);
  return result;
}
