import { pageMetadata } from '@/lib/seo';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import {
  CheckCircleIcon,
  ClockIcon,
  FolderPlusIcon,
  PlusIcon,
  SparklesIcon,
  StarIcon
} from '@heroicons/react/24/outline';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listProjects } from '@blinkera/database/projects';
import { listCustomerRecommendations } from '@blinkera/database/proposals';
import { FormMessage } from '@/components/AuthShell';
import { DashJourneyRail, type DashJourneyStep } from '@/components/DashJourneyRail';
import { DashboardShell } from '@/components/DashboardShell';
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
import { ToastMessage } from '@/components/ToastMessage';

class NoCompanyYet extends Error {}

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
    case 'completed':
      return t('nextCompleted');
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
  let projects: Array<{ id: string; name: string; objective: string; status: string }> = [];
  let recommendationCount = 0;
  let unavailable = false;
  const identityPromise = readDashboardIdentity();
  // Observe early rejection while the project queries are still running.
  void identityPromise.catch(() => undefined);
  try {
    if (access.status !== 'ready') {
      throw new NoCompanyYet();
    }
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    const [apiProjects, nestRecommendations] = await Promise.all([
      listProjectsViaMarketplaceApi({ limit: 50 }),
      listRecommendationsViaMarketplaceApi({ limit: 50 })
    ]);

    if (apiProjects.status === 'ok') {
      projects = apiProjects.rows;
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
    if (error instanceof NoCompanyYet) {
      projects = [];
    } else {
      logServerError('project.list_failed', 'projects', error);
      unavailable = true;
    }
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

  const identity = await identityPromise;
  if (!identity) {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }

  const isAr = locale === 'ar';
  const journeySteps = journeyStepsForProjects(projects, t);

  return (
    <DashboardShell
      area="customer"
      title={t('title')}
      lede={t('lede')}
      hero={false}
      pageHead={false}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-6 py-2">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-100 pb-5">
          <div>
            <h1 className="m-0 text-[1.65rem] font-semibold tracking-[-0.025em] text-slate-900">
              {t('title')}
            </h1>
            <p className="mt-1 text-sm text-slate-500">{t('lede')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/provider-deals"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[13px] font-medium text-[#0f5c4c] transition hover:border-slate-300 hover:bg-slate-50"
            >
              {isAr ? 'العروض والصفقات' : 'Proposals and deals'}
            </Link>
            <Link
              href="/projects/new"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-[13px] font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
            >
              <PlusIcon className="h-4 w-4 text-slate-500" />
              <span>{t('createLink')}</span>
            </Link>
            <Link
              href="/discover"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#18442e] px-4 py-2 text-[13px] font-semibold text-white shadow-sm transition hover:bg-[#123523]"
            >
              <SparklesIcon className="h-4 w-4" />
              <span>{isAr ? 'ابدأ مع AI Discovery' : 'Start with AI Discovery'}</span>
            </Link>
          </div>
        </header>

        <FormMessage error={query.error} notice={query.notice} />
        {unavailable ? <ToastMessage kind="error">{t('listUnavailable')}</ToastMessage> : null}
        {recommendationCount > 0 ? (
          <p className="auth-notice" role="status">
            {t('recsReady', { count: recommendationCount })}{' '}
            <Link href="/recommendations" className="text-link">{t('viewRecs')}</Link>
          </p>
        ) : null}

        <section className="grid gap-3.5 sm:grid-cols-3">
          <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white px-5 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div>
              <p className="text-xs font-medium text-slate-500">{t('metricActive')}</p>
              <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">{activeCount}</p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <CheckCircleIcon className="h-5 w-5" />
            </span>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white px-5 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div>
              <p className="text-xs font-medium text-slate-500">{t('metricAttention')}</p>
              <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">{attention.length}</p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <ClockIcon className="h-5 w-5" />
            </span>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white px-5 py-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div>
              <p className="text-xs font-medium text-slate-500">{t('metricRecs')}</p>
              <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">{recommendationCount}</p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <StarIcon className="h-5 w-5" />
            </span>
          </div>
        </section>

        {projects.length === 0 ? (
          <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.03)]">
            <div className="flex flex-col items-center px-6 py-12 text-center">
              <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#eff7f2] text-[#18442e] ring-1 ring-[#cfe7d8]">
                <FolderPlusIcon className="h-6 w-6" />
              </span>
              <h2 className="m-0 text-lg font-semibold text-slate-900">{t('empty')}</h2>
              <p className="mt-1.5 max-w-md text-sm leading-relaxed text-slate-500">
                {t('emptyNext')}
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <Link
                  href="/discover"
                  className="inline-flex items-center gap-2 rounded-xl bg-[#18442e] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#123523]"
                >
                  <SparklesIcon className="h-4 w-4" />
                  <span>{isAr ? 'ابدأ محادثة مع AI Discovery' : 'Start with AI Discovery'}</span>
                </Link>
                <Link
                  href="/projects/new"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
                >
                  <PlusIcon className="h-4 w-4 text-slate-500" />
                  <span>{t('createLink')}</span>
                </Link>
              </div>
            </div>

            <div className="border-t border-slate-100 bg-slate-50/60 px-6 py-4">
              <p className="mb-3 text-center text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                {t('journeyKicker')}
              </p>
              <ol className="flex flex-wrap items-center justify-center gap-2">
                {journeySteps.map((step, idx) => (
                  <li key={step.id} className="flex items-center gap-2">
                    <span
                      className={
                        step.state === 'current'
                          ? 'inline-flex items-center gap-1.5 rounded-full bg-[#eff7f2] px-3 py-1 text-xs font-semibold text-[#154d2e] ring-1 ring-[#cfe7d8]'
                          : 'inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-medium text-slate-500 ring-1 ring-slate-200/80'
                      }
                    >
                      <span className="text-[10px] opacity-60">{idx + 1}</span>
                      <span>{step.label}</span>
                    </span>
                    {idx < journeySteps.length - 1 ? (
                      <span className="text-slate-300" aria-hidden="true">→</span>
                    ) : null}
                  </li>
                ))}
              </ol>
            </div>
          </section>
        ) : (
          <div className={focusProject ? 'dash-layout-split' : 'dash-layout-main'}>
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

              <DashJourneyRail title={t('railTitle')} steps={journeySteps} />
            </div>

        {focusProject ? (
          <aside className="dash-layout-aside">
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
          </aside>
        ) : null}
          </div>
        )}
      </div>
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/projects');
