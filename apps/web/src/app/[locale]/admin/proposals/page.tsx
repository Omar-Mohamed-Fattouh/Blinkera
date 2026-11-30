import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listProposalsForOps } from '@blinkera/database/proposals';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { Link } from '@/i18n/navigation';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { readVerifiedAccount } from '@/lib/server/organization-session';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function AdminProposalsPage({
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
      <AuthShell area="ops" title={t('proposalsTitle')} lede={t('staffRequired')}>
        <p className="error" role="alert">{t('verifyEmailFirst')}</p>
      </AuthShell>
    );
  }

  let forbidden = false;
  let unavailable = false;
  let rows: Array<{
    id: string;
    status: string;
    currentVersion: number;
    opportunityId: string;
    opportunityTitle: string;
    providerName: string;
  }> = [];

  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    const result = await listProposalsForOps(database, { userId: access.userId, limit: 50 });
    if (result.status === 'forbidden') {
      forbidden = true;
    } else {
      rows = result.rows;
    }
  } catch (error) {
    logServerError('admin.proposals_list_failed', 'admin', error);
    unavailable = true;
  }

  if (forbidden) {
    return (
      <AuthShell area="ops" title={t('proposalsTitle')} lede={t('platformMembership')}>
        <p className="notice">{t('notLinked')}</p>
      </AuthShell>
    );
  }

  return (
    <AuthShell area="ops" title={t('proposalsTitle')} lede={t('proposalsLede')}>
      <FormMessage error={query.error} notice={query.notice} />
      {unavailable ? <p className="error" role="alert">{t('listUnavailable')}</p> : null}
      {rows.length === 0 ? (
        <p className="notice">{t('proposalsEmpty')}</p>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>{t('project')}</th>
                <th>{t('provider')}</th>
                <th>{t('status')}</th>
                <th>{t('version')}</th>
                <th>{t('actions')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    <Link href={`/admin/opportunities/${row.opportunityId}`} className="font-semibold no-underline">
                      {row.opportunityTitle}
                    </Link>
                  </td>
                  <td>{row.providerName}</td>
                  <td><span className="badge">{row.status}</span></td>
                  <td>v{row.currentVersion}</td>
                  <td>
                    <Link href={`/admin/proposals/${row.id}`} className="text-link">
                      {t('reviewProposal')}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-6"><Link href="/admin" className="text-link">{t('backOps')}</Link></p>
    </AuthShell>
  );
}
