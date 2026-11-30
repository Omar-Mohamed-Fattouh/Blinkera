import { redirect } from 'next/navigation';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import {
  listOpportunitiesForOps,
  listProjectsWithoutOpportunity
} from '@blinkera/database/opportunities';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { prepareOpportunityAction } from '@/lib/server/admin-actions';
import { readVerifiedAccount } from '@/lib/server/organization-session';
import { logServerError } from '@/lib/server/logger';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function AdminPage({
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
      <AuthShell area="ops" title="Administration" lede="A verified Blinkera staff account is required.">
        <p className="error" role="alert">Complete email verification before opening administration.</p>
      </AuthShell>
    );
  }

  let forbidden = false;
  let unavailable = false;
  let readyProjects: Array<{
    id: string;
    name: string;
    organizationName: string;
    objective: string;
  }> = [];
  let recentOpportunities: Array<{
    id: string;
    title: string;
    status: string;
    customerOrganizationName: string;
  }> = [];

  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    const [projectsResult, opportunitiesResult] = await Promise.all([
      listProjectsWithoutOpportunity(database, { userId: access.userId, limit: 50 }),
      listOpportunitiesForOps(database, { userId: access.userId, limit: 20 })
    ]);
    if (projectsResult.status === 'forbidden' || opportunitiesResult.status === 'forbidden') {
      forbidden = true;
    } else {
      if (projectsResult.status === 'ok') {
        readyProjects = projectsResult.rows;
      }
      if (opportunitiesResult.status === 'ok') {
        recentOpportunities = opportunitiesResult.rows;
      }
    }
  } catch (error) {
    logServerError('admin.overview_failed', 'admin', error);
    unavailable = true;
  }

  if (forbidden) {
    return (
      <AuthShell area="ops"
        title="Administration"
        lede="Only members of a platform organization can operate marketplace opportunities."
      >
        <p className="notice">Your account is not linked to a Blinkera platform organization.</p>
        <p><a href="/account">Back to account</a></p>
      </AuthShell>
    );
  }

  return (
    <AuthShell area="ops"
      title="Administration"
      lede="Prepare and publish opportunities from customer-approved projects. Publishing runs deterministic provider matching. It does not award work."
    >
      <FormMessage error={params.error} notice={params.notice} />
      {unavailable ? <p className="error" role="alert">Administration data could not be loaded.</p> : null}

      <h2>Approved projects without an opportunity</h2>
      {readyProjects.length === 0 ? (
        <p className="notice">No approved projects are waiting for opportunity preparation.</p>
      ) : (
        <ul className="summary-list">
          {readyProjects.map((project) => (
            <li key={project.id}>
              <strong>{project.name}</strong>
              <span className="muted"> · {project.organizationName}</span>
              <div>{project.objective}</div>
              <form action={prepareOpportunityAction}>
                <input type="hidden" name="projectId" value={project.id} />
                <div className="actions">
                  <button className="primary" type="submit">Prepare opportunity draft</button>
                </div>
              </form>
            </li>
          ))}
        </ul>
      )}

      <h2>Recent opportunities</h2>
      {recentOpportunities.length === 0 ? (
        <p className="notice">No opportunities yet.</p>
      ) : (
        <ul className="summary-list">
          {recentOpportunities.map((opportunity) => (
            <li key={opportunity.id}>
              <a href={`/admin/opportunities/${opportunity.id}`}><strong>{opportunity.title}</strong></a>
              <span className="muted"> · {opportunity.status} · {opportunity.customerOrganizationName}</span>
            </li>
          ))}
        </ul>
      )}
      <p>
        <a href="/admin/opportunities">All opportunities</a>
        {' · '}
        <a href="/admin/proposals">All proposals</a>
      </p>
    </AuthShell>
  );
}
