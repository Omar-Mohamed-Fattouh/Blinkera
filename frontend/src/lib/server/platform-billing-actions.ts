'use server';

import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import {
  createBuyerServiceFeePaymentIntent,
  createPlatformFeeCheckout,
  upsertBuyerServiceFeePricingRule
} from '@blinkera/database/platform-billing';
import { platformPaymentPurposes, type PlatformPaymentPurpose } from '@blinkera/domain/payments';
import { redirect } from 'next/navigation';
import { getLocale } from 'next-intl/server';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { readActiveOrganization, readVerifiedAccount } from '@/lib/server/organization-session';
import { redirectLocalized } from '@/lib/server/locale-redirect';

function asPurpose(value: FormDataEntryValue | null): PlatformPaymentPurpose | null {
  const raw = String(value ?? '');
  return (platformPaymentPurposes as readonly string[]).includes(raw)
    ? (raw as PlatformPaymentPurpose)
    : null;
}

function database() {
  return getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
}

export async function startPlatformCheckoutAction(formData: FormData) {
  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    redirect('/login');
  }
  const active = await readActiveOrganization();
  if (active.status !== 'ready') {
    redirect('/account');
  }

  const purpose = asPurpose(formData.get('purpose'));
  if (!purpose) {
    redirect('/billing?error=Invalid%20payment%20purpose');
  }

  const identity = await readDashboardIdentity();
  const locale = await getLocale();
  const db = database();
  const result = await createPlatformFeeCheckout(db, {
    userId: access.userId,
    organizationId: active.organizationId,
    purpose,
    pricingRuleId: String(formData.get('pricingRuleId') || '') || undefined,
    referenceAmount: String(formData.get('referenceAmount') || '') || null,
    customerEmail: identity?.userEmail ?? null,
    locale
  });

  if (result.status === 'forbidden') {
    redirect('/billing?error=Forbidden');
  }
  if (result.status === 'invalid') {
    redirect(`/billing?error=${encodeURIComponent(result.reason)}`);
  }

  redirect(result.checkoutUrl);
}

/**
 * Creates a Stripe PaymentIntent for the project buyer service fee.
 * Returns client_secret for in-app Payment Element — never redirects to Hosted Checkout.
 */
export async function createProjectServiceFeePaymentIntentAction(formData: FormData): Promise<
  | { status: 'ok'; clientSecret: string; publishableKey: string | null; publicReference: string }
  | { status: 'error'; message: string }
> {
  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    return { status: 'error', message: 'Sign in required.' };
  }
  const active = await readActiveOrganization();
  if (active.status !== 'ready') {
    return { status: 'error', message: 'Select an active customer organization.' };
  }

  const projectId = String(formData.get('projectId') || '').trim();
  const confirmed = String(formData.get('confirmed') || '') === 'yes';
  if (!projectId) {
    return { status: 'error', message: 'Missing project.' };
  }

  const identity = await readDashboardIdentity();
  const result = await createBuyerServiceFeePaymentIntent(database(), {
    userId: access.userId,
    organizationId: active.organizationId,
    projectId,
    customerEmail: identity?.userEmail ?? null,
    confirmed
  });

  if (result.status === 'forbidden') {
    return { status: 'error', message: 'Forbidden.' };
  }
  if (result.status === 'not_found') {
    return { status: 'error', message: 'Project not found.' };
  }
  if (result.status === 'invalid') {
    return { status: 'error', message: result.reason };
  }

  return {
    status: 'ok',
    clientSecret: result.clientSecret,
    publishableKey: result.publishableKey,
    publicReference: result.payment.publicReference ?? result.payment.id
  };
}

export async function upsertBuyerServiceFeeRuleAction(formData: FormData) {
  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    await redirectLocalized('/login');
    return;
  }

  const currency = String(formData.get('currency') || 'USD').trim().toUpperCase();
  const currencyOnly = formData.get('scope') === 'currency';
  const result = await upsertBuyerServiceFeePricingRule(database(), {
    userId: access.userId,
    currency,
    ...(currencyOnly ? { code: `buyer_service_fee_currency_${currency.toLowerCase()}` } : {}),
    percentageRate: String(formData.get('percentageRate') || ''),
    minimumFee: String(formData.get('minimumFee') || '') || null,
    maximumFee: String(formData.get('maximumFee') || '') || null,
    description: String(formData.get('description') || '') || undefined
  });

  if (result.status === 'forbidden') {
    await redirectLocalized('/finance?error=' + encodeURIComponent('Forbidden'));
    return;
  }
  if (result.status === 'invalid') {
    await redirectLocalized('/finance?error=' + encodeURIComponent(result.reason));
    return;
  }

  await redirectLocalized(
    '/finance?notice=' + encodeURIComponent(`Buyer service fee rule v${result.rule.version} activated.`)
  );
}
