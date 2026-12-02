import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import {
  listCommissionOverridesForFinance,
  listCommissionPoliciesForOps
} from '@blinkera/database/commerce';
import { listCommerceTransactionsForFinance } from '@blinkera/database/commerce-transactions';
import { listChatUnlockPoliciesForOps } from '@blinkera/database/conversations';
import { listPaymentIntentsForFinance } from '@blinkera/database/payments';
import { listPayoutsForFinance } from '@blinkera/database/payouts';
import { listReconciliationRecordsForFinance } from '@blinkera/database/reconciliation';
import { DEMO_PROGRESSIVE_EGP_TIERS, calculateProgressiveCommission } from '@blinkera/domain/commerce';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { Link } from '@/i18n/navigation';
import {
  approveRefundAction,
  createCommissionOverrideAction,
  createPayoutAction,
  createProgressivePolicyAction,
  createReconciliationExceptionAction,
  createTransactionFromAgreementAction,
  decideCommissionOverrideAction,
  ensureDemoProgressivePolicyAction,
  previewProgressiveCalculationAction,
  requestRefundAction,
  resolveReconciliationRecordAction,
  transitionPayoutAction,
  upsertChatUnlockPolicyAction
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
  const overrides = await listCommissionOverridesForFinance(db, { userId: access.userId, limit: 50 });
  const reconciliation = await listReconciliationRecordsForFinance(db, { userId: access.userId, limit: 50 });
  const unlockPolicies = await listChatUnlockPoliciesForOps(db, { userId: access.userId });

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
        <h2>{t('progressiveTitle')}</h2>
        <p className="muted">{t('tiersFormatHint')}</p>
        {'status' in sample ? (
          <p className="muted">{sample.reason}</p>
        ) : (
          <div>
            <p>EGP 500,000 → commission {sample.commissionAmount} (demo schedule expected 17450.00)</p>
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t('tierUpTo')}</th>
                  <th>{t('projectValue')}</th>
                  <th>{t('tierRate')}</th>
                  <th>{t('commissionAmount')}</th>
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
        <form action={createProgressivePolicyAction} className="journey-form dash-panel mt-4">
          <div className="field">
            <label htmlFor="policyName">{t('policyName')}</label>
            <input id="policyName" name="name" required defaultValue="Finance progressive policy" />
          </div>
          <div className="field">
            <label htmlFor="party">{t('policyParty')}</label>
            <select id="party" name="party" defaultValue="provider">
              <option value="provider">provider</option>
              <option value="customer">customer</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="currency">{t('currency')}</label>
            <input id="currency" name="currency" defaultValue="EGP" maxLength={3} required />
          </div>
          <div className="field">
            <label htmlFor="tiers">{t('tiersSchedule')}</label>
            <textarea
              id="tiers"
              name="tiers"
              rows={8}
              defaultValue={JSON.stringify(DEMO_PROGRESSIVE_EGP_TIERS, null, 2)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="notes">{t('notes')}</label>
            <input id="notes" name="notes" defaultValue="Progressive tiers schedule" />
          </div>
          <button type="submit" className="primary">{t('createProgressivePolicy')}</button>
        </form>
        <div className="dash-action-buttons mt-4">
          <form action={ensureDemoProgressivePolicyAction}>
            <button type="submit" className="button ghost">{t('progressiveDemo')}</button>
          </form>
          <form action={previewProgressiveCalculationAction} className="journey-form inline-form">
            <input type="hidden" name="tiers" value={JSON.stringify(DEMO_PROGRESSIVE_EGP_TIERS)} />
            <input name="projectValue" defaultValue="500000.00" aria-label={t('projectValue')} />
            <button type="submit" className="button ghost">{t('previewCalc')}</button>
          </form>
        </div>
      </section>

      <section className="mt-8">
        <h2>{t('policiesHeading')}</h2>
        {policies.status !== 'ok' ? (
          <p className="muted">Unavailable</p>
        ) : (
          <ul className="stack-list">
            {policies.rows.map((policy) => (
              <li key={policy.id}>
                <Link href={`/finance/policies/${policy.id}`} className="text-link">
                  {policy.name}
                </Link>
                <span className="muted"> · {policy.kind} · {policy.party} · {policy.currency}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-8">
        <h2>{t('overridesTitle')}</h2>
        <form action={createCommissionOverrideAction} className="journey-form dash-panel mb-4">
          <div className="field">
            <label htmlFor="policyId">{t('policyId')}</label>
            <input id="policyId" name="policyId" required />
          </div>
          <div className="field">
            <label htmlFor="percentageRate">{t('percentageRate')}</label>
            <input id="percentageRate" name="percentageRate" defaultValue="3.00" />
          </div>
          <div className="field">
            <label htmlFor="overrideReason">{t('overrideReason')}</label>
            <input id="overrideReason" name="reason" required />
          </div>
          <button type="submit" className="primary">{t('requestOverride')}</button>
        </form>
        {overrides.status !== 'ok' || overrides.rows.length === 0 ? (
          <p className="muted">{t('emptyOverrides')}</p>
        ) : (
          <ul className="stack-list">
            {overrides.rows.map((row) => (
              <li key={row.id}>
                {row.status} · {row.kind} · {row.percentageRate ?? row.fixedAmount} · {row.reason}
                {row.status === 'pending' ? (
                  <form action={decideCommissionOverrideAction} className="inline-form mt-2">
                    <input type="hidden" name="overrideId" value={row.id} />
                    <button type="submit" name="decision" value="approved" className="button ghost">
                      {t('approveOverride')}
                    </button>
                    <button type="submit" name="decision" value="rejected" className="button ghost">
                      {t('rejectOverride')}
                    </button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-8">
        <h2>{t('reconciliationTitle')}</h2>
        <form action={createReconciliationExceptionAction} className="journey-form dash-panel mb-4">
          <div className="field">
            <label htmlFor="source">{t('reconSource')}</label>
            <input id="source" name="source" required defaultValue="manual" />
          </div>
          <div className="field">
            <label htmlFor="externalReference">{t('externalReference')}</label>
            <input id="externalReference" name="externalReference" required />
          </div>
          <div className="field">
            <label htmlFor="reconAmount">{t('projectValue')}</label>
            <input id="reconAmount" name="amount" required defaultValue="0.00" />
          </div>
          <input type="hidden" name="currency" value="EGP" />
          <div className="field">
            <label htmlFor="reconNotes">{t('notes')}</label>
            <input id="reconNotes" name="notes" />
          </div>
          <button type="submit" className="primary">{t('createReconciliation')}</button>
        </form>
        {reconciliation.status !== 'ok' || reconciliation.rows.length === 0 ? (
          <p className="muted">{t('emptyReconciliation')}</p>
        ) : (
          <ul className="stack-list">
            {reconciliation.rows.map((row) => (
              <li key={row.id}>
                {row.status} · {row.source}/{row.externalReference} · {row.amount} {row.currency}
                {row.status === 'unmatched' ? (
                  <form action={resolveReconciliationRecordAction} className="inline-form mt-2">
                    <input type="hidden" name="recordId" value={row.id} />
                    <select name="status" defaultValue="matched">
                      <option value="matched">matched</option>
                      <option value="resolved">resolved</option>
                      <option value="written_off">written_off</option>
                    </select>
                    <input name="internalPaymentIntentId" placeholder="Payment intent ID" />
                    <button type="submit" className="button ghost">{t('resolveReconciliation')}</button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-8">
        <h2>{t('unlockPolicyTitle')}</h2>
        <form action={upsertChatUnlockPolicyAction} className="journey-form dash-panel mb-4">
          <div className="field">
            <label htmlFor="unlockName">{t('policyName')}</label>
            <input id="unlockName" name="name" required defaultValue="Active unlock policy" />
          </div>
          <input type="hidden" name="version" value="cfm-unlock-v1" />
          <label><input type="checkbox" name="requireProviderSelected" value="1" defaultChecked /> Provider selected</label>
          <label><input type="checkbox" name="requireAgreementRecorded" value="1" defaultChecked /> Agreement recorded</label>
          <label><input type="checkbox" name="requireOpsApproval" value="1" defaultChecked /> Ops approval</label>
          <label><input type="checkbox" name="requireProposalAccepted" value="1" /> Proposal accepted</label>
          <label><input type="checkbox" name="requireInitialPayment" value="1" /> Initial payment</label>
          <label><input type="checkbox" name="allowShortlistClarification" value="1" defaultChecked /> Shortlist clarification</label>
          <label><input type="checkbox" name="completedReadOnly" value="1" defaultChecked /> Completed read-only</label>
          <button type="submit" className="primary">{t('saveUnlockPolicy')}</button>
        </form>
        {unlockPolicies.status === 'ok' ? (
          <ul className="stack-list">
            {unlockPolicies.rows.map((policy) => (
              <li key={policy.id}>
                {policy.active ? 'ACTIVE' : 'inactive'} · {policy.name} · {policy.version}
              </li>
            ))}
          </ul>
        ) : null}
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
        <h2>{t('createTransaction')}</h2>
        <form action={createTransactionFromAgreementAction} className="journey-form dash-panel">
          <div className="field">
            <label htmlFor="agreementId">Agreement ID</label>
            <input id="agreementId" name="agreementId" required />
          </div>
          <div className="field">
            <label htmlFor="agreedAmount">{t('projectValue')}</label>
            <input id="agreedAmount" name="agreedAmount" required defaultValue="500000.00" />
          </div>
          <input type="hidden" name="currency" value="EGP" />
          <button type="submit" className="primary">{t('createTransaction')}</button>
        </form>
      </section>

      <section className="mt-8">
        <h2>{t('paymentsTitle')}</h2>
        {payments.status !== 'ok' || payments.rows.length === 0 ? (
          <p className="muted">{t('emptyPayments')}</p>
        ) : (
          <ul className="stack-list">
            {payments.rows.map((payment) => (
              <li key={payment.id}>
                {payment.amount} {payment.currency} · {payment.status} · {payment.providerId}/{payment.method}
                {payment.status === 'SUCCEEDED' ? (
                  <form action={requestRefundAction} className="inline-form mt-2">
                    <input type="hidden" name="paymentIntentId" value={payment.id} />
                    <input type="hidden" name="amount" value={payment.amount} />
                    <input name="reason" placeholder={t('refundReason')} required />
                    <button type="submit" className="button ghost">{t('requestRefund')}</button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        <form action={approveRefundAction} className="journey-form dash-panel mt-4">
          <div className="field">
            <label htmlFor="refundId">{t('refundId')}</label>
            <input id="refundId" name="refundId" required />
          </div>
          <button type="submit" className="button ghost">{t('approveRefund')}</button>
        </form>
      </section>

      <section className="mt-8">
        <h2>{t('payoutsTitle')}</h2>
        <form action={createPayoutAction} className="journey-form dash-panel mb-4">
          <div className="field">
            <label htmlFor="providerOrganizationId">{t('providerOrganizationId')}</label>
            <input id="providerOrganizationId" name="providerOrganizationId" required />
          </div>
          <div className="field">
            <label htmlFor="agreementIdPayout">Agreement ID</label>
            <input id="agreementIdPayout" name="agreementId" required />
          </div>
          <div className="field">
            <label htmlFor="grossAmount">Gross</label>
            <input id="grossAmount" name="grossAmount" required defaultValue="500000.00" />
          </div>
          <div className="field">
            <label htmlFor="commissionAmount">Commission</label>
            <input id="commissionAmount" name="commissionAmount" required defaultValue="17450.00" />
          </div>
          <div className="field">
            <label htmlFor="netAmount">Net</label>
            <input id="netAmount" name="netAmount" required defaultValue="482550.00" />
          </div>
          <input type="hidden" name="currency" value="EGP" />
          <button type="submit" className="primary">{t('createPayout')}</button>
        </form>
        {payoutRows.status !== 'ok' || payoutRows.rows.length === 0 ? (
          <p className="muted">{t('emptyPayouts')}</p>
        ) : (
          <ul className="stack-list">
            {payoutRows.rows.map((payout) => (
              <li key={payout.id}>
                {payout.netAmount} {payout.currency} · {payout.status}
                {payout.status === 'PENDING' ? (
                  <form action={transitionPayoutAction} className="inline-form mt-2">
                    <input type="hidden" name="payoutId" value={payout.id} />
                    <input type="hidden" name="newStatus" value="APPROVED" />
                    <button type="submit" className="button ghost">{t('approvePayout')}</button>
                  </form>
                ) : null}
                {payout.status === 'APPROVED' || payout.status === 'PROCESSING' ? (
                  <form action={transitionPayoutAction} className="inline-form mt-2">
                    <input type="hidden" name="payoutId" value={payout.id} />
                    <input type="hidden" name="newStatus" value="PAID" />
                    <input name="evidenceReference" placeholder={t('evidenceReference')} required />
                    <button type="submit" className="button ghost">{t('markPaid')}</button>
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
