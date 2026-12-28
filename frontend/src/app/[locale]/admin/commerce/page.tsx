import { pageMetadata } from '@/lib/seo';
import {
  BanknotesIcon,
  BuildingOffice2Icon,
  PlusCircleIcon,
  ShieldCheckIcon,
  UserGroupIcon
} from '@heroicons/react/24/outline';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listCommissionPoliciesForOps } from '@blinkera/database/commerce';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import {
  ExecutiveCard,
  ExecutiveEmpty,
  ExecutiveHero,
  ExecutiveKpiCard,
  StatusPill
} from '@/components/executive/ExecutiveUi';
import { Link } from '@/i18n/navigation';
import { humanizeCode } from '@/lib/format-human';
import { createCommissionPolicyAction } from '@/lib/server/admin-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { requirePlatformWorkspace } from '@/lib/server/workspace-guard';
import { ToastMessage } from '@/components/ToastMessage';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function AdminCommercePage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Admin');
  const query = await searchParams;
  await requirePlatformWorkspace('/admin/commerce');
  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/ops');
    throw new Error('Expected identity.');
  }

  let unavailable = false;
  let rows: Array<{
    id: string;
    name: string;
    kind: string;
    party: string;
    percentageRate: string | null;
    fixedAmount: string | null;
    currency: string;
    categorySlug: string | null;
  }> = [];

  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    const result = await listCommissionPoliciesForOps(database, {
      userId: identity.userId,
      limit: 50
    });
    if (result.status === 'ok') {
      rows = result.rows;
    }
  } catch (error) {
    logServerError('admin.commerce_list_failed', 'admin', error);
    unavailable = true;
  }

  const providerPolicies = rows.filter((row) => row.party !== 'customer');
  const customerPolicies = rows.filter((row) => row.party === 'customer');

  return (
    <DashboardShell
      area="ops"
      title={t('commerceTitle')}
      lede={t('commerceLede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
      hero={false}
      pageHead={false}
    >
      <FormMessage error={query.error} notice={query.notice} />

      <ExecutiveHero
        eyebrow="Commercial Governance"
        title={t('commerceTitle')}
        subtitle={t('commerceLede')}
        actions={
          <Link
            href="/finance"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-[13px] font-semibold text-[#18442e] no-underline shadow-xs hover:bg-emerald-50 transition"
          >
            <BanknotesIcon className="h-4 w-4" />
            <span>Finance workspace</span>
          </Link>
        }
      />

      {unavailable ? (
        <ToastMessage kind="error">
          {t('listUnavailable')}
        </ToastMessage>
      ) : null}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <ExecutiveKpiCard
          label={t('commercePolicies')}
          value={rows.length}
          hint={t('commerceRevenueModel')}
          icon={<ShieldCheckIcon className="h-4.5 w-4.5" />}
          tone="emerald"
        />
        <ExecutiveKpiCard
          label={t('commercePartyProvider')}
          value={providerPolicies.length}
          hint={t('commercePartyProviderHint')}
          icon={<BuildingOffice2Icon className="h-4.5 w-4.5" />}
          tone="indigo"
        />
        <ExecutiveKpiCard
          label={t('commercePartyCustomer')}
          value={customerPolicies.length}
          hint={t('commercePartyCustomerHint')}
          icon={<UserGroupIcon className="h-4.5 w-4.5" />}
          tone="sky"
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <ExecutiveCard
          title={t('commercePolicies')}
          subtitle={t('commercePoliciesCopy')}
          badge={rows.length}
          icon={<BanknotesIcon className="h-5 w-5" />}
          flush
          className="xl:col-span-8"
        >
          {rows.length === 0 ? (
            <ExecutiveEmpty
              icon={<BanknotesIcon className="h-5 w-5" />}
              title={t('commerceEmpty')}
              description={t('commerceHonesty')}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50/80 border-b border-slate-100 text-[11.5px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="py-3 px-5 text-start font-semibold">{t('commerceName')}</th>
                    <th className="py-3 px-4 text-start font-semibold">{t('commerceParty')}</th>
                    <th className="py-3 px-4 text-start font-semibold">{t('commerceKind')}</th>
                    <th className="py-3 px-4 text-start font-semibold">{t('commerceRate')}</th>
                    <th className="py-3 px-5 text-start font-semibold">{t('category')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/60 transition">
                      <td className="py-3.5 px-5 font-semibold text-slate-900">{row.name}</td>
                      <td className="py-3.5 px-4">
                        <StatusPill
                          label={
                            row.party === 'customer'
                              ? t('commercePartyCustomer')
                              : t('commercePartyProvider')
                          }
                          tone={row.party === 'customer' ? 'sky' : 'indigo'}
                        />
                      </td>
                      <td className="py-3.5 px-4 text-slate-600">{humanizeCode(row.kind)}</td>
                      <td className="py-3.5 px-4 font-bold text-[#18442e] tabular-nums">
                        {row.kind === 'percentage'
                          ? `${row.percentageRate}% · ${row.currency}`
                          : row.kind === 'PROGRESSIVE_TIERS'
                            ? `Tiered · ${row.currency}`
                            : `${row.currency} ${row.fixedAmount ?? '—'}`}
                      </td>
                      <td className="py-3.5 px-5 text-slate-500">
                        {row.categorySlug ? humanizeCode(row.categorySlug) : t('notSet')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="border-t border-slate-100 bg-slate-50/50 px-5 py-3 text-xs text-slate-500">
            {t('commerceHonesty')}
          </div>
        </ExecutiveCard>

        <ExecutiveCard
          title={t('commerceCreate')}
          subtitle={t('commerceCreateCopy')}
          icon={<PlusCircleIcon className="h-5 w-5" />}
          className="xl:col-span-4"
        >
          <form action={createCommissionPolicyAction} className="space-y-3.5">
            <div className="field !m-0">
              <label className="text-xs font-semibold text-slate-600">{t('commerceName')}</label>
              <input name="name" type="text" required minLength={3} maxLength={120} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="field !m-0">
                <label className="text-xs font-semibold text-slate-600">{t('commerceParty')}</label>
                <select name="party" defaultValue="provider">
                  <option value="provider">{t('commercePartyProvider')}</option>
                  <option value="customer">{t('commercePartyCustomer')}</option>
                </select>
              </div>
              <div className="field !m-0">
                <label className="text-xs font-semibold text-slate-600">{t('commerceKind')}</label>
                <select name="kind" defaultValue="percentage">
                  <option value="percentage">{t('commerceKindPercentage')}</option>
                  <option value="fixed">{t('commerceKindFixed')}</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="field !m-0">
                <label className="text-xs font-semibold text-slate-600">{t('commercePercentage')}</label>
                <input name="percentageRate" type="text" placeholder="5.00" />
              </div>
              <div className="field !m-0">
                <label className="text-xs font-semibold text-slate-600">{t('commerceFixed')}</label>
                <input name="fixedAmount" type="text" placeholder="1000.00" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="field !m-0">
                <label className="text-xs font-semibold text-slate-600">{t('commerceCurrency')}</label>
                <input name="currency" type="text" defaultValue="EGP" required minLength={3} maxLength={3} />
              </div>
              <div className="field !m-0">
                <label className="text-xs font-semibold text-slate-600">{t('category')}</label>
                <input name="categorySlug" type="text" placeholder={t('commerceCategoryPlaceholder')} />
              </div>
            </div>
            <button className="primary w-full" type="submit">
              {t('commerceSave')}
            </button>
          </form>
        </ExecutiveCard>
      </div>
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/admin/commerce');
