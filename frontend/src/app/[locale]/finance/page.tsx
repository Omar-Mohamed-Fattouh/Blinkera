import { pageMetadata } from '@/lib/seo';
import {
  AdjustmentsHorizontalIcon,
  ArrowPathIcon,
  BanknotesIcon,
  CalculatorIcon,
  CreditCardIcon,
  DocumentTextIcon,
  ExclamationTriangleIcon,
  LockOpenIcon,
  ReceiptPercentIcon,
  ScaleIcon,
  ShieldCheckIcon
} from '@heroicons/react/24/outline';
import { getTranslations, setRequestLocale } from 'next-intl/server';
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
import {
  ExecutiveCard,
  ExecutiveEmpty,
  ExecutiveHero,
  ExecutiveKpiCard,
  ExecutiveTabs,
  StatusPill
} from '@/components/executive/ExecutiveUi';
import { Link } from '@/i18n/navigation';
import { formatMoneyBand, humanizeCode, shortReference } from '@/lib/format-human';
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

type FinanceTab = 'pricing' | 'policies' | 'transactions' | 'payouts' | 'governance';

function parseFinanceTab(raw?: string): FinanceTab {
  if (raw === 'policies' || raw === 'transactions' || raw === 'payouts' || raw === 'governance') {
    return raw;
  }
  return 'pricing';
}

