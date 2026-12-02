import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listProjects } from '@blinkera/database/projects';
import { listCustomerRecommendations } from '@blinkera/database/proposals';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { Link } from '@/i18n/navigation';
import { projectStatusLabel } from '@/lib/i18n/marketplace-labels';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { listProjectsViaMarketplaceApi } from '@/lib/server/marketplace-api';
import { readActiveOrganization } from '@/lib/server/organization-session';
import { submitProjectAnalysisAction } from '@/lib/server/workspace-actions';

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
  const tLabels = await getTranslations('MarketplaceLabels');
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
  let projectsSource: 'nest' | 'bff' | null = null;
  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    const [apiProjects, recommendations] = await Promise.all([
      listProjectsViaMarketplaceApi({ limit: 50 }),
      listCustomerRecommendations(database, {
        userId: access.userId,
        organizationId: access.organizationId,
        limit: 50
      })
    ]);

    if (apiProjects.status === 'ok') {
      projects = apiProjects.rows;
      projectsSource = 'nest';
    } else if (apiProjects.status === 'forbidden') {
      unavailable = true;
    } else {
      // Nest disabled/unreachable — interim BFF fallback until local API is up.
      const result = await listProjects(database, {
        userId: access.userId,
        organizationId: access.organizationId,
        limit: 50
      });
      if (result.status === 'ok') {
        projects = result.rows;
        projectsSource = 'bff';
      } else {
        unavailable = true;
      }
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
  const draftNeedingSubmit = projects.find((project) => project.status === 'draft') ?? null;

  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }

  return (
    <DashboardShell
      area="customer"
      title={t('title')}
      lede={t('lede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />
      {unavailable ? <p className="error auth-alert" role="alert">{t('listUnavailable')}</p> : null}
      {projectsSource === 'nest' ? (
        <p className="muted" role="status">{t('loadedViaApi')}</p>
      ) : projectsSource === 'bff' ? (
        <p className="muted" role="status">{t('loadedViaBff')}</p>
      ) : null}
      {recommendationCount > 0 ? (
        <p className="auth-notice" role="status">
          {t('recsReady', { count: recommendationCount })}{' '}
          <Link href="/recommendations" className="text-link">{t('viewRecs')}</Link>
        </p>
      ) : null}

      <section className="dash-metrics">
        <article className="dash-metric-card">
          <p className="dash-metric-label">{t('metricTotal')}</p>
          <p className="dash-metric-value">{projects.length}</p>
        </article>
        <article className="dash-metric-card">
          <p className="dash-metric-label">{t('metricAttention')}</p>
          <p className="dash-metric-value">{attention.length}</p>
        </article>
        <article className="dash-metric-card">
          <p className="dash-metric-label">{t('metricRecs')}</p>
          <p className="dash-metric-value">{recommendationCount}</p>
        </article>
      </section>

      {draftNeedingSubmit ? (
        <section className="dash-action-banner">
          <div>
            <p className="dash-action-kicker">{t('nextStepLabel')}</p>
            <h2 className="dash-action-title">{t('submitTitle')}</h2>
            <p className="dash-action-copy">
              {draftNeedingSubmit.name} — {t('submitHintSimple')}
            </p>
          </div>
          <form action={submitProjectAnalysisAction}>
            <input type="hidden" name="projectId" value={draftNeedingSubmit.id} />
            <button className="primary" type="submit">{t('submitAnalysis')}</button>
          </form>
        </section>
      ) : null}

      {projects.length === 0 ? (
        <section className="dash-action-banner">
          <div>
            <p className="dash-action-kicker">{t('journeyKicker')}</p>
            <h2 className="dash-action-title">{t('empty')}</h2>
            <p className="dash-action-copy">{t('emptyNext')}</p>
          </div>
          <Link href="/projects/new" className="button primary">{t('createLink')}</Link>
        </section>
      ) : (
        <section className="dash-panel">
          <div className="dash-section-head" style={{ marginBottom: '0.75rem' }}>
            <h2>{t('title')}</h2>
            <p>{t('listHint')}</p>
          </div>
          <ul className="dash-member-list">
            {projects.map((project) => (
              <li key={project.id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <Link href={`/projects/${project.id}`} className="font-semibold no-underline hover:underline">
                      {project.name}
                    </Link>
                    <div className="mt-1 text-[0.9rem] text-muted line-clamp-3 whitespace-pre-wrap">{project.objective}</div>
                    <div className="mt-1 text-[0.84rem] text-muted">{nextActionMessage(project.status, t)}</div>
                    {project.status === 'draft' ? (
                      <form action={submitProjectAnalysisAction} className="mt-3">
                        <input type="hidden" name="projectId" value={project.id} />
                        <button className="primary" type="submit">{t('submitAnalysis')}</button>
                      </form>
                    ) : (
                      <p className="mt-3 mb-0">
                        <Link href={`/projects/${project.id}`} className="button ghost">{t('openProject')}</Link>
                      </p>
                    )}
                  </div>
                  <span className="badge shrink-0">
                    {projectStatusLabel(tLabels, project.status)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
          <div className="actions mt-4">
            <Link href="/projects/new" className="button ghost">{t('createLink')}</Link>
          </div>
        </section>
      )}
    </DashboardShell>
  );
}
