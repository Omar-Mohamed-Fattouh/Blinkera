import { getTranslations, setRequestLocale } from 'next-intl/server';
import {
  BanknotesIcon,
  CreditCardIcon,
  DocumentTextIcon,
  ShieldCheckIcon
} from '@heroicons/react/24/outline';
import { parseDatabaseEnvironment, resolveStripeOperationalMode } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import {
  listCommissionOverridesForFinance,
  listCommissionPoliciesForOps
} from '@blinkera/database/commerce';
import { listCommerceTransactionsForFinance } from '@blinkera/database/commerce-transactions';
import { listChatUnlockPoliciesForOps } from '@blinkera/database/conversations';
import { listPaymentIntentsForFinance } from '@blinkera/database/payments';
import {
  getFinanceStripeOverview,
  listLegacyUnpaidOpsProjects,
  listPlatformPricingRulesForAdmin
} from '@blinkera/database/platform-billing';
import { listPayoutsForFinance } from '@blinkera/database/payouts';
import { listReconciliationRecordsForFinance } from '@blinkera/database/reconciliation';
import { DEMO_PROGRESSIVE_EGP_TIERS, calculateProgressiveCommission } from '@blinkera/domain/commerce';
import { isPlatformOpsRole, resolvePlatformStaffNavMode } from '@blinkera/domain/authorization';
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
import { upsertBuyerServiceFeeRuleAction } from '@/lib/server/platform-billing-actions';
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
  const staffMode = resolvePlatformStaffNavMode(access.role);
  const canManageUnlockPolicy = isPlatformOpsRole(access.role);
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
  const stripeOverview = await getFinanceStripeOverview(db, { userId: access.userId });
  const pricingRules = await listPlatformPricingRulesForAdmin(db, { userId: access.userId });
  const legacyUnpaid = await listLegacyUnpaidOpsProjects(db, { userId: access.userId });
  const stripeMode = resolveStripeOperationalMode();

  const sample = calculateProgressiveCommission('500000.00', DEMO_PROGRESSIVE_EGP_TIERS, 'EGP');
  const activeBuyerFee =
    pricingRules.status === 'ok'
      ? pricingRules.rows.find((row) => row.purpose === 'BUYER_SERVICE_FEE' && row.active)
      : null;

  return (
    <DashboardShell
      area="ops"
      staffMode={staffMode}
      title={t('financeTitle')}
      lede={t('financeLede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />
      <p className="muted">{t('honestyPayments')}</p>

      <section className="mt-6 billing-status-row">
        <div className="billing-status-card">
          <ShieldCheckIcon className="billing-icon" aria-hidden />
          <div>
            <p className="billing-kicker">Stripe mode</p>
            <p className="billing-status-value">{stripeMode}</p>
          </div>
        </div>
        <div className="billing-status-card">
          <CreditCardIcon className="billing-icon" aria-hidden />
          <div>
            <p className="billing-kicker">Succeeded fees</p>
            <p className="billing-status-value">
              {stripeOverview.status === 'ok' ? stripeOverview.counts.succeeded : '—'}
            </p>
          </div>
        </div>
        <div className="billing-status-card">
          <DocumentTextIcon className="billing-icon" aria-hidden />
          <div>
            <p className="billing-kicker">Platform invoices</p>
            <p className="billing-status-value">
              {stripeOverview.status === 'ok' ? stripeOverview.counts.invoices : '—'}
            </p>
          </div>
        </div>
        <div className="billing-status-card">
          <BanknotesIcon className="billing-icon" aria-hidden />
          <div>
            <p className="billing-kicker">Live readiness</p>
            <p className="billing-status-value">
              {stripeOverview.status === 'ok' ? stripeOverview.readiness : 'LIVE_NOT_CONFIGURED'}
            </p>
          </div>
        </div>
      </section>
      <p className="muted">
        Platform Stripe fees only — project budgets and provider payouts are out of scope.{' '}
        <Link href="/billing" className="text-link">
          Open billing
        </Link>
      </p>

      <section className="mt-6 dash-panel">
        <h2>Buyer service fee pricing</h2>
        <p className="muted">
          Configure the percentage-based Blinkera buyer service fee. New versions deactivate prior active
          rules. Never charge the project budget — only the quoted platform fee.
        </p>
        {activeBuyerFee ? (
          <p>
            Active: v{activeBuyerFee.version} · {activeBuyerFee.method} ·{' '}
            {activeBuyerFee.percentageRate
              ? `${activeBuyerFee.percentageRate}%`
              : activeBuyerFee.fixedAmount ?? '—'}{' '}
            · {activeBuyerFee.currency}
          </p>
        ) : (
          <p className="muted">No active buyer service fee rule.</p>
        )}
        <form action={upsertBuyerServiceFeeRuleAction} className="journey-form mt-4">
          <div className="field">
            <label htmlFor="buyerFeeCurrency">Currency</label>
            <input id="buyerFeeCurrency" name="currency" defaultValue={activeBuyerFee?.currency ?? 'USD'} maxLength={3} required />
          </div>
          <div className="field">
            <label htmlFor="buyerFeeRate">Percentage rate</label>
            <input
              id="buyerFeeRate"
              name="percentageRate"
              defaultValue={activeBuyerFee?.percentageRate ?? '2.00'}
              required
              placeholder="2.00"
            />
          </div>
          <div className="field">
            <label htmlFor="buyerFeeMin">Minimum fee (optional)</label>
            <input id="buyerFeeMin" name="minimumFee" defaultValue={activeBuyerFee?.minimumFee ?? ''} placeholder="10.00" />
          </div>
          <div className="field">
            <label htmlFor="buyerFeeMax">Maximum fee (optional)</label>
            <input id="buyerFeeMax" name="maximumFee" defaultValue={activeBuyerFee?.maximumFee ?? ''} placeholder="5000.00" />
          </div>
          <div className="field">
            <label htmlFor="buyerFeeDesc">Description</label>
            <input
              id="buyerFeeDesc"
              name="description"
              defaultValue={activeBuyerFee?.description ?? ''}
              placeholder="Blinkera buyer service fee…"
            />
          </div>
          <button className="primary" type="submit">
            Activate new pricing version
          </button>
        </form>
        {pricingRules.status === 'ok' && pricingRules.rows.length > 0 ? (
          <table className="data-table mt-4">
            <thead>
              <tr>
                <th>Code</th>
                <th>Purpose</th>
                <th>Method</th>
                <th>Rate / Fixed</th>
                <th>Currency</th>
                <th>Version</th>
                <th>Active</th>
              </tr>
            </thead>
            <tbody>
              {pricingRules.rows.slice(0, 20).map((row) => (
                <tr key={row.id}>
                  <td>{row.code}</td>
                  <td>{row.purpose}</td>
                  <td>{row.method}</td>
                  <td>{row.percentageRate ?? row.fixedAmount ?? '—'}</td>
                  <td>{row.currency}</td>
                  <td>{row.version}</td>
                  <td>{row.active ? 'yes' : 'no'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : null}
      </section>

      <section className="mt-6 dash-panel">
        <h2>Legacy ops submissions (pre-payment gate)</h2>
        <p className="muted">
          Projects already submitted to Operations before the buyer service-fee gate. Not charged retroactively.
          Review manually — do not auto-publish.
        </p>
        {legacyUnpaid.status === 'ok' && legacyUnpaid.rows.length > 0 ? (
          <table className="data-table">
            <thead>
              <tr>
                <th>Project</th>
                <th>Status</th>
                <th>Budget</th>
                <th>Fee status</th>
              </tr>
            </thead>
            <tbody>
              {legacyUnpaid.rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    <Link href={`/ops?projectId=${row.id}`}>{row.name}</Link>
                  </td>
                  <td>{row.status}</td>
                  <td>{row.budget || '—'}</td>
                  <td>{row.buyerServiceFeeStatus}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="muted">No legacy unpaid ops submissions.</p>
        )}
      </section>

      <section className="mt-6">
        <h2>{t('progressiveTitle')}</h2>
        <p className="muted">{t('tiersFormatHint')}</p>
        {'status' in sample ? (
          <p className="muted">{sample.reason}</p>
        ) : (
          <div>
            <p>
              {t('progressiveDemoResult', {
                amount: '500,000',
                commission: sample.commissionAmount,
                expected: '17450.00'
              })}
            </p>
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
            <input id="policyName" name="name" required defaultValue={t('progressivePolicyDefaultName')} />
          </div>
          <div className="field">
            <label htmlFor="party">{t('policyParty')}</label>
            <select id="party" name="party" defaultValue="provider">
              <option value="provider">{t('partyProvider')}</option>
              <option value="customer">{t('partyCustomer')}</option>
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
            <input id="notes" name="notes" defaultValue={t('progressiveNotesDefault')} />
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
          <p className="muted">{t('unavailable')}</p>
        ) : (
          <ul className="stack-list">
            {policies.rows.map((policy) => {
              const localizedName = policy.name === 'Default buyer managed-service 1.5%'
                ? t('policyNameDefaultBuyer')
                : policy.name === 'Default provider commission 5%'
                  ? t('policyNameDefaultProvider')
                  : policy.name;
              const localizedKind = policy.kind === 'percentage'
                ? t('policyKindPercentage')
                : policy.kind === 'progressive'
                  ? t('policyKindProgressive')
                  : policy.kind;
              return (
              <li key={policy.id}>
                <Link href={`/finance/policies/${policy.id}`} className="text-link">
                  {localizedName}
                </Link>
                <span className="muted">
                  {' '}
                  · {localizedKind} · {policy.party === 'provider' ? t('partyProvider') : t('partyCustomer')} · {policy.currency}
                </span>
              </li>
              );
            })}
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
            <select id="source" name="source" required defaultValue="manual">
              <option value="manual">{t('reconSourceManual')}</option>
              <option value="bank_statement">{t('reconSourceBank')}</option>
              <option value="provider_report">{t('reconSourceProvider')}</option>
              <option value="other">{t('reconSourceOther')}</option>
            </select>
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
                      <option value="matched">{t('reconMatched')}</option>
                      <option value="resolved">{t('reconResolved')}</option>
                      <option value="written_off">{t('reconWrittenOff')}</option>
                    </select>
                    <input name="internalPaymentIntentId" placeholder={t('paymentIntentIdPlaceholder')} />
                    <button type="submit" className="button ghost">{t('resolveReconciliation')}</button>
                  </form>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      {canManageUnlockPolicy ? (
        <section className="mt-8">
          <h2>{t('unlockPolicyTitle')}</h2>
          <form action={upsertChatUnlockPolicyAction} className="journey-form dash-panel mb-4">
            <div className="field">
              <label htmlFor="unlockName">{t('policyName')}</label>
              <input id="unlockName" name="name" required defaultValue={t('unlockPolicyDefaultName')} />
            </div>
            <input type="hidden" name="version" value="cfm-unlock-v1" />
            <label><input type="checkbox" name="requireProviderSelected" value="1" defaultChecked /> {t('unlockRequireProvider')}</label>
            <label><input type="checkbox" name="requireAgreementRecorded" value="1" defaultChecked /> {t('unlockRequireAgreement')}</label>
            <label><input type="checkbox" name="requireOpsApproval" value="1" defaultChecked /> {t('unlockRequireOps')}</label>
            <label><input type="checkbox" name="requireProposalAccepted" value="1" /> {t('unlockRequireProposal')}</label>
            <label><input type="checkbox" name="requireInitialPayment" value="1" /> {t('unlockRequirePayment')}</label>
            <label><input type="checkbox" name="allowShortlistClarification" value="1" defaultChecked /> {t('unlockAllowShortlist')}</label>
            <label><input type="checkbox" name="completedReadOnly" value="1" defaultChecked /> {t('unlockCompletedReadOnly')}</label>
            <button type="submit" className="primary">{t('saveUnlockPolicy')}</button>
          </form>
          {unlockPolicies.status === 'ok' ? (
            <ul className="stack-list">
              {unlockPolicies.rows.map((policy) => {
                const unlockName = policy.name === 'Default CFM unlock policy'
                  ? t('policyNameDefaultUnlock')
                  : policy.name;
                return (
                <li key={policy.id}>
                  {policy.active ? t('statusActive') : t('statusInactive')} · {unlockName} · {policy.version}
                </li>
                );
              })}
            </ul>
          ) : null}
        </section>
      ) : null}

      <section className="mt-8">
        <h2>{t('transactionsTitle')}</h2>
        {transactions.status !== 'ok' || transactions.rows.length === 0 ? (
          <p className="muted">{t('emptyTransactions')}</p>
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
            <label htmlFor="agreementId">{t('agreementId')}</label>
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
            <label htmlFor="agreementIdPayout">{t('agreementId')}</label>
            <input id="agreementIdPayout" name="agreementId" required />
          </div>
          <div className="field">
            <label htmlFor="grossAmount">{t('grossAmount')}</label>
            <input id="grossAmount" name="grossAmount" required defaultValue="500000.00" />
          </div>
          <div className="field">
            <label htmlFor="commissionAmount">{t('commissionAmount')}</label>
            <input id="commissionAmount" name="commissionAmount" required defaultValue="17450.00" />
          </div>
          <div className="field">
            <label htmlFor="netAmount">{t('netAmount')}</label>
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
