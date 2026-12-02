import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listCommissionPoliciesForOps } from '@blinkera/database/commerce';
import { listCommerceTransactionsForFinance } from '@blinkera/database/commerce-transactions';
import { listPaymentIntentsForFinance } from '@blinkera/database/payments';
import { listPayoutsForFinance } from '@blinkera/database/payouts';
import { DEMO_PROGRESSIVE_EGP_TIERS, calculateProgressiveCommission } from '@blinkera/domain/commerce';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { Link } from '@/i18n/navigation';
import {
  createProgressivePolicyAction,
  ensureDemoProgressivePolicyAction,
  previewProgressiveCalculationAction,
  transitionPayoutAction
} from '@/lib/server/cfm-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { requirePlatformFinanceWorkspace } from '@/lib/server/workspace-guard';

export const dynamic = 'force-dynamic';

export default async function FinanceWorkspacePage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string; calc?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Cfm');
  const query = await searchParams;
  const access = await requirePlatformFinanceWorkspace('/finance');
  const identity = await readDashboardIdentity();
  if (!identity) {
    throw new Error('No identity');
  }

  const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  const policies = await listCommissionPoliciesForOps(db, { userId: access.userId, limit: 50 });
  const payments = await listPaymentIntentsForFinance(db, { userId: access.userId, limit: 50 });
  const payoutRows = await listPayoutsForFinance(db, { userId: access.userId, limit: 50 });
  const transactions = await listCommerceTransactionsForFinance(db, { userId: access.userId, limit: 50 });

  const sample = calculateProgressiveCommission('500000.00', DEMO_PROGRESSIVE_EGP_TIERS, 'EGP');

  return (
    <DashboardShell
      area="ops"
      staffMode="finance"
      title={t('financeTitle')}
      lede={t('financeLede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />
      <p className="muted">{t('honestyPayments')}</p>

      <section className="mt-6">
        <h2>Progressive commission (experimental)</h2>
        {'status' in sample ? (
          <p className="muted">{sample.reason}</p>
        ) : (
          <div>
            <p>EGP 500,000 → commission {sample.commissionAmount} (expected 17450.00)</p>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Band</th>
                  <th>Amount</th>
                  <th>Rate</th>
                  <th>Commission</th>
                </tr>
              </thead>
              <tbody>
                {sample.tierBreakdown?.map((line) => (
                  <tr key={line.tierIndex}>
                    <td>{line.bandFrom} – {line.bandTo ?? '∞'}</td>
                    <td>{line.amountInTier}</td>
                    <td>{line.ratePercent}%</td>
                    <td>{line.commission}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="dash-action-buttons mt-4">
          <form action={ensureDemoProgressivePolicyAction}>
            <button type="submit" className="button ghost">{t('progressiveDemo')}</button>
          </form>
          <form action={createProgressivePolicyAction}>
            <input type="hidden" name="name" value="Finance progressive policy" />
            <button type="submit" className="button ghost">Create progressive policy</button>
          </form>
          <form action={previewProgressiveCalculationAction} className="inline-form">
            <input name="projectValue" defaultValue="500000.00" aria-label={t('projectValue')} />
            <button type="submit" className="primary">{t('previewCalc')}</button>
          </form>
        </div>
      </section>

      <section className="mt-8">
        <h2>Policies</h2>
        {policies.status !== 'ok' ? (
          <p className="muted">Unavailable</p>
        ) : (
          <ul className="stack-list">
            {policies.rows.map((policy) => (
              <li key={policy.id}>{policy.name} · {policy.kind} · {policy.party} · {policy.currency}</li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-8">
        <h2>{t('transactionsTitle')}</h2>
        {transactions.status !== 'ok' || transactions.rows.length === 0 ? (
          <p className="muted">No commerce transactions.</p>
        ) : (
          <ul className="stack-list">
            {transactions.rows.map((tx) => (
              <li key={tx.id}>
                <Link href={`/transactions/${tx.id}`} className="text-link">{tx.id.slice(0, 8)}</Link>
                <span className="muted"> — {tx.status} · {tx.agreedAmount} {tx.currency}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-8">
        <h2>Payments</h2>
        {payments.status !== 'ok' || payments.rows.length === 0 ? (
          <p className="muted">No payment intents.</p>
        ) : (
          <ul className="stack-list">
            {payments.rows.map((payment) => (
              <li key={payment.id}>
                {payment.amount} {payment.currency} · {payment.status} · {payment.providerId}/{payment.method}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-8">
        <h2>Payouts</h2>
        {payoutRows.status !== 'ok' || payoutRows.rows.length === 0 ? (
          <p className="muted">No payouts.</p>
        ) : (
          <ul className="stack-list">
            {payoutRows.rows.map((payout) => (
              <li key={payout.id}>
                {payout.netAmount} {payout.currency} · {payout.status}
                {payout.status === 'APPROVED' || payout.status === 'PROCESSING' ? (
                  <form action={transitionPayoutAction} className="inline-form mt-2">
                    <input type="hidden" name="payoutId" value={payout.id} />
                    <input type="hidden" name="newStatus" value="PAID" />
                    <input name="evidenceReference" placeholder="Evidence reference" required />
                    <button type="submit" className="button ghost">Mark PAID with evidence</button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </DashboardShell>
  );
}
