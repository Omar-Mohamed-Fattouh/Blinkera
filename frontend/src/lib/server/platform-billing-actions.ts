'use server';

import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { createPlatformFeeCheckout } from '@blinkera/database/platform-billing';
import { platformPaymentPurposes, type PlatformPaymentPurpose } from '@blinkera/domain/payments';
import { redirect } from 'next/navigation';
import { getLocale } from 'next-intl/server';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { readActiveOrganization, readVerifiedAccount } from '@/lib/server/organization-session';

function asPurpose(value: FormDataEntryValue | null): PlatformPaymentPurpose | null {
  const raw = String(value ?? '');
  return (platformPaymentPurposes as readonly string[]).includes(raw)
    ? (raw as PlatformPaymentPurpose)
    : null;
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
  const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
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
