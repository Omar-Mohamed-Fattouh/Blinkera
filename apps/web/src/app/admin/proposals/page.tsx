import Link from 'next/link';
import { redirect } from 'next/navigation';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listProposalsForOps } from '@blinkera/database/proposals';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { readVerifiedAccount } from '@/lib/server/organization-session';
import { logServerError } from '@/lib/server/logger';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function AdminProposalsPage({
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
      <AuthShell area="ops" title="Proposals" lede="A verified Blinkera staff account is required.">
        <p className="error" role="alert">Complete email verification first.</p>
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
      <AuthShell area="ops" title="Proposals" lede="Platform membership is required.">
        <p className="notice">Your account is not linked to a Blinkera platform organization.</p>
      </AuthShell>
    );
  }

  return (
    <AuthShell area="ops"
      title="Proposals"
      lede="Submitted proposals wait for Blinkera review. Listing here does not award work or disclose recommendations to customers."
    >
      <FormMessage error={params.error} notice={params.notice} />
      {unavailable ? <p className="error" role="alert">Proposals could not be loaded.</p> : null}
      {rows.length === 0 ? (
        <p className="notice">No proposals yet.</p>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Opportunity</th>
                <th>Provider</th>
                <th>Status</th>
                <th>Version</th>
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
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-6"><Link href="/admin" className="text-link">Back to administration</Link></p>
    </AuthShell>
  );
}
