import { redirect } from 'next/navigation';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listOpportunitiesForOps } from '@blinkera/database/opportunities';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { readVerifiedAccount } from '@/lib/server/organization-session';
import { logServerError } from '@/lib/server/logger';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function AdminOpportunitiesPage({
  searchParams
}: {
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const params = await searchParams;
  const access = await readVerifiedAccount();
  if (access.status === 'anonymous') {
    redirect('/login');
  }
  if (access.status !== 'ready') {
    return (
      <AuthShell area="ops" title="Opportunities" lede="A verified staff account is required.">
        <p className="error" role="alert">Complete email verification first.</p>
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
      <AuthShell area="ops" title="Opportunities" lede="Platform membership is required.">
        <p className="notice">Your account cannot list opportunities.</p>
        <p><a href="/admin">Back</a></p>
      </AuthShell>
    );
  }

  return (
    <AuthShell area="ops"
      title="Opportunities"
      lede="Internal opportunity records. Drafts are unpublished. Published records show only the public brief to matched providers."
    >
      <FormMessage error={params.error} notice={params.notice} />
      {unavailable ? <p className="error" role="alert">Opportunities could not be loaded.</p> : null}
      {rows.length === 0 ? (
        <p className="notice">No opportunities yet. Prepare one from an approved project.</p>
      ) : (
        <ul className="summary-list">
          {rows.map((row) => (
            <li key={row.id}>
              <a href={`/admin/opportunities/${row.id}`}><strong>{row.title}</strong></a>
              <span className="muted"> · {row.status}</span>
              <div className="muted">{row.projectName} · {row.customerOrganizationName}{row.categorySlug ? ` · ${row.categorySlug}` : ''}</div>
            </li>
          ))}
        </ul>
      )}
      <p><a href="/admin">Back to administration</a></p>
    </AuthShell>
  );
}