export default async function FinanceWorkspacePage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string; calc?: string; tab?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Cfm');
  const query = await searchParams;
  const activeTab = parseFinanceTab(query.tab);
  const access = await requirePlatformFinanceWorkspace('/finance');
  const staffMode = resolvePlatformStaffNavMode(access.role);
  const canManageUnlockPolicy = isPlatformOpsRole(access.role);
  const identity = await readDashboardIdentity();
  if (!identity) {
    throw new Error('No identity');
  }

  const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  const [
    policies,
    payments,
    payoutRows,
    transactions,
    overrides,
    reconciliation,
    unlockPolicies,
    stripeOverview,
    pricingRules,
    legacyUnpaid
  ] = await Promise.all([
    listCommissionPoliciesForOps(db, { userId: access.userId, limit: 50 }),
    listPaymentIntentsForFinance(db, { userId: access.userId, limit: 50 }),
    listPayoutsForFinance(db, { userId: access.userId, limit: 50 }),
    listCommerceTransactionsForFinance(db, { userId: access.userId, limit: 50 }),
    listCommissionOverridesForFinance(db, { userId: access.userId, limit: 50 }),
    listReconciliationRecordsForFinance(db, { userId: access.userId, limit: 50 }),
    listChatUnlockPoliciesForOps(db, { userId: access.userId }),
    getFinanceStripeOverview(db, { userId: access.userId }),
    listPlatformPricingRulesForAdmin(db, { userId: access.userId }),
    listLegacyUnpaidOpsProjects(db, { userId: access.userId })
  ]);

  const stripeMode = resolveStripeOperationalMode();
  const sample = calculateProgressiveCommission('500000.00', DEMO_PROGRESSIVE_EGP_TIERS, 'EGP');
  const activeBuyerFee =
    pricingRules.status === 'ok'
      ? pricingRules.rows.find((row) => row.purpose === 'BUYER_SERVICE_FEE' && row.active && !row.code.startsWith('buyer_service_fee_currency_'))
      : null;

  const readinessRaw =
    stripeOverview.status === 'ok' ? stripeOverview.readiness : 'LIVE_NOT_CONFIGURED';

  const policyCount = policies.status === 'ok' ? policies.rows.length : 0;
  const txPaymentCount =
    (transactions.status === 'ok' ? transactions.rows.length : 0) +
    (payments.status === 'ok' ? payments.rows.length : 0);
  const payoutCount = payoutRows.status === 'ok' ? payoutRows.rows.length : 0;
  const governanceCount =
    (overrides.status === 'ok' ? overrides.rows.length : 0) +
    (reconciliation.status === 'ok' ? reconciliation.rows.length : 0) +
    (legacyUnpaid.status === 'ok' ? legacyUnpaid.rows.length : 0);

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
      hero={false}
      pageHead={false}
    >
      <FormMessage error={query.error} notice={query.notice} />

      <ExecutiveHero
        eyebrow="Treasury, Billing & Commission Ledger"
        title={t('financeTitle')}
        subtitle={t('financeLede')}
        actions={
          <>
            <Link
              href="/billing"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/12 border border-white/20 px-4 py-2 text-[13px] font-semibold text-white no-underline hover:bg-white/20 transition"
            >
              Open billing
            </Link>
            <Link
              href="/admin/commerce"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-[13px] font-semibold text-[#18442e] no-underline shadow-xs hover:bg-emerald-50 transition"
            >
              Revenue policies
            </Link>
          </>
        }
      />

      {/* Always-visible 4-card Stripe & Treasury KPI strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
        <ExecutiveKpiCard
          label="Stripe Mode"
          value={humanizeCode(stripeMode)}
          hint="Platform fee collection gateway"
          icon={<ShieldCheckIcon className="h-4.5 w-4.5" />}
          tone={stripeMode === 'live' ? 'emerald' : 'indigo'}
        />
        <ExecutiveKpiCard
          label="Succeeded Fees"
          value={stripeOverview.status === 'ok' ? stripeOverview.counts.succeeded : '—'}
          hint="Verified paid buyer & access fees"
          icon={<CreditCardIcon className="h-4.5 w-4.5" />}
          tone="emerald"
        />
        <ExecutiveKpiCard
          label="Platform Invoices"
          value={stripeOverview.status === 'ok' ? stripeOverview.counts.invoices : '—'}
          hint="Issued platform billing records"
          icon={<DocumentTextIcon className="h-4.5 w-4.5" />}
          tone="sky"
        />
        <ExecutiveKpiCard
          label="Live Readiness"
          value={humanizeCode(readinessRaw)}
          hint={t('honestyPayments')}
          icon={<BanknotesIcon className="h-4.5 w-4.5" />}
          tone={readinessRaw === 'LIVE_READY' ? 'emerald' : 'amber'}
        />
      </div>

      {/* Clear Tabbed Navigation — one focused workspace at a time */}
      <ExecutiveTabs
        activeId={activeTab}
        tabs={[
          {
            id: 'pricing',
            label: 'Pricing & Stripe',
            href: '/finance?tab=pricing',
            icon: <ReceiptPercentIcon className="h-4 w-4" />,
            badge: pricingRules.status === 'ok' ? pricingRules.rows.length : 0,
            description:
              'Manage active buyer service-fee percentages and view the full audit history of versioned platform pricing rules.'
          },
          {
            id: 'policies',
            label: 'Commission Policies',
            href: '/finance?tab=policies',
            icon: <CalculatorIcon className="h-4 w-4" />,
            badge: policyCount,
            description:
              'Simulate progressive commission brackets, publish new commission schedules, and inspect every active policy.'
          },
          {
            id: 'transactions',
            label: 'Transactions & Payments',
            href: '/finance?tab=transactions',
            icon: <CreditCardIcon className="h-4 w-4" />,
            badge: txPaymentCount,
            description:
              'Track commercial agreements turned into ledger transactions, review payment intents, and handle refund approvals.'
          },
          {
            id: 'payouts',
            label: 'Payouts',
            href: '/finance?tab=payouts',
            icon: <BanknotesIcon className="h-4 w-4" />,
            badge: payoutCount,
            description:
              'Create, approve, and settle provider payout batches with evidence references.'
          },
          {
            id: 'governance',
            label: 'Reconciliation & Rules',
            href: '/finance?tab=governance',
            icon: <ScaleIcon className="h-4 w-4" />,
            badge: governanceCount,
            description:
              'Resolve bank reconciliation exceptions, approve custom commission overrides, configure chat unlock rules, and review legacy pre-gate projects.'
          }
        ]}
      />

      {/* TAB 1: Pricing & Stripe */}
      {activeTab === 'pricing' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <ExecutiveCard
              title="Buyer Service Fee Pricing"
              subtitle="Set the percentage-based Blinkera buyer service fee. Activating a new version automatically retires the previous version."
              icon={<ReceiptPercentIcon className="h-5 w-5" />}
              className="xl:col-span-5"
            >
              {activeBuyerFee ? (
                <div className="mb-4 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-4 py-3 text-xs text-[#18442e]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold uppercase tracking-wider text-[10.5px]">Active Pricing Rule</span>
                    <StatusPill label={`Version ${activeBuyerFee.version}`} tone="emerald" />
                  </div>
                  <div className="mt-1.5 text-lg font-bold tabular-nums">
                    {activeBuyerFee.percentageRate
                      ? `${activeBuyerFee.percentageRate}%`
                      : activeBuyerFee.fixedAmount ?? '—'}{' '}
                    <span className="text-xs font-medium text-emerald-800">
                      · {humanizeCode(activeBuyerFee.method)} · {activeBuyerFee.currency}
                    </span>
                  </div>
                </div>
              ) : (
                <p className="mb-4 text-xs text-slate-500">No active buyer service fee rule configured yet.</p>
              )}

              <form action={upsertBuyerServiceFeeRuleAction} className="space-y-3">
                <div className="field !m-0">
                  <label htmlFor="buyerFeeScope" className="text-xs font-semibold text-slate-600">Applies to</label>
                  <select id="buyerFeeScope" name="scope" defaultValue="default">
                    <option value="default">Default rule for all currencies</option>
                    <option value="currency">Only budgets in the currency below</option>
                  </select>
                  <p className="mt-1 text-xs text-slate-500">
                    Percentage fees are charged in the budget currency. Minimum and maximum fees apply only to budgets in the rule currency.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="field !m-0">
                    <label htmlFor="buyerFeeCurrency" className="text-xs font-semibold text-slate-600">Currency</label>
                    <input id="buyerFeeCurrency" name="currency" defaultValue={activeBuyerFee?.currency ?? 'USD'} maxLength={3} required />
                  </div>
                  <div className="field !m-0">
                    <label htmlFor="buyerFeeRate" className="text-xs font-semibold text-slate-600">Percentage rate (%)</label>
                    <input
                      id="buyerFeeRate"
                      name="percentageRate"
                      defaultValue={activeBuyerFee?.percentageRate ?? '2.00'}
                      required
                      placeholder="2.00"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="field !m-0">
                    <label htmlFor="buyerFeeMin" className="text-xs font-semibold text-slate-600">Minimum fee</label>
                    <input id="buyerFeeMin" name="minimumFee" defaultValue={activeBuyerFee?.minimumFee ?? ''} placeholder="10.00" />
                  </div>
                  <div className="field !m-0">
                    <label htmlFor="buyerFeeMax" className="text-xs font-semibold text-slate-600">Maximum fee</label>
                    <input id="buyerFeeMax" name="maximumFee" defaultValue={activeBuyerFee?.maximumFee ?? ''} placeholder="5000.00" />
                  </div>
                </div>
                <div className="field !m-0">
                  <label htmlFor="buyerFeeDesc" className="text-xs font-semibold text-slate-600">Description</label>
                  <input
                    id="buyerFeeDesc"
                    name="description"
                    defaultValue={activeBuyerFee?.description ?? ''}
                    placeholder="Blinkera buyer service fee…"
                  />
                </div>
                <button className="primary w-full" type="submit">
                  Activate new pricing version
                </button>
              </form>
            </ExecutiveCard>

            <ExecutiveCard
              title="Versioned Pricing Rules"
              subtitle="Complete immutable history of platform pricing rules."
              badge={pricingRules.status === 'ok' ? pricingRules.rows.length : 0}
              icon={<DocumentTextIcon className="h-5 w-5" />}
              flush
              className="xl:col-span-7"
            >
              {pricingRules.status === 'ok' && pricingRules.rows.length > 0 ? (
                <div className="divide-y divide-slate-100">
                  {pricingRules.rows.slice(0, 20).map((row) => (
                    <div
                      key={row.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50/60 transition"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 mb-0.5">
                          <span className="text-sm font-bold text-slate-900">
                            {humanizeCode(row.purpose)}
                          </span>
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 tabular-nums">
                            v{row.version}
                          </span>
                          <StatusPill label={row.active ? 'Active' : 'Archived'} tone={row.active ? 'emerald' : 'slate'} />
                        </div>
                        <div className="text-xs text-slate-500">
                          {humanizeCode(row.code)} · {humanizeCode(row.method)}
                        </div>
                      </div>
                      <div className="text-end shrink-0">
                        <div className="text-base font-bold text-[#18442e] tabular-nums">
                          {row.percentageRate
                            ? `${row.percentageRate}%`
                            : `${row.currency} ${row.fixedAmount ?? '—'}`}
                        </div>
                        <div className="text-[11px] text-slate-400">{row.currency}</div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <ExecutiveEmpty title="No pricing rules recorded yet." />
              )}
            </ExecutiveCard>
          </div>
        </div>
      ) : null}

      {/* TAB 2: Commission Policies */}
      {activeTab === 'policies' ? (
        <div className="space-y-6">
          <ExecutiveCard
            title={t('policiesHeading')}
            subtitle="Click any policy to inspect its immutable version history and bracket schedule."
            badge={policyCount}
            icon={<DocumentTextIcon className="h-5 w-5" />}
            flush
          >
            {policies.status !== 'ok' || policies.rows.length === 0 ? (
              <ExecutiveEmpty title={t('unavailable')} />
            ) : (
              <div className="divide-y divide-slate-100">
                {policies.rows.map((policy) => {
                  const localizedName =
                    policy.name === 'Default buyer managed-service 1.5%'
                      ? t('policyNameDefaultBuyer')
                      : policy.name === 'Default provider commission 5%'
                        ? t('policyNameDefaultProvider')
                        : policy.name;
                  return (
                    <div
                      key={policy.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50/60 transition"
                    >
                      <div className="min-w-0">
                        <Link
                          href={`/finance/policies/${policy.id}`}
                          className="text-sm font-bold text-[#18442e] hover:underline"
                        >
                          {localizedName}
                        </Link>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span>{humanizeCode(policy.kind)}</span>
                          <span>·</span>
                          <span>
                            {policy.party === 'provider' ? t('partyProvider') : t('partyCustomer')}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <StatusPill label={policy.currency} tone="slate" />
                        <Link
                          href={`/finance/policies/${policy.id}`}
                          className="button ghost !py-1.5 !px-3 !text-xs !rounded-xl"
                        >
                          View versions
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </ExecutiveCard>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            <ExecutiveCard
              title={t('progressiveTitle')}
              subtitle="Live progressive bracket preview for a 500,000 EGP deal."
              icon={<CalculatorIcon className="h-5 w-5" />}
              className="xl:col-span-7"
            >
              {'status' in sample ? (
                <p className="text-sm text-slate-500">{sample.reason}</p>
              ) : (
                <div>
                  <div className="mb-4 rounded-xl border border-emerald-200/75 bg-emerald-50/60 px-4 py-3 text-sm font-medium text-[#18442e]">
                    {t('progressiveDemoResult', {
                      amount: '500,000',
                      commission: sample.commissionAmount,
                      expected: '17450.00'
                    })}
                  </div>
                  <div className="overflow-x-auto rounded-xl border border-slate-200/80">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200/80 text-[11px] uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="py-2.5 px-3.5 text-start font-semibold">{t('tierUpTo')}</th>
                          <th className="py-2.5 px-3.5 text-start font-semibold">{t('projectValue')}</th>
                          <th className="py-2.5 px-3.5 text-start font-semibold">{t('tierRate')}</th>
                          <th className="py-2.5 px-3.5 text-start font-semibold">{t('commissionAmount')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {sample.tierBreakdown?.map((line) => (
                          <tr key={line.tierIndex}>
                            <td className="py-2.5 px-3.5 font-medium text-slate-700 tabular-nums">
                              {formatMoneyBand(line.bandFrom, 'EGP')} – {line.bandTo ? formatMoneyBand(line.bandTo) : '∞'}
                            </td>
                            <td className="py-2.5 px-3.5 tabular-nums text-slate-700">
                              {formatMoneyBand(line.amountInTier, 'EGP')}
                            </td>
                            <td className="py-2.5 px-3.5 font-semibold text-indigo-700 tabular-nums">
                              {line.ratePercent}%
                            </td>
                            <td className="py-2.5 px-3.5 font-bold text-[#18442e] tabular-nums">
                              {formatMoneyBand(line.commission, 'EGP')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap items-center gap-3">
                <form action={ensureDemoProgressivePolicyAction}>
                  <button type="submit" className="button ghost !py-2 !px-3.5 !text-xs !rounded-xl">
                    {t('progressiveDemo')}
                  </button>
                </form>
                <form action={previewProgressiveCalculationAction} className="flex items-center gap-2">
                  <input type="hidden" name="tiers" value={JSON.stringify(DEMO_PROGRESSIVE_EGP_TIERS)} />
                  <input
                    name="projectValue"
                    defaultValue="500000.00"
                    aria-label={t('projectValue')}
                    className="!w-36 !py-1.5 !px-3 !text-xs !rounded-xl"
                  />
                  <button type="submit" className="button ghost !py-2 !px-3.5 !text-xs !rounded-xl">
                    {t('previewCalc')}
                  </button>
                </form>
              </div>
            </ExecutiveCard>

            <ExecutiveCard
              title={t('createProgressivePolicy')}
              subtitle={t('tiersFormatHint')}
              icon={<AdjustmentsHorizontalIcon className="h-5 w-5" />}
              className="xl:col-span-5"
            >
              <form action={createProgressivePolicyAction} className="space-y-3">
                <div className="field !m-0">
                  <label htmlFor="policyName" className="text-xs font-semibold text-slate-600">{t('policyName')}</label>
                  <input id="policyName" name="name" required defaultValue={t('progressivePolicyDefaultName')} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="field !m-0">
                    <label htmlFor="party" className="text-xs font-semibold text-slate-600">{t('policyParty')}</label>
                    <select id="party" name="party" defaultValue="provider">
                      <option value="provider">{t('partyProvider')}</option>
                      <option value="customer">{t('partyCustomer')}</option>
                    </select>
                  </div>
                  <div className="field !m-0">
                    <label htmlFor="currency" className="text-xs font-semibold text-slate-600">{t('currency')}</label>
                    <input id="currency" name="currency" defaultValue="EGP" maxLength={3} required />
                  </div>
                </div>
                <div className="field !m-0">
                  <label htmlFor="tiers" className="text-xs font-semibold text-slate-600">{t('tiersSchedule')}</label>
                  <textarea
                    id="tiers"
                    name="tiers"
                    rows={6}
                    className="font-mono !text-xs"
                    defaultValue={JSON.stringify(DEMO_PROGRESSIVE_EGP_TIERS, null, 2)}
                    required
                  />
                </div>
                <div className="field !m-0">
                  <label htmlFor="notes" className="text-xs font-semibold text-slate-600">{t('notes')}</label>
                  <input id="notes" name="notes" defaultValue={t('progressiveNotesDefault')} />
                </div>
                <button type="submit" className="primary w-full">{t('createProgressivePolicy')}</button>
              </form>
            </ExecutiveCard>
          </div>
        </div>
      ) : null}

      {/* TAB 3: Transactions & Payments */}
      {activeTab === 'transactions' ? (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
          <ExecutiveCard
            title={t('transactionsTitle')}
            subtitle="Commercial ledger entries created from recorded agreements."
            badge={transactions.status === 'ok' ? transactions.rows.length : 0}
            icon={<BanknotesIcon className="h-5 w-5" />}
          >
            <form action={createTransactionFromAgreementAction} className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5 pb-5 border-b border-slate-100">
              <div className="field !m-0">
                <label htmlFor="agreementId" className="text-xs font-semibold text-slate-600">{t('agreementId')}</label>
                <input id="agreementId" name="agreementId" required placeholder="Paste agreement ID..." />
              </div>
              <div className="field !m-0">
                <label htmlFor="agreedAmount" className="text-xs font-semibold text-slate-600">{t('projectValue')}</label>
                <input id="agreedAmount" name="agreedAmount" required defaultValue="500000.00" />
              </div>
              <input type="hidden" name="currency" value="EGP" />
              <button type="submit" className="primary sm:col-span-2">{t('createTransaction')}</button>
            </form>

            {transactions.status !== 'ok' || transactions.rows.length === 0 ? (
              <ExecutiveEmpty title={t('emptyTransactions')} />
            ) : (
              <div className="space-y-2.5">
                {transactions.rows.map((tx) => (
                  <div key={tx.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/75 px-4 py-3 text-xs hover:bg-slate-50/50 transition">
                    <div>
                      <Link href={`/transactions/${tx.id}`} className="font-mono font-bold text-[#18442e] hover:underline">
                        {shortReference(tx.id)}
                      </Link>
                      <div className="mt-0.5 text-sm font-bold text-slate-900 tabular-nums">
                        {formatMoneyBand(tx.agreedAmount, tx.currency)}
                      </div>
                    </div>
                    <StatusPill label={humanizeCode(tx.status)} />
                  </div>
                ))}
              </div>
            )}
          </ExecutiveCard>

          <ExecutiveCard
            title={t('paymentsTitle')}
            subtitle="Payment intents, receipts, and refund approval controls."
            badge={payments.status === 'ok' ? payments.rows.length : 0}
            icon={<CreditCardIcon className="h-5 w-5" />}
          >
            {payments.status !== 'ok' || payments.rows.length === 0 ? (
              <ExecutiveEmpty title={t('emptyPayments')} />
            ) : (
              <div className="space-y-3 mb-5">
                {payments.rows.map((payment) => (
                  <div key={payment.id} className="rounded-xl border border-slate-200/75 bg-slate-50/50 p-3.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900 tabular-nums">
                        {formatMoneyBand(payment.amount, payment.currency)}
                      </span>
                      <StatusPill label={humanizeCode(payment.status)} />
                    </div>
                    <div className="text-[11.5px] text-slate-500 mt-0.5">
                      {humanizeCode(payment.providerId)} · {humanizeCode(payment.method)}
                    </div>
                    {payment.status === 'SUCCEEDED' ? (
                      <form action={requestRefundAction} className="mt-2.5 flex items-center gap-2">
                        <input type="hidden" name="paymentIntentId" value={payment.id} />
                        <input type="hidden" name="amount" value={payment.amount} />
                        <input name="reason" placeholder={t('refundReason')} required className="!py-1.5 !px-2.5 !text-xs !rounded-lg" />
                        <button type="submit" className="button ghost !py-1.5 !px-3 !text-xs !rounded-lg shrink-0">
                          {t('requestRefund')}
                        </button>
                      </form>
                    ) : null}
                  </div>
                ))}
              </div>
            )}

            <form action={approveRefundAction} className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-end">
              <div className="field !m-0 flex-1">
                <label htmlFor="refundId" className="text-xs font-semibold text-slate-600">{t('refundId')}</label>
                <input id="refundId" name="refundId" required placeholder="Refund reference ID..." />
              </div>
              <button type="submit" className="button ghost shrink-0">{t('approveRefund')}</button>
            </form>
          </ExecutiveCard>
        </div>
      ) : null}

      {/* TAB 4: Payouts */}
      {activeTab === 'payouts' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <ExecutiveCard
            title={t('createPayout')}
            subtitle="Record a new provider payout breakdown (gross, commission, net)."
            icon={<BanknotesIcon className="h-5 w-5" />}
            className="xl:col-span-5"
          >
            <form action={createPayoutAction} className="space-y-3">
              <div className="field !m-0">
                <label htmlFor="providerOrganizationId" className="text-xs font-semibold text-slate-600">{t('providerOrganizationId')}</label>
                <input id="providerOrganizationId" name="providerOrganizationId" required />
              </div>
              <div className="field !m-0">
                <label htmlFor="agreementIdPayout" className="text-xs font-semibold text-slate-600">{t('agreementId')}</label>
                <input id="agreementIdPayout" name="agreementId" required />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="field !m-0">
                  <label htmlFor="grossAmount" className="text-[11px] font-semibold text-slate-600">{t('grossAmount')}</label>
                  <input id="grossAmount" name="grossAmount" required defaultValue="500000.00" />
                </div>
                <div className="field !m-0">
                  <label htmlFor="commissionAmount" className="text-[11px] font-semibold text-slate-600">{t('commissionAmount')}</label>
                  <input id="commissionAmount" name="commissionAmount" required defaultValue="17450.00" />
                </div>
                <div className="field !m-0">
                  <label htmlFor="netAmount" className="text-[11px] font-semibold text-slate-600">{t('netAmount')}</label>
                  <input id="netAmount" name="netAmount" required defaultValue="482550.00" />
                </div>
              </div>
              <input type="hidden" name="currency" value="EGP" />
              <button type="submit" className="primary w-full">{t('createPayout')}</button>
            </form>
          </ExecutiveCard>

          <ExecutiveCard
            title={t('payoutsTitle')}
            subtitle="Approve pending payouts and record settlement evidence."
            badge={payoutCount}
            icon={<BanknotesIcon className="h-5 w-5" />}
            flush
            className="xl:col-span-7"
          >
            {payoutRows.status !== 'ok' || payoutRows.rows.length === 0 ? (
              <ExecutiveEmpty title={t('emptyPayouts')} />
            ) : (
              <div className="divide-y divide-slate-100">
                {payoutRows.rows.map((payout) => (
                  <div key={payout.id} className="p-5 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50/50 transition">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-base font-bold text-slate-900 tabular-nums">
                          {formatMoneyBand(payout.netAmount, payout.currency)}
                        </span>
                        <StatusPill label={humanizeCode(payout.status)} />
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 font-mono">
                        {shortReference(payout.id)}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {payout.status === 'PENDING' ? (
                        <form action={transitionPayoutAction}>
                          <input type="hidden" name="payoutId" value={payout.id} />
                          <input type="hidden" name="newStatus" value="APPROVED" />
                          <button type="submit" className="button primary !py-1.5 !px-3.5 !text-xs !rounded-xl">
                            {t('approvePayout')}
                          </button>
                        </form>
                      ) : null}
                      {payout.status === 'APPROVED' || payout.status === 'PROCESSING' ? (
                        <form action={transitionPayoutAction} className="flex items-center gap-2">
                          <input type="hidden" name="payoutId" value={payout.id} />
                          <input type="hidden" name="newStatus" value="PAID" />
                          <input name="evidenceReference" placeholder={t('evidenceReference')} required className="!py-1.5 !px-2.5 !text-xs !rounded-xl !w-44" />
                          <button type="submit" className="button primary !py-1.5 !px-3.5 !text-xs !rounded-xl shrink-0">
                            {t('markPaid')}
                          </button>
                        </form>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </ExecutiveCard>
        </div>
      ) : null}

      {/* TAB 5: Reconciliation & Governance */}
      {activeTab === 'governance' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
            <ExecutiveCard
              title={t('reconciliationTitle')}
              subtitle="Log and resolve bank statement or provider report discrepancies."
              badge={reconciliation.status === 'ok' ? reconciliation.rows.length : 0}
              icon={<ArrowPathIcon className="h-5 w-5" />}
            >
              <form action={createReconciliationExceptionAction} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-4 pb-4 border-b border-slate-100">
                <div className="field !m-0">
                  <label htmlFor="source" className="text-xs font-semibold text-slate-600">{t('reconSource')}</label>
                  <select id="source" name="source" required defaultValue="manual">
                    <option value="manual">{t('reconSourceManual')}</option>
                    <option value="bank_statement">{t('reconSourceBank')}</option>
                    <option value="provider_report">{t('reconSourceProvider')}</option>
                    <option value="other">{t('reconSourceOther')}</option>
                  </select>
                </div>
                <div className="field !m-0">
                  <label htmlFor="externalReference" className="text-xs font-semibold text-slate-600">{t('externalReference')}</label>
                  <input id="externalReference" name="externalReference" required />
                </div>
                <div className="field !m-0">
                  <label htmlFor="reconAmount" className="text-xs font-semibold text-slate-600">{t('projectValue')}</label>
                  <input id="reconAmount" name="amount" required defaultValue="0.00" />
                </div>
                <input type="hidden" name="currency" value="EGP" />
                <div className="field !m-0">
                  <label htmlFor="reconNotes" className="text-xs font-semibold text-slate-600">{t('notes')}</label>
                  <input id="reconNotes" name="notes" />
                </div>
                <button type="submit" className="primary sm:col-span-2">{t('createReconciliation')}</button>
              </form>

              {reconciliation.status !== 'ok' || reconciliation.rows.length === 0 ? (
                <p className="text-xs text-slate-500 m-0">{t('emptyReconciliation')}</p>
              ) : (
                <div className="space-y-2.5">
                  {reconciliation.rows.map((row) => (
                    <div key={row.id} className="rounded-xl border border-slate-200/75 bg-slate-50/50 p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <StatusPill label={humanizeCode(row.status)} />
                          <span className="font-medium text-slate-700">
                            {humanizeCode(row.source)} · {row.externalReference}
                          </span>
                        </div>
                        <span className="font-bold text-slate-900 tabular-nums">
                          {formatMoneyBand(row.amount, row.currency)}
                        </span>
                      </div>
                      {row.status === 'unmatched' ? (
                        <form action={resolveReconciliationRecordAction} className="mt-2.5 flex flex-wrap items-center gap-2">
                          <input type="hidden" name="recordId" value={row.id} />
                          <select name="status" defaultValue="matched" className="!w-auto !py-1 !px-2 !text-xs !rounded-lg">
                            <option value="matched">{t('reconMatched')}</option>
                            <option value="resolved">{t('reconResolved')}</option>
                            <option value="written_off">{t('reconWrittenOff')}</option>
                          </select>
                          <input
                            name="internalPaymentIntentId"
                            placeholder={t('paymentIntentIdPlaceholder')}
                            className="!w-44 !py-1 !px-2 !text-xs !rounded-lg"
                          />
                          <button type="submit" className="button ghost !py-1 !px-2.5 !text-xs !rounded-lg">
                            {t('resolveReconciliation')}
                          </button>
                        </form>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </ExecutiveCard>

            <ExecutiveCard
              title={t('overridesTitle')}
              subtitle="Request or approve custom commission rate overrides on a specific policy."
              badge={overrides.status === 'ok' ? overrides.rows.length : 0}
              icon={<ScaleIcon className="h-5 w-5" />}
            >
              <form action={createCommissionOverrideAction} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mb-4 pb-4 border-b border-slate-100">
                <div className="field !m-0">
                  <label htmlFor="policyId" className="text-xs font-semibold text-slate-600">{t('policyId')}</label>
                  <input id="policyId" name="policyId" required />
                </div>
                <div className="field !m-0">
                  <label htmlFor="percentageRate" className="text-xs font-semibold text-slate-600">{t('percentageRate')}</label>
                  <input id="percentageRate" name="percentageRate" defaultValue="3.00" />
                </div>
                <div className="field !m-0">
                  <label htmlFor="overrideReason" className="text-xs font-semibold text-slate-600">{t('overrideReason')}</label>
                  <input id="overrideReason" name="reason" required />
                </div>
                <button type="submit" className="primary sm:col-span-3">{t('requestOverride')}</button>
              </form>

              {overrides.status !== 'ok' || overrides.rows.length === 0 ? (
                <p className="text-xs text-slate-500 m-0">{t('emptyOverrides')}</p>
              ) : (
                <div className="space-y-2.5">
                  {overrides.rows.map((row) => (
                    <div key={row.id} className="rounded-xl border border-slate-200/75 bg-slate-50/50 p-3 text-xs">
                      <div className="flex items-center gap-2">
                        <StatusPill label={humanizeCode(row.status)} />
                        <span className="font-semibold text-slate-800">
                          {humanizeCode(row.kind)} · {row.percentageRate ? `${row.percentageRate}%` : row.fixedAmount}
                        </span>
                      </div>
                      <p className="mt-1 mb-0 text-slate-600">{row.reason}</p>
                      {row.status === 'pending' ? (
                        <form action={decideCommissionOverrideAction} className="mt-2.5 flex items-center gap-2">
                          <input type="hidden" name="overrideId" value={row.id} />
                          <button type="submit" name="decision" value="approved" className="button primary !py-1 !px-2.5 !text-xs !rounded-lg">
                            {t('approveOverride')}
                          </button>
                          <button type="submit" name="decision" value="rejected" className="button ghost !py-1 !px-2.5 !text-xs !rounded-lg">
                            {t('rejectOverride')}
                          </button>
                        </form>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </ExecutiveCard>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
            {canManageUnlockPolicy ? (
              <ExecutiveCard
                title={t('unlockPolicyTitle')}
                subtitle="Define which deal milestones must be met before direct buyer-provider chat unlocks."
                icon={<LockOpenIcon className="h-5 w-5" />}
              >
                <form action={upsertChatUnlockPolicyAction} className="space-y-3">
                  <div className="field !m-0">
                    <label htmlFor="unlockName" className="text-xs font-semibold text-slate-600">{t('policyName')}</label>
                    <input id="unlockName" name="name" required defaultValue={t('unlockPolicyDefaultName')} />
                  </div>
                  <input type="hidden" name="version" value="cfm-unlock-v1" />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-700">
                    <label className="flex items-center gap-2 rounded-lg border border-slate-200/75 px-3 py-2 bg-slate-50/40">
                      <input type="checkbox" name="requireProviderSelected" value="1" defaultChecked />
                      <span>{t('unlockRequireProvider')}</span>
                    </label>
                    <label className="flex items-center gap-2 rounded-lg border border-slate-200/75 px-3 py-2 bg-slate-50/40">
                      <input type="checkbox" name="requireAgreementRecorded" value="1" defaultChecked />
                      <span>{t('unlockRequireAgreement')}</span>
                    </label>
                    <label className="flex items-center gap-2 rounded-lg border border-slate-200/75 px-3 py-2 bg-slate-50/40">
                      <input type="checkbox" name="requireOpsApproval" value="1" defaultChecked />
                      <span>{t('unlockRequireOps')}</span>
                    </label>
                    <label className="flex items-center gap-2 rounded-lg border border-slate-200/75 px-3 py-2 bg-slate-50/40">
                      <input type="checkbox" name="requireProposalAccepted" value="1" />
                      <span>{t('unlockRequireProposal')}</span>
                    </label>
                    <label className="flex items-center gap-2 rounded-lg border border-slate-200/75 px-3 py-2 bg-slate-50/40">
                      <input type="checkbox" name="requireInitialPayment" value="1" />
                      <span>{t('unlockRequirePayment')}</span>
                    </label>
                    <label className="flex items-center gap-2 rounded-lg border border-slate-200/75 px-3 py-2 bg-slate-50/40">
                      <input type="checkbox" name="allowShortlistClarification" value="1" defaultChecked />
                      <span>{t('unlockAllowShortlist')}</span>
                    </label>
                    <label className="flex items-center gap-2 rounded-lg border border-slate-200/75 px-3 py-2 bg-slate-50/40 sm:col-span-2">
                      <input type="checkbox" name="completedReadOnly" value="1" defaultChecked />
                      <span>{t('unlockCompletedReadOnly')}</span>
                    </label>
                  </div>
                  <button type="submit" className="primary w-full">{t('saveUnlockPolicy')}</button>
                </form>
                {unlockPolicies.status === 'ok' && unlockPolicies.rows.length > 0 ? (
                  <div className="mt-4 pt-4 border-t border-slate-100 space-y-1.5">
                    {unlockPolicies.rows.map((policy) => {
                      const unlockName =
                        policy.name === 'Default CFM unlock policy'
                          ? t('policyNameDefaultUnlock')
                          : policy.name;
                      return (
                        <div key={policy.id} className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-800">
                            {unlockName} · <span className="text-slate-400">{humanizeCode(policy.version)}</span>
                          </span>
                          <StatusPill
                            label={policy.active ? t('statusActive') : t('statusInactive')}
                            tone={policy.active ? 'emerald' : 'slate'}
                          />
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </ExecutiveCard>
            ) : null}

            <ExecutiveCard
              title="Legacy Pre-Gate Submissions"
              subtitle="Projects submitted before the buyer service-fee gate. Reviewed manually and not charged retroactively."
              badge={legacyUnpaid.status === 'ok' ? legacyUnpaid.rows.length : 0}
              icon={<ExclamationTriangleIcon className="h-5 w-5" />}
              flush
            >
              {legacyUnpaid.status === 'ok' && legacyUnpaid.rows.length > 0 ? (
                <div className="divide-y divide-slate-100">
                  {legacyUnpaid.rows.map((row) => (
                    <div key={row.id} className="flex items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50/50 transition">
                      <div>
                        <Link href={`/ops?projectId=${row.id}`} className="text-sm font-bold text-[#18442e] hover:underline">
                          {row.name}
                        </Link>
                        <div className="text-xs text-slate-500 mt-0.5">
                          Budget: {row.budget || '—'}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <StatusPill label={humanizeCode(row.status)} />
                        <StatusPill label={humanizeCode(row.buyerServiceFeeStatus)} tone="amber" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <ExecutiveEmpty title="No legacy unpaid ops submissions." />
              )}
            </ExecutiveCard>
          </div>
        </div>
      ) : null}
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/finance');
