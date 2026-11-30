import Link from 'next/link';
import { redirect } from 'next/navigation';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listProviderProposals } from '@blinkera/database/proposals';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { readActiveOrganization } from '@/lib/server/organization-session';
import { logServerError } from '@/lib/server/logger';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function ProposalsPage({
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
    return <WorkspaceNotice title="Proposals" status={access.status} />;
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
    <AuthShell area="provider"
      title="Proposals"
      lede="Commercial proposals belong to the active provider organization and only apply to matched published opportunities."
    >
      <FormMessage error={params.error} notice={params.notice} />
      {unavailable ? <p className="error" role="alert">Proposals could not be loaded.</p> : null}
      {forbidden ? <p className="error" role="alert">You do not have permission to view proposals.</p> : null}
      {!forbidden && rows.length === 0 ? (
        <p className="notice">No proposals yet. Open a matched opportunity to draft one.</p>
      ) : null}
      {rows.length > 0 ? (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Opportunity</th>
                <th>Status</th>
                <th>Version</th>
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
      <p className="mt-6"><Link href="/opportunities" className="text-link">Browse opportunities</Link></p>
    </AuthShell>
  );
}
