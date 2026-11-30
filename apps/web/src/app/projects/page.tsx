import { redirect } from 'next/navigation';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listProjects } from '@blinkera/database/projects';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { readActiveOrganization } from '@/lib/server/organization-session';
import { logServerError } from '@/lib/server/logger';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function ProjectsPage({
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
    return <WorkspaceNotice title="Projects" status={access.status} />;
  }

  let projects: Array<{ id: string; name: string; objective: string; status: string }> = [];
  let unavailable = false;
  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    const result = await listProjects(database, {
      userId: access.userId,
      organizationId: access.organizationId,
      limit: 50
    });
    if (result.status === 'ok') {
      projects = result.rows;
    } else {
      unavailable = true;
    }
  } catch (error) {
    logServerError('project.list_failed', 'projects', error);
    unavailable = true;
  }

  return (
    <AuthShell area="customer"
      title="Projects"
      lede="Projects stay inside the active organization. Saving one does not publish it to providers."
    >
      <FormMessage error={params.error} notice={params.notice} />
      {unavailable ? <p className="error" role="alert">Projects could not be loaded.</p> : null}
      {projects.length === 0 ? (
        <p className="notice">No projects yet. A new project starts as a private draft.</p>
      ) : (
        <ul className="summary-list">
          {projects.map((project) => (
            <li key={project.id}>
              <a href={`/projects/${project.id}`}><strong>{project.name}</strong></a>
              <span className="muted"> · {project.status}</span>
              <div>{project.objective}</div>
            </li>
          ))}
        </ul>
      )}
      <p><a href="/projects/new">Create a project</a></p>
    </AuthShell>
  );
}
