import { pageMetadata } from '@/lib/seo';
import {
  ArrowLeftIcon,
  CalculatorIcon,
  ClockIcon,
  PlusCircleIcon
} from '@heroicons/react/24/outline';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { getCommissionPolicyDetailForOps } from '@blinkera/database/commerce';
import { DEMO_PROGRESSIVE_EGP_TIERS, type CommissionTier } from '@blinkera/domain/commerce';
import { resolvePlatformStaffNavMode } from '@blinkera/domain/authorization';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import {
  ExecutiveCard,
  ExecutiveEmpty,
  ExecutiveHero,
  StatusPill
} from '@/components/executive/ExecutiveUi';
import { Link } from '@/i18n/navigation';
import { formatHumanDateTime, formatMoneyBand, humanizeCode, shortReference } from '@/lib/format-human';
import { createCommissionPolicyVersionAction } from '@/lib/server/cfm-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { requirePlatformFinanceWorkspace } from '@/lib/server/workspace-guard';

export const dynamic = 'force-dynamic';

function parseTiersJson(raw: string): CommissionTier[] {
  try {
    const parsed = JSON.parse(raw) as CommissionTier[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default async function FinancePolicyDetailPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string; policyId: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale, policyId } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Cfm');
  const query = await searchParams;
  const access = await requirePlatformFinanceWorkspace(`/finance/policies/${policyId}`);
  const staffMode = resolvePlatformStaffNavMode(access.role);
  const identity = await readDashboardIdentity();
  if (!identity) {
    throw new Error('No identity');
  }

  const detail = await getCommissionPolicyDetailForOps(
    getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
    { userId: access.userId, policyId }
  );
  if (detail.status !== 'ok') {
    await redirectLocalized('/finance?tab=policies');
    throw new Error('Policy unavailable');
  }

  const isProgressive =
    detail.policy.kind === 'PROGRESSIVE_TIERS' ||
    detail.versions.some((row) => row.kind === 'PROGRESSIVE_TIERS');

  const latestTiers =
    detail.policy.kind === 'PROGRESSIVE_TIERS' && detail.versions[0]
      ? parseTiersJson(detail.versions[0].tiersJson)
      : DEMO_PROGRESSIVE_EGP_TIERS;
  const defaultTiersText = JSON.stringify(latestTiers, null, 2);

  return (
    <DashboardShell
      area="ops"
      staffMode={staffMode}
      title={`${t('policyDetailTitle')}: ${detail.policy.name}`}
      lede={t('policyDetailLede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
      hero={false}
      pageHead={false}
    >
      <FormMessage error={query.error} notice={query.notice} />

      <ExecutiveHero
        eyebrow={`${humanizeCode(detail.policy.kind)} · ${humanizeCode(detail.policy.party)}`}
        title={detail.policy.name}
        subtitle={t('policyDetailLede')}
        meta={
          <>
            <span className="inline-flex items-center rounded-full bg-white/15 px-3 py-0.5 text-xs font-semibold text-white">
              {detail.policy.currency}
            </span>
            <span className="inline-flex items-center rounded-full bg-white/10 px-3 py-0.5 text-xs font-mono text-emerald-100">
              {shortReference(detail.policy.id)}
            </span>
            <span className="inline-flex items-center rounded-full bg-white/10 px-3 py-0.5 text-xs text-emerald-100">
              {detail.versions.length} {detail.versions.length === 1 ? 'version' : 'versions'}
            </span>
          </>
        }
        actions={
          <Link
            href="/finance?tab=policies"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/12 border border-white/20 px-4 py-2 text-[13px] font-semibold text-white no-underline hover:bg-white/20 transition"
          >
            <ArrowLeftIcon className="h-4 w-4" />
            <span>{t('financeTitle')}</span>
          </Link>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className={isProgressive ? 'xl:col-span-7 space-y-5' : 'xl:col-span-12 space-y-5'}>
          <ExecutiveCard
            title={t('versionsTitle')}
            subtitle="Every saved schedule is preserved permanently for auditability."
            badge={detail.versions.length}
            icon={<ClockIcon className="h-5 w-5" />}
            flush
          >
            {detail.versions.length === 0 ? (
              <ExecutiveEmpty title={t('emptyVersions')} />
            ) : (
              <div className="divide-y divide-slate-100">
                {detail.versions.map((version, vIndex) => {
                  const tiers = parseTiersJson(version.tiersJson);
                  return (
                    <div key={version.id} className="p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center rounded-lg bg-[#18442e] px-2.5 py-0.5 text-xs font-bold text-white tabular-nums">
                            Version {version.versionNumber}
                          </span>
                          {vIndex === 0 ? <StatusPill label="Latest" tone="emerald" /> : null}
                          <span className="text-xs font-medium text-slate-500">
                            {humanizeCode(version.kind)} · {version.currency}
                          </span>
                        </div>
                        <span className="text-xs text-slate-400">
                          {formatHumanDateTime(version.createdAt, locale)}
                        </span>
                      </div>

                      {version.notes ? (
                        <p className="mt-0 mb-3 text-xs text-slate-600 bg-slate-50 rounded-xl px-3.5 py-2 border border-slate-200/75">
                          {version.notes}
                        </p>
                      ) : null}

                      {tiers.length > 0 ? (
                        <div className="overflow-x-auto rounded-xl border border-slate-200/80">
                          <table className="w-full text-xs">
                            <thead className="bg-slate-50 border-b border-slate-200/80 text-[11px] uppercase tracking-wider text-slate-500">
                              <tr>
                                <th className="py-2.5 px-4 text-start font-semibold">{t('tierUpTo')}</th>
                                <th className="py-2.5 px-4 text-end font-semibold">{t('tierRate')}</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 bg-white">
                              {tiers.map((tier, index) => {
                                const prevLimit = index === 0 ? '0' : tiers[index - 1]?.upToAmount ?? '0';
                                return (
                                  <tr key={`${version.id}-${index}`} className="hover:bg-slate-50/50 transition">
                                    <td className="py-2.5 px-4 font-medium text-slate-800 tabular-nums">
                                      {formatMoneyBand(prevLimit, version.currency)} –{' '}
                                      {tier.upToAmount ? formatMoneyBand(tier.upToAmount, version.currency) : 'Above'}
                                    </td>
                                    <td className="py-2.5 px-4 text-end font-bold text-[#18442e] tabular-nums">
                                      {tier.ratePercent}%
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200/75 px-4 py-2 text-sm font-bold text-[#18442e] tabular-nums">
                          <CalculatorIcon className="h-4 w-4" />
                          <span>
                            {version.percentageRate
                              ? `${version.percentageRate}%`
                              : version.fixedAmount
                                ? formatMoneyBand(version.fixedAmount, version.currency)
                                : '—'}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </ExecutiveCard>
        </div>

        {isProgressive ? (
          <ExecutiveCard
            title={t('newVersionTitle')}
            subtitle={t('tiersFormatHint')}
            icon={<PlusCircleIcon className="h-5 w-5" />}
            className="xl:col-span-5"
          >
            <form action={createCommissionPolicyVersionAction} className="space-y-3.5">
              <input type="hidden" name="policyId" value={detail.policy.id} />
              <div className="field !m-0">
                <label htmlFor="currency" className="text-xs font-semibold text-slate-600">
                  {t('currency')}
                </label>
                <input
                  id="currency"
                  name="currency"
                  defaultValue={detail.policy.currency}
                  required
                  maxLength={3}
                />
              </div>
              <div className="field !m-0">
                <label htmlFor="tiers" className="text-xs font-semibold text-slate-600">
                  {t('tiersSchedule')}
                </label>
                <textarea
                  id="tiers"
                  name="tiers"
                  rows={10}
                  className="font-mono !text-xs"
                  required
                  defaultValue={defaultTiersText}
                />
              </div>
              <div className="field !m-0">
                <label htmlFor="notes" className="text-xs font-semibold text-slate-600">
                  {t('notes')}
                </label>
                <input
                  id="notes"
                  name="notes"
                  maxLength={1000}
                  placeholder="Optional note explaining why this version was published..."
                />
              </div>
              <button type="submit" className="primary w-full">
                {t('savePolicyVersion')}
              </button>
            </form>
          </ExecutiveCard>
        ) : null}
      </div>
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/finance/policies/[policyId]');
