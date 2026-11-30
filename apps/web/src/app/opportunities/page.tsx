import { redirect } from 'next/navigation';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listMatchedOpportunitiesForProvider } from '@blinkera/database/opportunities';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { readActiveOrganization } from '@/lib/server/organization-session';
import { logServerError } from '@/lib/server/logger';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function ProviderOpportunitiesPage({
  searchParams
}: {
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const params = await searchParams;
  const access = await readActiveOrganization();
  if (access.status === 'anonymous') {
    redirect('/login');
  }
  if (access.status !== 'ready') {
    return <WorkspaceNotice title="Opportunities" status={access.status} />;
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
    <AuthShell area="provider"
      title="Opportunities"
      lede="Only published opportunities matched to the active organization appear here. This is not an open marketplace browse."
    >
      <FormMessage error={params.error} notice={params.notice} />
      {unavailable ? <p className="error" role="alert">Opportunities could not be loaded.</p> : null}
      {forbidden ? (
        <p className="error" role="alert">You do not have permission to view opportunities for this organization.</p>
      ) : null}
      {!forbidden && rows.length === 0 ? (
        <p className="notice">No matched published opportunities for this organization yet.</p>
      ) : null}
      {rows.length > 0 ? (
        <ul className="summary-list">
          {rows.map((row) => (
            <li key={row.id}>
              <a href={`/opportunities/${row.id}`}><strong>{row.title}</strong></a>
              <span className="muted"> · {row.matchStatus}{row.categorySlug ? ` · ${row.categorySlug}` : ''}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </AuthShell>
  );
}
