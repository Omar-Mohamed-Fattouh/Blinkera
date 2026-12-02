import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listCommissionPoliciesForOps } from '@blinkera/database/commerce';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { Link } from '@/i18n/navigation';
import { createCommissionPolicyAction } from '@/lib/server/admin-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { requirePlatformWorkspace } from '@/lib/server/workspace-guard';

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
    >
      <FormMessage error={query.error} notice={query.notice} />
      <p className="notice">{t('commerceHonesty')}</p>
      <p className="notice">{t('commerceRevenueModel')}</p>
      {unavailable ? <p className="error" role="alert">{t('listUnavailable')}</p> : null}

      <section className="dash-metrics" aria-label={t('commercePolicies')}>
        <article className="dash-metric-card">
          <p className="dash-metric-label">{t('commercePartyProvider')}</p>
          <p className="dash-metric-value">{providerPolicies.length}</p>
          <p className="dash-metric-hint">{t('commercePartyProviderHint')}</p>
        </article>
        <article className="dash-metric-card">
          <p className="dash-metric-label">{t('commercePartyCustomer')}</p>
          <p className="dash-metric-value">{customerPolicies.length}</p>
          <p className="dash-metric-hint">{t('commercePartyCustomerHint')}</p>
        </article>
      </section>

      <section className="dash-section">
        <div className="dash-section-head">
          <h2>{t('commercePolicies')}</h2>
          <p>{t('commercePoliciesCopy')}</p>
        </div>
        {rows.length === 0 ? (
          <p className="notice">{t('commerceEmpty')}</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t('commerceName')}</th>
                  <th>{t('commerceParty')}</th>
                  <th>{t('commerceKind')}</th>
                  <th>{t('commerceRate')}</th>
                  <th>{t('category')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td>{row.name}</td>
                    <td>{row.party === 'customer' ? t('commercePartyCustomer') : t('commercePartyProvider')}</td>
                    <td>{row.kind}</td>
                    <td>
                      {row.kind === 'percentage'
                        ? `${row.percentageRate}% ${row.currency}`
                        : `${row.currency} ${row.fixedAmount}`}
                    </td>
                    <td>{row.categorySlug ?? t('notSet')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="dash-section">
        <div className="dash-section-head">
          <h2>{t('commerceCreate')}</h2>
          <p>{t('commerceCreateCopy')}</p>
        </div>
        <form action={createCommissionPolicyAction} className="ops-req-form">
          <label>
            <span>{t('commerceName')}</span>
            <input name="name" required minLength={3} maxLength={120} />
          </label>
          <label>
            <span>{t('commerceParty')}</span>
            <select name="party" defaultValue="provider">
              <option value="provider">{t('commercePartyProvider')}</option>
              <option value="customer">{t('commercePartyCustomer')}</option>
            </select>
          </label>
          <label>
            <span>{t('commerceKind')}</span>
            <select name="kind" defaultValue="percentage">
              <option value="percentage">{t('commerceKindPercentage')}</option>
              <option value="fixed">{t('commerceKindFixed')}</option>
            </select>
          </label>
          <label>
            <span>{t('commercePercentage')}</span>
            <input name="percentageRate" placeholder="5.00" />
          </label>
          <label>
            <span>{t('commerceFixed')}</span>
            <input name="fixedAmount" placeholder="1000.00" />
          </label>
          <label>
            <span>{t('commerceCurrency')}</span>
            <input name="currency" defaultValue="EGP" required minLength={3} maxLength={3} />
          </label>
          <label>
            <span>{t('category')}</span>
            <input name="categorySlug" placeholder={t('commerceCategoryPlaceholder')} />
          </label>
          <button className="primary" type="submit">{t('commerceSave')}</button>
        </form>
      </section>

      <div className="dash-action-buttons">
        <Link className="button ghost" href="/admin">{t('backOps')}</Link>
      </div>
    </DashboardShell>
  );
}
