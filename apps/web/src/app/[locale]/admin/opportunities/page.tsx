import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listOpportunitiesForOps } from '@blinkera/database/opportunities';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { Link } from '@/i18n/navigation';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { readVerifiedAccount } from '@/lib/server/organization-session';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function AdminOpportunitiesPage({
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
      <AuthShell area="ops" title={t('allOpportunities')} lede={t('staffRequired')}>
        <p className="error" role="alert">{t('verifyEmailFirst')}</p>
      </AuthShell>
    );
  }

  let forbidden = false;
  let unavailable = false;
  let rows: Array<{
    id: string;
    title: string;
    status: string;
    categorySlug: string | null;
    customerOrganizationName: string;
    projectName: string;
  }> = [];

  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    const result = await listOpportunitiesForOps(database, {
      userId: access.userId,
      limit: 100
    });
    if (result.status === 'forbidden') {
      forbidden = true;
    } else {
      rows = result.rows;
    }
  } catch (error) {
    logServerError('admin.opportunities_list_failed', 'admin', error);
    unavailable = true;
  }

  if (forbidden) {
    return (
      <AuthShell area="ops" title={t('allOpportunities')} lede={t('platformMembership')}>
        <p className="notice">{t('cannotList')}</p>
        <p><Link href="/admin">{t('backOps')}</Link></p>
      </AuthShell>
    );
  }

  return (
    <AuthShell area="ops" title={t('allOpportunities')} lede={t('opportunitiesListLede')}>
      <FormMessage error={query.error} notice={query.notice} />
      {unavailable ? <p className="error" role="alert">{t('listUnavailable')}</p> : null}
      {rows.length === 0 ? (
        <p className="notice">{t('opportunitiesEmpty')}</p>
      ) : (
        <ul className="summary-list">
          {rows.map((row) => (
            <li key={row.id}>
              <Link href={`/admin/opportunities/${row.id}`}><strong>{row.title}</strong></Link>
              <span className="muted"> · {row.status}</span>
              <div className="muted">{row.projectName} · {row.customerOrganizationName}{row.categorySlug ? ` · ${row.categorySlug}` : ''}</div>
            </li>
          ))}
        </ul>
      )}
      <p><Link href="/admin">{t('backOps')}</Link></p>
    </AuthShell>
  );
}
