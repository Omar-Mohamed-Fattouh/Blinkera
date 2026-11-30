import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listProviderProposals } from '@blinkera/database/proposals';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { Link } from '@/i18n/navigation';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { readActiveOrganization } from '@/lib/server/organization-session';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function ProposalsPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Proposals');
  const query = await searchParams;
  const access = await readActiveOrganization();
  if (access.status === 'anonymous') {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }
  if (access.status !== 'ready') {
    return <WorkspaceNotice title={t('title')} status={access.status} />;
  }

  let forbidden = false;
  let unavailable = false;
  let rows: Array<{
    id: string;
    status: string;
    currentVersion: number;
    opportunityTitle: string;
    opportunityId: string;
  }> = [];

  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    const result = await listProviderProposals(database, {
      userId: access.userId,
      organizationId: access.organizationId,
      limit: 50
    });
    if (result.status === 'forbidden') {
      forbidden = true;
    } else {
      rows = result.rows;
    }
  } catch (error) {
    logServerError('proposal.list_failed', 'proposals', error);
    unavailable = true;
  }

  return (
    <AuthShell area="provider" title={t('title')} lede={t('lede')}>
      <FormMessage error={query.error} notice={query.notice} />
      {unavailable ? <p className="error" role="alert">{t('listUnavailable')}</p> : null}
      {forbidden ? <p className="error" role="alert">{t('listForbidden')}</p> : null}
      {!forbidden && rows.length === 0 ? <p className="notice">{t('empty')}</p> : null}
      {rows.length > 0 ? (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>{t('opportunity')}</th>
                <th>{t('status')}</th>
                <th>{t('version')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    <Link href={`/proposals/${row.id}`} className="font-semibold no-underline">
                      {row.opportunityTitle}
                    </Link>
                  </td>
                  <td><span className="badge">{row.status}</span></td>
                  <td>v{row.currentVersion}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <p className="mt-6"><Link href="/opportunities" className="text-link">{t('browse')}</Link></p>
    </AuthShell>
  );
}
