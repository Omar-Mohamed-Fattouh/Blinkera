import { pageMetadata } from '@/lib/seo';
import {
  BanknotesIcon,
  CheckBadgeIcon,
  CreditCardIcon,
  DocumentTextIcon,
  ExclamationTriangleIcon,
  ShieldCheckIcon
} from '@heroicons/react/24/outline';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment, resolveStripeOperationalMode } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import {
  listActivePlatformPricingRules,
  listPlatformInvoicesForOrganization,
  listPlatformPaymentsForOrganization
} from '@blinkera/database/platform-billing';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { startPlatformCheckoutAction } from '@/lib/server/platform-billing-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { readActiveOrganization, readVerifiedAccount } from '@/lib/server/organization-session';

export const dynamic = 'force-dynamic';

export default async function BillingPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Billing');
  const query = await searchParams;

  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated');
  }
  const active = await readActiveOrganization();
  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/account');
    throw new Error('No identity');
  }
  if (identity.organizationKind === 'platform') {
    await redirectLocalized('/finance');
    throw new Error('Platform staff use /finance.');
  }

  const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  const mode = resolveStripeOperationalMode();
  const rules = await listActivePlatformPricingRules(db);
  // No company yet means no invoices or payments; the page still shows the fee rules.
  const invoices = active.status === 'ready'
    ? await listPlatformInvoicesForOrganization(db, {
        userId: access.userId,
        organizationId: active.organizationId
      })
    : { status: 'ok' as const, rows: [] };
  const payments = active.status === 'ready'
    ? await listPlatformPaymentsForOrganization(db, {
        userId: access.userId,
        organizationId: active.organizationId
      })
    : { status: 'ok' as const, rows: [] };

  const buyerRule = rules.find((rule) => rule.purpose === 'BUYER_SERVICE_FEE');
  const providerRule = rules.find((rule) => rule.purpose === 'PROVIDER_OPPORTUNITY_ACCESS');

  return (
    <DashboardShell
      area="hub"
      title={t('title')}
      lede={t('lede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />

      <section className="billing-hero-note">
        <ShieldCheckIcon className="billing-icon" aria-hidden />
        <div>
          <h2>{t('boundaryTitle')}</h2>
          <p>{t('boundaryBody')}</p>
        </div>
      </section>

      <section className="billing-status-row">
        <div className="billing-status-card">
          <CreditCardIcon className="billing-icon" aria-hidden />
          <div>
            <p className="billing-kicker">{t('stripeMode')}</p>
            <p className="billing-status-value">{mode}</p>
          </div>
        </div>
        <div className="billing-status-card">
          <BanknotesIcon className="billing-icon" aria-hidden />
          <div>
            <p className="billing-kicker">{t('paymentsCount')}</p>
            <p className="billing-status-value">
              {payments.status === 'ok' ? payments.rows.length : 0}
            </p>
          </div>
        </div>
        <div className="billing-status-card">
          <DocumentTextIcon className="billing-icon" aria-hidden />
          <div>
            <p className="billing-kicker">{t('invoicesCount')}</p>
            <p className="billing-status-value">
              {invoices.status === 'ok' ? invoices.rows.length : 0}
            </p>
          </div>
        </div>
      </section>

      {mode === 'disabled' ? (
        <p className="billing-alert" role="status">
          <ExclamationTriangleIcon className="billing-icon-inline" aria-hidden />
          {t('stripeDisabled')}
        </p>
      ) : null}

      <section className="billing-grid">
        <article className="billing-offer">
          <CheckBadgeIcon className="billing-icon" aria-hidden />
          <h2>{t('buyerFeeTitle')}</h2>
          <p>{t('buyerFeeBody')}</p>
          {buyerRule ? (
            <p className="billing-price">
              {buyerRule.fixedAmount} {buyerRule.currency}
            </p>
          ) : (
            <p className="muted">{t('noRule')}</p>
          )}
          <form action={startPlatformCheckoutAction}>
            <input type="hidden" name="purpose" value="BUYER_SERVICE_FEE" />
            {buyerRule ? <input type="hidden" name="pricingRuleId" value={buyerRule.id} /> : null}
            <button className="primary" type="submit" disabled={mode === 'disabled' || !buyerRule || active.status !== 'ready'}>
              {t('payWithStripe')}
            </button>
          </form>
        </article>

        <article className="billing-offer">
          <CreditCardIcon className="billing-icon" aria-hidden />
          <h2>{t('providerFeeTitle')}</h2>
          <p>{t('providerFeeBody')}</p>
          {providerRule ? (
            <p className="billing-price">
              {providerRule.fixedAmount} {providerRule.currency}
            </p>
          ) : (
            <p className="muted">{t('noRule')}</p>
          )}
          <form action={startPlatformCheckoutAction}>
            <input type="hidden" name="purpose" value="PROVIDER_OPPORTUNITY_ACCESS" />
            {providerRule ? <input type="hidden" name="pricingRuleId" value={providerRule.id} /> : null}
            <button className="primary" type="submit" disabled={mode === 'disabled' || !providerRule || active.status !== 'ready'}>
              {t('payWithStripe')}
            </button>
          </form>
        </article>
      </section>

      <section className="mt-8">
        <h2>{t('historyTitle')}</h2>
        {payments.status !== 'ok' || payments.rows.length === 0 ? (
          <p className="muted">{t('emptyPayments')}</p>
        ) : (
          <ul className="billing-history">
            {payments.rows.map((payment) => (
              <li key={payment.id}>
                <span>{payment.publicReference ?? payment.id.slice(0, 8)}</span>
                <span>
                  {payment.amount} {payment.currency}
                </span>
                <span className={`billing-pill is-${payment.status.toLowerCase()}`}>{payment.status}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-8">
        <h2>{t('invoicesTitle')}</h2>
        {invoices.status !== 'ok' || invoices.rows.length === 0 ? (
          <p className="muted">{t('emptyInvoices')}</p>
        ) : (
          <ul className="billing-history">
            {invoices.rows.map((invoice) => (
              <li key={invoice.id}>
                <span>{invoice.invoiceNumber}</span>
                <span>
                  {invoice.total} {invoice.currency}
                </span>
                <span className={`billing-pill is-${invoice.status}`}>{invoice.status}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/billing');
