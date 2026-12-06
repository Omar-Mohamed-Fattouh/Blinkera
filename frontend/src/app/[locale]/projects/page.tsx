import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listProjects } from '@blinkera/database/projects';
import { listCustomerRecommendations } from '@blinkera/database/proposals';
import { FormMessage } from '@/components/AuthShell';
import { DashJourneyRail, type DashJourneyStep } from '@/components/DashJourneyRail';
import { DashStatCard } from '@/components/DashStatCard';
import { DashboardShell } from '@/components/DashboardShell';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { Link } from '@/i18n/navigation';
import { projectStatusLabel } from '@/lib/i18n/marketplace-labels';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import {
  listProjectsViaMarketplaceApi,
  listRecommendationsViaMarketplaceApi
} from '@/lib/server/marketplace-api';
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

function journeyStepsForProjects(
  projects: Array<{ status: string }>,
  t: Awaited<ReturnType<typeof getTranslations<'Projects'>>>
): DashJourneyStep[] {
  const statuses = new Set(projects.map((project) => project.status));
  const hasDraft = statuses.has('draft');
  const hasAnalysis =
    statuses.has('submitted') || statuses.has('under_analysis');
  const hasReview = statuses.has('awaiting_review');
  const hasOpportunity = statuses.has('approved') || statuses.has('active');
  const furthest = hasOpportunity
    ? 'opportunity'
    : hasReview
      ? 'review'
      : hasAnalysis
        ? 'analysis'
        : hasDraft || projects.length === 0
          ? 'draft'
          : 'draft';

  const order = ['draft', 'analysis', 'review', 'opportunity', 'offers', 'agreement'] as const;
  const currentIndex = order.indexOf(furthest);

  const labels = {
    draft: t('railDraft'),
    analysis: t('railAnalysis'),
    review: t('railReview'),
    opportunity: t('railOpportunity'),
    offers: t('railOffers'),
    agreement: t('railAgreement')
  };

  return order.map((id, index) => ({
    id,
    label: labels[id],
    state:
      index < currentIndex ? 'done' : index === currentIndex ? 'current' : 'upcoming'
  }));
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
    const [apiProjects, nestRecommendations] = await Promise.all([
      listProjectsViaMarketplaceApi({ limit: 50 }),
      listRecommendationsViaMarketplaceApi({ limit: 50 })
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

    if (nestRecommendations.status === 'ok') {
      recommendationCount = nestRecommendations.rows.length;
    } else if (nestRecommendations.status !== 'forbidden') {
      const recommendations = await listCustomerRecommendations(database, {
        userId: access.userId,
        organizationId: access.organizationId,
        limit: 50
      });
      if (recommendations.status === 'ok') {
        recommendationCount = recommendations.rows.length;
      }
    }
  } catch (error) {
    logServerError('project.list_failed', 'projects', error);
    unavailable = true;
  }

  const attention = projects.filter((project) =>
    project.status === 'draft' || project.status === 'awaiting_review'
  );
  const activeCount = projects.filter((project) =>
    project.status === 'approved' || project.status === 'active'
  ).length;
  const draftNeedingSubmit = projects.find((project) => project.status === 'draft') ?? null;
  const focusProject = draftNeedingSubmit
    ?? projects.find((project) => project.status === 'awaiting_review')
    ?? projects[0]
    ?? null;

  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }

  const journeySteps = journeyStepsForProjects(projects, t);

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
        <DashStatCard label={t('metricActive')} value={activeCount} />
        <DashStatCard label={t('metricAttention')} value={attention.length} />
        <DashStatCard label={t('metricRecs')} value={recommendationCount} />
        <div className="dash-metric-card flex items-center justify-center">
          <Link href="/projects/new" className="button primary w-full justify-center">
            {t('createLink')}
          </Link>
        </div>
      </section>

      <div className="dash-layout-split">
        <div className="dash-layout-main">
          {draftNeedingSubmit ? (
            <section className="dash-next-strip">
              <div>
                <p className="dash-next-strip-kicker">{t('nextStepLabel')}</p>
                <h2 className="dash-next-strip-title">{t('submitTitle')}</h2>
                <p className="dash-next-strip-copy">
                  {draftNeedingSubmit.name} — {t('submitHintSimple')}
                </p>
              </div>
              <div className="dash-feed-actions">
                <form action={submitProjectAnalysisAction}>
                  <input type="hidden" name="projectId" value={draftNeedingSubmit.id} />
                  <button className="primary" type="submit">{t('submitAnalysis')}</button>
                </form>
              </div>
            </section>
          ) : null}

          {projects.length === 0 ? (
            <section className="dash-next-strip">
              <div>
                <p className="dash-next-strip-kicker">{t('journeyKicker')}</p>
                <h2 className="dash-next-strip-title">{t('empty')}</h2>
                <p className="dash-next-strip-copy">{t('emptyNext')}</p>
              </div>
              <div className="dash-feed-actions">
                <Link href="/projects/new" className="button primary">{t('createLink')}</Link>
              </div>
            </section>
          ) : (
            <section className="dash-section">
              <div className="dash-section-head">
                <h2>{t('title')}</h2>
                <p>{t('listHint')}</p>
              </div>
              <ul className="dash-feed">
                {projects.map((project) => {
                  const tone =
                    project.status === 'draft' || project.status === 'awaiting_review'
                      ? 'warn'
                      : project.status === 'approved' || project.status === 'active'
                        ? 'ok'
                        : 'neutral';
                  return (
                    <li key={project.id} className="dash-feed-item">
                      <div>
                        <span className={`dash-status is-${tone}`}>
                          {projectStatusLabel(tLabels, project.status)}
                        </span>
                        <h3 className="dash-feed-title">
                          <Link href={`/projects/${project.id}`} className="text-link">
                            {project.name}
                          </Link>
                        </h3>
                        <p className="dash-feed-meta line-clamp-2">{project.objective}</p>
                        <p className="dash-feed-meta">{nextActionMessage(project.status, t)}</p>
                      </div>
                      <div className="dash-feed-actions">
                        <Link href={`/projects/${project.id}`} className="button primary">
                          {t('openProject')}
                        </Link>
                        {project.status === 'draft' ? (
                          <form action={submitProjectAnalysisAction}>
                            <input type="hidden" name="projectId" value={project.id} />
                            <button className="ghost" type="submit">{t('submitAnalysis')}</button>
                          </form>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <DashJourneyRail title={t('railTitle')} steps={journeySteps} />
        </div>

        <aside className="dash-layout-aside">
          {focusProject ? (
            <section className="dash-side-card">
              <p className="dash-side-card-kicker">{t('nextStepLabel')}</p>
              <h2 className="dash-side-card-title">{focusProject.name}</h2>
              <p className="dash-side-card-copy">{nextActionMessage(focusProject.status, t)}</p>
              <div className="dash-feed-actions mt-2">
                <Link href={`/projects/${focusProject.id}`} className="button primary">
                  {t('openProject')}
                </Link>
                {focusProject.status === 'draft' ? (
                  <>
                    <form action={submitProjectAnalysisAction}>
                      <input type="hidden" name="projectId" value={focusProject.id} />
                      <button className="ghost" type="submit">{t('submitAnalysis')}</button>
                    </form>
                    <Link href={`/projects/${focusProject.id}/edit`} className="button ghost">
                      {t('editBrief')}
                    </Link>
                  </>
                ) : null}
              </div>
            </section>
          ) : (
            <section className="dash-side-card">
              <p className="dash-side-card-kicker">{t('journeyKicker')}</p>
              <h2 className="dash-side-card-title">{t('empty')}</h2>
              <p className="dash-side-card-copy">{t('emptyNext')}</p>
              <div className="dash-feed-actions mt-2">
                <Link href="/projects/new" className="button primary">{t('createLink')}</Link>
              </div>
            </section>
          )}
        </aside>
      </div>
    </DashboardShell>
  );
}
