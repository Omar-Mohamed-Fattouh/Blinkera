import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listProjects } from '@blinkera/database/projects';
import { listCustomerRecommendations } from '@blinkera/database/proposals';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { Link } from '@/i18n/navigation';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { readActiveOrganization } from '@/lib/server/organization-session';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function nextActionMessage(
  status: string,
  t: Awaited<ReturnType<typeof getTranslations<'Projects'>>>
): string {
  switch (status) {
    case 'draft':
      return t('nextDraft');
    case 'submitted':
    case 'under_analysis':
      return t('nextSubmitted');
    case 'awaiting_review':
      return t('nextAwaitingReview');
    case 'approved':
      return t('nextApproved');
    case 'active':
      return t('nextActive');
    case 'cancelled':
      return t('nextCancelled');
    default:
      return t('nextDefault');
  }
}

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
    return <WorkspaceNotice title={t('title')} status={access.status} area="customer" />;
  }

  let projects: Array<{ id: string; name: string; objective: string; status: string }> = [];
  let recommendationCount = 0;
  let unavailable = false;
  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    const [result, recommendations] = await Promise.all([
      listProjects(database, {
        userId: access.userId,
        organizationId: access.organizationId,
        limit: 50
      }),
      listCustomerRecommendations(database, {
        userId: access.userId,
        organizationId: access.organizationId,
        limit: 50
      })
    ]);
    if (result.status === 'ok') {
      projects = result.rows;
    } else {
      unavailable = true;
    }
    if (recommendations.status === 'ok') {
      recommendationCount = recommendations.rows.length;
    }
  } catch (error) {
    logServerError('project.list_failed', 'projects', error);
    unavailable = true;
  }

  const attention = projects.filter((project) =>
    project.status === 'draft' || project.status === 'awaiting_review'
  );

  return (
    <AuthShell area="customer" title={t('title')} lede={t('lede')} wide>
      <FormMessage error={query.error} notice={query.notice} />
      {unavailable ? <p className="error" role="alert">{t('listUnavailable')}</p> : null}
      {recommendationCount > 0 ? (
        <p className="notice" role="status">
          {t('recsReady', { count: recommendationCount })}{' '}
          <Link href="/recommendations" className="text-link">{t('viewRecs')}</Link>
        </p>
      ) : null}
      {attention.length > 0 ? (
        <>
          <h2>{t('attentionHeading')}</h2>
          <ul className="summary-list">
            {attention.map((project) => (
              <li key={`attention-${project.id}`}>
                <Link href={`/projects/${project.id}`} className="font-semibold no-underline">
                  {project.name}
                </Link>
                <div className="muted">{nextActionMessage(project.status, t)}</div>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {projects.length === 0 ? (
        <div className="grid gap-4 rounded-[var(--radius-md)] border border-dashed border-line-strong bg-paper-deep/50 p-6">
          <p className="m-0 text-charcoal">{t('empty')}</p>
          <p className="m-0 text-[0.92rem] text-muted">{t('emptyNext')}</p>
          <div className="actions">
            <Link href="/projects/new" className="button primary">{t('createLink')}</Link>
            <Link href="/intake" className="button ghost">{t('openIntake')}</Link>
          </div>
        </div>
      ) : (
        <ul className="summary-list">
          {projects.map((project) => (
            <li key={project.id} className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <Link href={`/projects/${project.id}`} className="font-semibold no-underline hover:underline">
                  {project.name}
                </Link>
                <div className="mt-1 text-[0.92rem] text-muted">{project.objective}</div>
                <div className="mt-1 text-[0.85rem] text-muted">{nextActionMessage(project.status, t)}</div>
              </div>
              <span className="badge shrink-0">{project.status}</span>
            </li>
          ))}
        </ul>
      )}
      {projects.length > 0 ? (
        <p className="mt-6">
          <Link href="/projects/new" className="button primary">{t('createLink')}</Link>
        </p>
      ) : null}
    </AuthShell>
  );
}
