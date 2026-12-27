import { randomUUID } from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { matchProviderIntelligence } from '@blinkera/domain/provider-intelligence';
import { authorizePlatformAction } from './access';
import * as s from './schema';
import {
  audit, conflict, deny, invalid, loadProviderBundle, lockKey, missing,
  type EcoActor, type EcoDb
} from './provider-eco-core';
import { loadOpportunity, requireProviderOpportunity, toMatchOpportunity } from './provider-eco-commercial';
import { requireProvider } from './provider-eco-core';
import { toIntelligence, wrapValidation } from './provider-eco-profile';

const amount = z.string().trim().regex(/^\d{1,10}(\.\d{1,2})?$/);
export const feePlanSchema = z.object({
  name: z.string().trim().min(3).max(120),
  model: z.enum(['subscription', 'qualified_access', 'connection', 'other', 'hybrid']),
  amount,
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),
  billingPeriod: z.enum(['', 'monthly', 'yearly']).default(''),
  categorySlug: z.string().max(80).nullable().default(null),
  components: z.array(z.object({
    kind: z.enum(['qualified_access', 'connection']),
    amount
  }).strict()).max(2).default([])
}).strict();

async function requireFinance(db: EcoDb, userId: string) {
  const staff = await authorizePlatformAction(db, { userId, permission: 'commerce:manage' });
  if (!staff) return deny();
  return staff;
}

export async function listEcoFeePlans(db: EcoDb, actor: EcoActor) {
  await requireFinance(db, actor.userId);
  return db.select().from(s.providerFeePlans).orderBy(desc(s.providerFeePlans.createdAt));
}

export async function createEcoFeePlan(db: EcoDb, actor: EcoActor, raw: unknown) {
  try {
    const input = feePlanSchema.parse(raw);
    const staff = await requireFinance(db, actor.userId);
    if (['subscription', 'hybrid'].includes(input.model) && !input.billingPeriod) {
      invalid('Select a billing period for subscription plans.');
    }
    if (input.model === 'hybrid' && input.components.length === 0) {
      invalid('Add at least one additional fee component to a hybrid plan.');
    }
    if (input.model !== 'hybrid' && input.components.length) invalid('Only hybrid plans have additional components.');
    const [plan] = await db.insert(s.providerFeePlans).values({ ...input, active: false }).returning();
    await audit(db, {
      organizationId: staff.organizationId,
      actorUserId: actor.userId,
      action: 'billing.plan_created',
      entityType: 'fee_plan',
      entityId: plan!.id,
      details: { model: input.model, amount: input.amount, currency: input.currency }
    });
    return { id: plan!.id };
  } catch (error) {
    return wrapValidation(error);
  }
}

export async function setEcoFeePlanActive(db: EcoDb, actor: EcoActor, id: string, active: boolean, confirmed: boolean) {
  const staff = await requireFinance(db, actor.userId);
  if (active && !confirmed) invalid('Explicit approval is required to activate a provider fee.');
  const [plan] = await db.update(s.providerFeePlans).set({
    active,
    ...(active ? { approvedBy: actor.userId, approvedAt: new Date() } : {}),
    updatedAt: new Date()
  }).where(eq(s.providerFeePlans.id, id)).returning();
  if (!plan) return missing();
  await audit(db, {
    organizationId: staff.organizationId,
    actorUserId: actor.userId,
    action: active ? 'billing.plan_activated' : 'billing.plan_deactivated',
    entityType: 'fee_plan',
    entityId: id
  });
  return { id, active };
}

function cents(value: string): bigint {
  const [w = '0', f = ''] = value.split('.');
  return BigInt(w) * 100n + BigInt(f.padEnd(2, '0'));
}
function decimal(value: bigint): string {
  return `${value / 100n}.${(value % 100n).toString().padStart(2, '0')}`;
}

