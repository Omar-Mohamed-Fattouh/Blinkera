import { redirect } from 'next/navigation';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { readActiveOrganization } from '@/lib/server/organization-session';
import { createProjectAction } from '@/lib/server/workspace-actions';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function NewProjectPage({
  searchParams
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const access = await readActiveOrganization();
  if (access.status === 'anonymous') {
    redirect('/login');
  }
  if (access.status !== 'ready') {
    return <WorkspaceNotice title="New project" status={access.status} />;
  }

  return (
    <AuthShell area="customer"
      title="New project"
      lede="This creates a private draft for the active organization. It is not sent to providers."
    >
      <FormMessage error={params.error} />
      <form action={createProjectAction}>
        <div className="field">
          <label htmlFor="project-name">Project name</label>
          <input id="project-name" name="name" required minLength={2} maxLength={120} />
        </div>
        <div className="field">
          <label htmlFor="project-objective">Objective</label>
          <textarea id="project-objective" name="objective" required minLength={12} maxLength={500} rows={4} />
        </div>
        <div className="field">
          <label htmlFor="project-budget">Budget <span className="muted">(optional)</span></label>
          <input id="project-budget" name="budget" maxLength={80} />
        </div>
        <div className="field">
          <label htmlFor="project-deadline">Deadline <span className="muted">(optional)</span></label>
          <input id="project-deadline" name="deadline" maxLength={80} />
        </div>
        <div className="actions">
          <button className="primary" type="submit">Save project draft</button>
        </div>
      </form>
    </AuthShell>
  );
}
