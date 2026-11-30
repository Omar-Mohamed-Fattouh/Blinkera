import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listCommissionPoliciesForOps } from '@blinkera/database/commerce';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { Link } from '@/i18n/navigation';
import { createCommissionPolicyAction } from '@/lib/server/admin-actions';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { readVerifiedAccount } from '@/lib/server/organization-session';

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

  const access = await readVerifiedAccount();
  if (access.status === 'anonymous') {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }
  if (access.status !== 'ready') {
    return (
      <AuthShell area="ops" title={t('commerceTitle')} lede={t('staffRequired')}>
        <p className="error" role="alert">{t('verifyEmailFirst')}</p>
      </AuthShell>
    );
  }

  let forbidden = false;
  let unavailable = false;
  let rows: Array<{
    id: string;
    name: string;
    kind: string;
    percentageRate: string | null;
    fixedAmount: string | null;
    currency: string;
    categorySlug: string | null;
  }> = [];

  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    const result = await listCommissionPoliciesForOps(database, {
      userId: access.userId,
      limit: 50
    });
    if (result.status === 'forbidden') {
      forbidden = true;
    } else {
      rows = result.rows;
    }
  } catch (error) {
    logServerError('admin.commerce_list_failed', 'admin', error);
    unavailable = true;
  }

  if (forbidden) {
    return (
      <AuthShell area="ops" title={t('commerceTitle')} lede={t('platformMembership')}>
        <p className="notice">{t('cannotList')}</p>
      </AuthShell>
    );
  }

  return (
    <AuthShell area="ops" title={t('commerceTitle')} lede={t('commerceLede')} wide>
      <FormMessage error={query.error} notice={query.notice} />
      <p className="notice">{t('commerceHonesty')}</p>
      {unavailable ? <p className="error" role="alert">{t('listUnavailable')}</p> : null}

      <h2>{t('commercePolicies')}</h2>
      {rows.length === 0 ? (
        <p className="notice">{t('commerceEmpty')}</p>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>{t('commerceName')}</th>
                <th>{t('commerceKind')}</th>
                <th>{t('commerceRate')}</th>
                <th>{t('category')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>{row.name}</td>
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

      <h2>{t('commerceCreate')}</h2>
      <form action={createCommissionPolicyAction} className="stack-form">
        <label>
          {t('commerceName')}
          <input name="name" required minLength={3} maxLength={120} />
        </label>
        <label>
          {t('commerceKind')}
          <select name="kind" defaultValue="percentage">
            <option value="percentage">percentage</option>
            <option value="fixed">fixed</option>
          </select>
        </label>
        <label>
          {t('commercePercentage')}
          <input name="percentageRate" placeholder="10.00" />
        </label>
        <label>
          {t('commerceFixed')}
          <input name="fixedAmount" placeholder="1000.00" />
        </label>
        <label>
          {t('commerceCurrency')}
          <input name="currency" defaultValue="EGP" required minLength={3} maxLength={3} />
        </label>
        <label>
          {t('category')}
          <input name="categorySlug" placeholder="packaging-and-printing" />
        </label>
        <div className="actions">
          <button className="primary" type="submit">{t('commerceSave')}</button>
        </div>
      </form>

      <p className="mt-6">
        <Link href="/admin" className="text-link">{t('backOps')}</Link>
      </p>
    </AuthShell>
  );
}
