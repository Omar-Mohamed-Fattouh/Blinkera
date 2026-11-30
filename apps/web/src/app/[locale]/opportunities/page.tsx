import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listMatchedOpportunitiesForProvider } from '@blinkera/database/opportunities';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { Link } from '@/i18n/navigation';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { readActiveOrganization } from '@/lib/server/organization-session';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function ProviderOpportunitiesPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Opportunities');
  const query = await searchParams;
  const access = await readActiveOrganization();
  if (access.status === 'anonymous') {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }
  if (access.status !== 'ready') {
    return <WorkspaceNotice title={t('title')} status={access.status} />;
  }

  let unavailable = false;
  let forbidden = false;
  let rows: Array<{
    id: string;
    title: string;
    categorySlug: string | null;
    matchStatus: string;
    publishedAt: Date | null;
  }> = [];

  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    const result = await listMatchedOpportunitiesForProvider(database, {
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
    logServerError('opportunity.provider_list_failed', 'opportunities', error);
    unavailable = true;
  }

  return (
    <AuthShell area="provider" title={t('title')} lede={t('lede')}>
      <FormMessage error={query.error} notice={query.notice} />
      {unavailable ? <p className="error" role="alert">{t('listUnavailable')}</p> : null}
      {forbidden ? <p className="error" role="alert">{t('listForbidden')}</p> : null}
      {!forbidden && rows.length === 0 ? <p className="notice">{t('empty')}</p> : null}
      {rows.length > 0 ? (
        <ul className="summary-list">
          {rows.map((row) => (
            <li key={row.id}>
              <Link href={`/opportunities/${row.id}`}><strong>{row.title}</strong></Link>
              <span className="muted"> · {row.matchStatus}{row.categorySlug ? ` · ${row.categorySlug}` : ''}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </AuthShell>
  );
}