export async function getEcoProviderBilling(db: EcoDb, actor: EcoActor) {
  const access = await requireProvider(db, actor, 'finance');
  const plans = await db.select().from(s.providerFeePlans).where(eq(s.providerFeePlans.active, true));
  const charges = await db.select({
    id: s.providerFeeCharges.id,
    planId: s.providerFeeCharges.planId,
    planName: s.providerFeePlans.name,
    opportunityId: s.providerFeeCharges.opportunityId,
    amount: s.providerFeeCharges.amount,
    currency: s.providerFeeCharges.currency,
    invoiceId: s.platformInvoices.id,
    invoiceNumber: s.platformInvoices.invoiceNumber,
    status: s.platformInvoices.status,
    confirmedAt: s.providerFeeCharges.confirmedAt,
    expiresAt: s.providerFeeCharges.expiresAt
  }).from(s.providerFeeCharges)
    .innerJoin(s.platformInvoices, eq(s.platformInvoices.id, s.providerFeeCharges.invoiceId))
    .innerJoin(s.providerFeePlans, eq(s.providerFeePlans.id, s.providerFeeCharges.planId))
    .where(eq(s.providerFeeCharges.organizationId, access.organizationId))
    .orderBy(desc(s.providerFeeCharges.confirmedAt));
  return { plans, charges };
}

