import { and, desc, eq, inArray } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { readStripeEnvironment, resolveStripeOperationalMode } from '@blinkera/config/env';
import { canTransitionPayment, type PlatformPaymentPurpose } from '@blinkera/domain/payments';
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
  projects
} from './schema';
import {
  constructStripeWebhookEvent,
  createStripeCheckoutSession,
  createStripePaymentIntent,
  retrieveStripeCheckoutSession,
  retrieveStripePaymentIntent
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
  const [latest] = await db
    .select({ version: platformPricingRules.version })
    .from(platformPricingRules)
    .where(eq(platformPricingRules.code, code))
    .orderBy(desc(platformPricingRules.version))
    .limit(1);
  const nextVersion = (latest?.version ?? 0) + 1;

  await db
    .update(platformPricingRules)
    .set({ active: false, updatedAt: new Date() })
    .where(
      and(
        eq(platformPricingRules.code, code),
        eq(platformPricingRules.purpose, 'BUYER_SERVICE_FEE'),
        eq(platformPricingRules.active, true)
      )
    );

  const [created] = await db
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

  return { status: 'ok' as const, rule: created };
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
        eq(platformInvoices.status, 'paid')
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
        eq(paymentIntents.status, 'SUCCEEDED')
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
  const [pending] = await db
    .select()
    .from(paymentIntents)
    .where(
      and(
        eq(paymentIntents.projectId, projectId),
        eq(paymentIntents.purpose, 'BUYER_SERVICE_FEE'),
        eq(paymentIntents.status, 'PENDING'),
        eq(paymentIntents.providerId, 'stripe')
      )
    )
    .orderBy(desc(paymentIntents.createdAt))
    .limit(1);
  if (!pending || !pending.providerReference?.startsWith('pi_')) {
    return { status: 'nothing_pending' as const };
  }

  try {
    const remote = await retrieveStripePaymentIntent(pending.providerReference);
    if (!remote || remote.status !== 'succeeded') {
      return { status: 'not_succeeded' as const, remoteStatus: remote?.status ?? null };
    }
    const result = await markPlatformPaymentSucceeded(db, pending.id, pending.providerReference);
    return {
      status: result.status,
      duplicate: 'duplicate' in result ? result.duplicate : false
    };
  } catch (error) {
    // Surface the failure to logs; the caller keeps showing the honest unpaid state.
    console.error('[buyer-fee-reconcile] Stripe reconciliation failed', error);
    return { status: 'error' as const };
  }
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

  // Void open unpaid project invoices when budget/rule snapshot would differ.
  const openInvoices = await db
    .select()
    .from(platformInvoices)
    .where(
      and(
        eq(platformInvoices.projectId, input.projectId),
        eq(platformInvoices.purpose, 'BUYER_SERVICE_FEE'),
        inArray(platformInvoices.status, ['draft', 'issued'])
      )
    );
  for (const open of openInvoices) {
    const stale =
      open.referenceAmount !== quoted.project.budgetAmount
      || open.pricingRuleId !== quoted.rule.id
      || open.currency !== quoted.quote.currency
      || open.total !== quoted.totalDue;
    if (stale) {
      await db
        .update(platformInvoices)
        .set({ status: 'void', updatedAt: new Date() })
        .where(eq(platformInvoices.id, open.id));
      await db
        .update(paymentIntents)
        .set({
          status: 'CANCELLED',
          failureReason: 'Superseded by new fee quote',
          updatedAt: new Date()
        })
        .where(
          and(
            eq(paymentIntents.platformInvoiceId, open.id),
            inArray(paymentIntents.status, ['CREATED', 'PENDING', 'REQUIRES_ACTION', 'PROCESSING'])
          )
        );
    } else {
      // Reuse existing pending Stripe PaymentIntent if still open.
      const [existingIntent] = await db
        .select()
        .from(paymentIntents)
        .where(
          and(
            eq(paymentIntents.platformInvoiceId, open.id),
            eq(paymentIntents.method, 'stripe_payment_element'),
            inArray(paymentIntents.status, ['CREATED', 'PENDING', 'REQUIRES_ACTION'])
          )
        )
        .orderBy(desc(paymentIntents.createdAt))
        .limit(1);
      if (existingIntent?.providerReference) {
        const stripePi = await retrieveStripePaymentIntent(existingIntent.providerReference);
        if (stripePi?.client_secret && (stripePi.status === 'requires_payment_method' || stripePi.status === 'requires_confirmation' || stripePi.status === 'requires_action')) {
          return {
            status: 'ok' as const,
            clientSecret: stripePi.client_secret,
            payment: existingIntent,
            invoice: open,
            quote: quoted.quote,
            publishableKey: readStripeEnvironment().STRIPE_PUBLISHABLE_KEY ?? null
          };
        }
      }
    }
  }

  const invoiceNo = invoiceNumber();
  const [invoice] = await db
    .insert(platformInvoices)
    .values({
      invoiceNumber: invoiceNo,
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
      issuedAt: new Date(),
      dueAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    })
    .returning();

  await db.insert(platformInvoiceLines).values({
    invoiceId: invoice.id,
    description: invoice.description,
    quantity: 1,
    unitAmount: quoted.quote.amount,
    lineTotal: quoted.quote.amount
  });

  const reference = publicPaymentReference();
  const [intent] = await db
    .insert(paymentIntents)
    .values({
      platformInvoiceId: invoice.id,
      projectId: input.projectId,
      payerOrganizationId: input.organizationId,
      purpose: 'BUYER_SERVICE_FEE',
      publicReference: reference,
      providerId: 'stripe',
      amount: quoted.quote.amount,
      currency: quoted.quote.currency,
      method: 'stripe_payment_element',
      status: 'CREATED',
      pricingSnapshotJson: invoice.pricingSnapshotJson,
      createdByUserId: input.userId
    })
    .returning();

  const stripePi = await createStripePaymentIntent({
    amountMinor: quoted.quote.amountMinor,
    currency: quoted.quote.currency,
    description: invoice.description,
    customerEmail: input.customerEmail,
    metadata: {
      blinkera_payment_intent_id: intent.id,
      blinkera_invoice_id: invoice.id,
      blinkera_public_reference: reference,
      blinkera_purpose: 'BUYER_SERVICE_FEE',
      blinkera_organization_id: input.organizationId,
      blinkera_project_id: input.projectId
    }
  });

  if ('error' in stripePi) {
    await db
      .update(paymentIntents)
      .set({ status: 'FAILED', failureReason: stripePi.error, updatedAt: new Date() })
      .where(eq(paymentIntents.id, intent.id));
    await db
      .update(projects)
      .set({ buyerServiceFeeStatus: 'failed', updatedAt: new Date() })
      .where(eq(projects.id, input.projectId));
    return { status: 'invalid' as const, reason: stripePi.error };
  }

  const [updated] = await db
    .update(paymentIntents)
    .set({
      providerReference: stripePi.paymentIntentId,
      status: 'PENDING',
      updatedAt: new Date()
    })
    .where(eq(paymentIntents.id, intent.id))
    .returning();

  await db
    .update(projects)
    .set({
      buyerServiceFeeStatus: 'pending',
      buyerServiceFeeInvoiceId: invoice.id,
      updatedAt: new Date()
    })
    .where(eq(projects.id, input.projectId));

  return {
    status: 'ok' as const,
    clientSecret: stripePi.clientSecret,
    payment: updated,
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

  // Unlock Submit-to-Ops when this is a project-linked buyer service fee.
  if (intent.projectId && intent.purpose === 'BUYER_SERVICE_FEE' && intent.platformInvoiceId) {
    await db
      .update(projects)
      .set({
        buyerServiceFeeStatus: 'paid',
        buyerServiceFeePaidAt: new Date(),
        buyerServiceFeeInvoiceId: intent.platformInvoiceId,
        updatedAt: new Date()
      })
      .where(eq(projects.id, intent.projectId));
  }

  // Platform fee receipts are authoritative on payment_intents + platform_invoices.
  // Agreement-scoped financial_ledger_entries remain for deal commission records only.

  const href = intent.projectId ? `/projects/${intent.projectId}` : '/billing';
  await createOrganizationNotifications(db, {
    organizationId: intent.payerOrganizationId,
    kind: 'payment_updated',
    title: 'Platform payment received',
    body: `Blinkera received your platform fee (${intent.amount} ${intent.currency}). This is not a project budget payment.`,
    href
  }).catch(() => undefined);

  return { status: 'ok' as const, intent: updated, duplicate: false };
}

async function markPlatformPaymentFailed<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  intentId: string,
  reason: string
) {
  const [intent] = await db
    .select()
    .from(paymentIntents)
    .where(eq(paymentIntents.id, intentId))
    .limit(1);
  if (!intent) {
    return { status: 'not_found' as const };
  }
  if (intent.status === 'SUCCEEDED' || intent.status === 'FAILED' || intent.status === 'CANCELLED') {
    return { status: 'ok' as const, intent, duplicate: true };
  }

  const [updated] = await db
    .update(paymentIntents)
    .set({
      status: 'FAILED',
      failureReason: reason,
      updatedAt: new Date()
    })
    .where(eq(paymentIntents.id, intent.id))
    .returning();

  if (intent.projectId && intent.purpose === 'BUYER_SERVICE_FEE') {
    await db
      .update(projects)
      .set({ buyerServiceFeeStatus: 'failed', updatedAt: new Date() })
      .where(eq(projects.id, intent.projectId));
  }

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
      await markPlatformPaymentFailed(db, intentId, 'Stripe async payment failed');
      outcome = 'failed';
    }
  } else if (event.type === 'payment_intent.succeeded') {
    const pi = event.data.object as {
      id: string;
      metadata?: Record<string, string>;
      status?: string;
    };
    const intentId = pi.metadata?.blinkera_payment_intent_id ?? null;
    if (intentId) {
      paymentIntentId = intentId;
      const latest = await retrieveStripePaymentIntent(pi.id);
      if (latest?.status === 'succeeded' || pi.status === 'succeeded') {
        const result = await markPlatformPaymentSucceeded(db, intentId, pi.id);
        outcome = result.status === 'ok' ? (result.duplicate ? 'already_succeeded' : 'succeeded') : result.status;
      } else {
        outcome = 'not_paid_yet';
      }
    } else {
      // Fallback: look up by Stripe PI id stored as provider_reference.
      const [byProvider] = await db
        .select({ id: paymentIntents.id })
        .from(paymentIntents)
        .where(eq(paymentIntents.providerReference, pi.id))
        .limit(1);
      if (byProvider) {
        paymentIntentId = byProvider.id;
        const result = await markPlatformPaymentSucceeded(db, byProvider.id, pi.id);
        outcome = result.status === 'ok' ? (result.duplicate ? 'already_succeeded' : 'succeeded') : result.status;
      }
    }
  } else if (
    event.type === 'payment_intent.payment_failed'
    || event.type === 'payment_intent.canceled'
  ) {
    const pi = event.data.object as {
      id: string;
      metadata?: Record<string, string>;
      last_payment_error?: { message?: string } | null;
    };
    const intentId = pi.metadata?.blinkera_payment_intent_id
      ?? (
        await db
          .select({ id: paymentIntents.id })
          .from(paymentIntents)
          .where(eq(paymentIntents.providerReference, pi.id))
          .limit(1)
      )[0]?.id
      ?? null;
    if (intentId) {
      paymentIntentId = intentId;
      const reason =
        event.type === 'payment_intent.canceled'
          ? 'Stripe PaymentIntent canceled'
          : pi.last_payment_error?.message || 'Stripe PaymentIntent payment failed';
      await markPlatformPaymentFailed(db, intentId, reason);
      outcome = event.type === 'payment_intent.canceled' ? 'canceled' : 'failed';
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
