import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listProjects } from '@blinkera/database/projects';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { Link } from '@/i18n/navigation';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { readActiveOrganization } from '@/lib/server/organization-session';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function ProjectsPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Projects');
  const query = await searchParams;
  const access = await readActiveOrganization();
  if (access.status === 'anonymous') {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }
  if (access.status !== 'ready') {
    return <WorkspaceNotice title={t('title')} status={access.status} />;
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
    <AuthShell area="customer" title={t('title')} lede={t('lede')}>
      <FormMessage error={query.error} notice={query.notice} />
      {unavailable ? <p className="error" role="alert">{t('listUnavailable')}</p> : null}
      {projects.length === 0 ? (
        <p className="notice">{t('empty')}</p>
      ) : (
        <ul className="summary-list">
          {projects.map((project) => (
            <li key={project.id}>
              <Link href={`/projects/${project.id}`}><strong>{project.name}</strong></Link>
              <span className="muted"> · {project.status}</span>
              <div>{project.objective}</div>
            </li>
          ))}
        </ul>
      )}
      <p><Link href="/projects/new">{t('createLink')}</Link></p>
    </AuthShell>
  );
}