export async function confirmEcoProviderFee(
  db: EcoDb,
  actor: EcoActor,
  input: {
    planId: string;
    opportunityId?: string | null;
    component?: 'qualified_access' | 'connection' | null;
    confirmed: boolean;
    expectedAmount: string;
    expectedCurrency: string;
  }
) {
  return db.transaction(async (tx) => {
    const access = await requireProvider(tx, actor, 'finance');
    const org = access.organizationId;
    if (!input.confirmed) invalid('Confirm the fee before creating an invoice.');
    const [state] = await tx.select().from(s.providerEcosystemState).where(eq(s.providerEcosystemState.organizationId, org)).limit(1);
    if (state && state.accountStatus !== 'active') deny('This provider account is restricted.');
    await lockKey(tx, `provider-fee:${org}`);
    const [plan] = await tx.select().from(s.providerFeePlans).where(eq(s.providerFeePlans.id, input.planId)).limit(1);
    if (!plan || !plan.active) return conflict('This provider fee is not active.');

    let charge = plan.amount;
    let dedupeKey: string;
    let expiresAt: Date | null = null;
    const opportunityId = input.opportunityId ?? null;

    const component = input.component ?? null;
    if (component && (plan.model !== 'hybrid' || !opportunityId)) {
      return invalid('This fee component does not apply to the selected charge.');
    }

    if (plan.model === 'subscription' || (plan.model === 'hybrid' && !opportunityId)) {
      if (opportunityId) invalid('A subscription is not tied to a single opportunity.');
      const previous = await tx.select({ charge: s.providerFeeCharges, status: s.platformInvoices.status })
        .from(s.providerFeeCharges)
        .innerJoin(s.platformInvoices, eq(s.platformInvoices.id, s.providerFeeCharges.invoiceId))
        .where(and(eq(s.providerFeeCharges.organizationId, org), eq(s.providerFeeCharges.planId, plan.id)));
      const current = previous.find((p) =>
        p.charge.opportunityId === null &&
        (p.status === 'issued' || (p.status === 'paid' && p.charge.expiresAt && p.charge.expiresAt > new Date()))
      );
      if (current) return { chargeId: current.charge.id, invoiceId: current.charge.invoiceId, existing: true };
      dedupeKey = `${org}:${plan.id}:subscription:${randomUUID()}`;
      expiresAt = new Date(Date.now() + (plan.billingPeriod === 'yearly' ? 365 : 30) * 86400000);
    } else {
      if (!opportunityId) return invalid('Select an opportunity for this fee.');
      const row = await loadOpportunity(tx, opportunityId);
      const [matched] = await tx.select().from(s.opportunityMatches).where(and(
        eq(s.opportunityMatches.opportunityId, opportunityId),
        eq(s.opportunityMatches.providerOrganizationId, org)
      )).limit(1);
      if (!matched || matched.status === 'withdrawn') {
        return deny('This opportunity is not available to your organization.');
      }
      if (row.opportunity.status !== 'published') {
        const connection = plan.model === 'connection' || (plan.model === 'hybrid' && component === 'connection');
        const [proposal] = connection && row.opportunity.status === 'closed'
          ? await tx.select({ status: s.proposals.status }).from(s.proposals).where(and(
              eq(s.proposals.opportunityId, opportunityId),
              eq(s.proposals.providerOrganizationId, org)
            )).limit(1)
          : [];
        if (!proposal || !['shortlisted', 'accepted'].includes(proposal.status)) {
          return deny('This opportunity is not available to your organization.');
        }
      }
      if (plan.categorySlug && plan.categorySlug !== row.opportunity.categorySlug) invalid('This fee does not apply to the opportunity.');
      const bundle = await loadProviderBundle(tx, org);
      const match = matchProviderIntelligence(toIntelligence(bundle), toMatchOpportunity(row));
      if (match.eligibility === 'ineligible') return deny('Fees cannot be charged for an irrelevant or ineligible opportunity.');
      dedupeKey = `${org}:${plan.id}:${opportunityId}`;
      if (plan.model === 'hybrid') {
        const [legacy] = await tx.select().from(s.providerFeeCharges)
          .where(eq(s.providerFeeCharges.dedupeKey, dedupeKey)).limit(1);
        if (legacy) return { chargeId: legacy.id, invoiceId: legacy.invoiceId, existing: true };
        if (!component) return conflict('The fee has changed. Review the current amount and confirm again.');
        const components = (plan.components as Array<{ kind: string; amount: string }>)
          .filter((c) => c.kind === component);
        if (!components.length) return invalid('This fee component does not apply to the selected plan.');
        charge = decimal(components.reduce((sum, c) => sum + cents(c.amount), 0n));
        dedupeKey = `${dedupeKey}:${component}`;
      }
    }

    if (cents(charge) !== cents(input.expectedAmount) || plan.currency !== input.expectedCurrency) {
      return conflict('The fee has changed. Review the current amount and confirm again.');
    }
    const [existing] = await tx.select().from(s.providerFeeCharges).where(eq(s.providerFeeCharges.dedupeKey, dedupeKey)).limit(1);
    if (existing) return { chargeId: existing.id, invoiceId: existing.invoiceId, existing: true };

    const purpose = plan.model === 'subscription' || (plan.model === 'hybrid' && !opportunityId)
      ? 'PROVIDER_SUBSCRIPTION'
      : plan.model === 'qualified_access' || component === 'qualified_access'
        ? 'PROVIDER_OPPORTUNITY_ACCESS' : 'OTHER_APPROVED_PLATFORM_FEE';
    const now = new Date();
    const [invoice] = await tx.insert(s.platformInvoices).values({
      invoiceNumber: `INV-${now.toISOString().slice(0, 10).replace(/-/g, '')}-${randomUUID().slice(0, 12).toUpperCase()}`,
      organizationId: org,
      payerUserId: actor.userId,
      projectId: null,
      purpose,
      status: 'issued',
      currency: plan.currency,
      subtotal: decimal(cents(charge)),
      taxTotal: '0.00',
      total: decimal(cents(charge)),
      pricingSnapshotJson: JSON.stringify({ providerFeePlanId: plan.id, model: plan.model, ...(component ? { component } : {}), amount: charge, currency: plan.currency }),
      description: `Blinkera provider fee: ${plan.name}`,
      issuedAt: now,
      dueAt: new Date(now.getTime() + 7 * 86400000)
    }).returning();
    await tx.insert(s.platformInvoiceLines).values({
      invoiceId: invoice!.id,
      description: plan.name,
      quantity: 1,
      unitAmount: decimal(cents(charge)),
      lineTotal: decimal(cents(charge))
    });
    const [created] = await tx.insert(s.providerFeeCharges).values({
      organizationId: org,
      planId: plan.id,
      opportunityId,
      invoiceId: invoice!.id,
      amount: decimal(cents(charge)),
      currency: plan.currency,
      dedupeKey,
      confirmedBy: actor.userId,
      expiresAt
    }).returning();
    await audit(tx, {
      organizationId: org,
      actorUserId: actor.userId,
      action: 'billing.fee_confirmed',
      entityType: 'fee_charge',
      entityId: created!.id,
      details: { invoiceId: invoice!.id, amount: charge, currency: plan.currency, opportunityId }
    });
    return { chargeId: created!.id, invoiceId: invoice!.id, existing: false };
  });
}

