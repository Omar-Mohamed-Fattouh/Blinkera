import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listCommerceTransactionsForOrganization } from '@blinkera/database/commerce-transactions';
import { listPaymentMethodsForOrganization } from '@blinkera/database/payment-methods';
import { listPayoutsForProvider } from '@blinkera/database/payouts';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { Link } from '@/i18n/navigation';
import { createPaymentMethodAction } from '@/lib/server/cfm-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { readActiveOrganization, readVerifiedAccount } from '@/lib/server/organization-session';

export const dynamic = 'force-dynamic';

export default async function AccountFinancePage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Cfm');
  const query = await searchParams;
  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated');
  }
  const active = await readActiveOrganization();
  if (active.status !== 'ready') {
    await redirectLocalized('/account');
    throw new Error('No org');
  }
  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/account');
    throw new Error('No identity');
  }

  const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  const transactions = await listCommerceTransactionsForOrganization(db, {
    userId: access.userId,
    organizationId: active.organizationId
  });
  const payouts = await listPayoutsForProvider(db, {
    userId: access.userId,
    organizationId: active.organizationId
  });
  const methods = await listPaymentMethodsForOrganization(db, {
    userId: access.userId,
    organizationId: active.organizationId
  });

  return (
    <DashboardShell
      area="hub"
      title={t('accountFinanceTitle')}
      lede={t('accountFinanceLede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />
      <p className="muted">{t('honestyPayments')}</p>
      <section className="mt-6">
        <h2>{t('transactionsTitle')}</h2>
        {transactions.status !== 'ok' || transactions.rows.length === 0 ? (
          <p className="muted">{t('emptyTransactions')}</p>
        ) : (
          <ul className="stack-list">
            {transactions.rows.map((tx) => (
              <li key={tx.id}>
                <Link href={`/transactions/${tx.id}`} className="text-link">{tx.status}</Link>
                <span className="muted"> — {tx.agreedAmount} {tx.currency}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="mt-6">
        <h2>{t('paymentMethodsTitle')}</h2>
        <form action={createPaymentMethodAction} className="journey-form dash-panel mb-4">
          <div className="field">
            <label htmlFor="label">{t('methodLabel')}</label>
            <input id="label" name="label" required defaultValue={t('methodLabelDefault')} />
          </div>
          <div className="field">
            <label htmlFor="methodType">{t('methodType')}</label>
            <input id="methodType" name="methodType" required defaultValue={t('methodTypeDefault')} />
          </div>
          <div className="field">
            <label htmlFor="detailsMasked">{t('detailsMasked')}</label>
            <input id="detailsMasked" name="detailsMasked" defaultValue={t('detailsMaskedDefault')} />
          </div>
          <label>
            <input type="checkbox" name="isDefault" value="1" defaultChecked /> {t('setDefault')}
          </label>
          <button type="submit" className="primary">{t('savePaymentMethod')}</button>
        </form>
        {methods.status !== 'ok' || methods.rows.length === 0 ? (
          <p className="muted">{t('emptyPaymentMethods')}</p>
        ) : (
          <ul className="stack-list">
            {methods.rows.map((method) => (
              <li key={method.id}>
                {method.label} · {method.methodType} · {method.detailsMasked}
                {method.isDefault ? ` · ${t('methodIsDefault')}` : ''}
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="mt-6">
        <h2>{t('payoutsTitle')}</h2>
        {payouts.status === 'forbidden' ? (
          <p className="muted">{t('payoutsProviderOnly')}</p>
        ) : payouts.status !== 'ok' || payouts.rows.length === 0 ? (
          <p className="muted">{t('emptyPayouts')}</p>
        ) : (
          <ul className="stack-list">
            {payouts.rows.map((payout) => (
              <li key={payout.id}>
                {t('payoutLine', {
                  grossLabel: t('grossAmount'),
                  gross: payout.grossAmount,
                  commissionLabel: t('commissionAmount'),
                  commission: payout.commissionAmount,
                  netLabel: t('netAmount'),
                  net: payout.netAmount,
                  currency: payout.currency
                })}
                <span className="muted"> — {payout.status}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <div className="dash-action-buttons mt-6">
        <Link href="/support/new" className="button ghost">{t('newTicket')}</Link>
        <Link href="/account/preferences" className="button ghost">{t('preferencesTitle')}</Link>
      </div>
    </DashboardShell>
  );
}