export async function checkoutEcoProviderInvoice(
  db: EcoDb,
  actor: EcoActor,
  invoiceId: string,
  locale: string
) {
  const access = await requireProvider(db, actor, 'finance');
  const [row] = await db.select({ invoice: s.platformInvoices })
    .from(s.providerFeeCharges)
    .innerJoin(s.platformInvoices, eq(s.platformInvoices.id, s.providerFeeCharges.invoiceId))
    .where(and(
      eq(s.providerFeeCharges.organizationId, access.organizationId),
      eq(s.providerFeeCharges.invoiceId, invoiceId)
    )).limit(1);
  if (!row) return missing('Invoice not found.');
  if (row.invoice.status !== 'issued') return conflict('This invoice is not awaiting payment.');

  const { resolveStripeOperationalMode, readStripeEnvironment } = await import('@blinkera/config/env');
  if (resolveStripeOperationalMode() === 'disabled') {
    return conflict('Online payment is not configured. The invoice remains unpaid.');
  }
  const { createStripeCheckoutSession } = await import('./stripe-adapter');
  const env = readStripeEnvironment();
  const appUrl = (env.BLINKERA_PUBLIC_APP_URL ?? 'http://localhost:3000').replace(/\/$/, '');
  const reference = `BLP-${randomUUID().slice(0, 18).toUpperCase()}`;
  const [intent] = await db.insert(s.paymentIntents).values({
    platformInvoiceId: row.invoice.id,
    payerOrganizationId: access.organizationId,
    purpose: row.invoice.purpose,
    publicReference: reference,
    providerId: 'stripe',
    amount: row.invoice.total,
    currency: row.invoice.currency,
    method: 'stripe_checkout',
    status: 'CREATED',
    pricingSnapshotJson: row.invoice.pricingSnapshotJson,
    createdByUserId: actor.userId
  }).returning();

  const checkout = await createStripeCheckoutSession({
    amountMinor: Number(cents(row.invoice.total)),
    currency: row.invoice.currency,
    description: row.invoice.description,
    successUrl: `${appUrl}/${locale}/billing/success?ref=${encodeURIComponent(reference)}&session_id={CHECKOUT_SESSION_ID}`,
    cancelUrl: `${appUrl}/${locale}/billing/cancel?ref=${encodeURIComponent(reference)}`,
    clientReferenceId: intent!.id,
    metadata: {
      blinkera_payment_intent_id: intent!.id,
      blinkera_invoice_id: row.invoice.id,
      blinkera_public_reference: reference,
      blinkera_purpose: row.invoice.purpose,
      blinkera_organization_id: access.organizationId
    }
  });
  if ('error' in checkout) {
    await db.update(s.paymentIntents).set({ status: 'FAILED', failureReason: checkout.error, updatedAt: new Date() })
      .where(eq(s.paymentIntents.id, intent!.id));
    return conflict('The payment checkout could not be created. The invoice remains unpaid.');
  }
  await db.update(s.paymentIntents).set({
    checkoutSessionId: checkout.sessionId,
    providerReference: checkout.sessionId,
    status: 'PENDING',
    updatedAt: new Date()
  }).where(eq(s.paymentIntents.id, intent!.id));
  return { checkoutUrl: checkout.url };
}

export { requireProviderOpportunity };
