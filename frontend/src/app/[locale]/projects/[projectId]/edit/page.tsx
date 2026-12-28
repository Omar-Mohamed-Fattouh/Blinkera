import { pageMetadata } from '@/lib/seo';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound, unstable_rethrow } from 'next/navigation';
import { z } from 'zod';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { getProject } from '@blinkera/database/projects';
import { parseProjectBrief } from '@blinkera/domain/project-analysis';
import { canEditProjectBrief, isProjectStatus } from '@blinkera/domain/projects';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { ProjectBriefForm } from '@/components/ProjectBriefForm';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { Link } from '@/i18n/navigation';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { readActiveOrganization } from '@/lib/server/organization-session';
import { logServerError } from '@/lib/server/logger';
import { updateProjectAction } from '@/lib/server/workspace-actions';
import { ToastMessage } from '@/components/ToastMessage';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function EditProjectPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string; projectId: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { locale, projectId } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Projects');
  const query = await searchParams;
  if (!z.uuid().safeParse(projectId).success) {
    notFound();
  }

  const access = await readActiveOrganization();
  if (access.status === 'anonymous') {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }
  if (access.status !== 'ready') {
    return <WorkspaceNotice title={t('editTitle')} status={access.status} area="customer" />;
  }

  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }

  let result: Awaited<ReturnType<typeof getProject>> | { status: 'unavailable' };
  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    result = await getProject(database, {
      userId: access.userId,
      organizationId: access.organizationId,
      projectId
    });
  } catch (error) {
    unstable_rethrow(error);
    logServerError('project.edit_read_failed', 'projects', error);
    result = { status: 'unavailable' };
  }

  if (result.status === 'unavailable') {
    return (
      <DashboardShell
        area="customer"
        title={t('editTitle')}
        lede={t('loadFailed')}
        userName={identity.userName}
        userEmail={identity.userEmail}
        organizationName={identity.organizationName}
        unreadNotificationCount={identity.unreadNotificationCount}
      >
        <ToastMessage kind="error">{t('connectionHint')}</ToastMessage>
      </DashboardShell>
    );
  }
  if (result.status === 'forbidden') {
    return (
      <DashboardShell
        area="customer"
        title={t('editTitle')}
        lede={t('forbidden')}
        userName={identity.userName}
        userEmail={identity.userEmail}
        organizationName={identity.organizationName}
        unreadNotificationCount={identity.unreadNotificationCount}
      >
        <Link className="button primary" href="/account">{t('openAccount')}</Link>
      </DashboardShell>
    );
  }
  if (result.status !== 'ok') {
    notFound();
  }
  if (!isProjectStatus(result.project.status) || !canEditProjectBrief(result.project.status)) {
    await redirectLocalized(`/projects/${projectId}?error=${encodeURIComponent('flash.projectEditUnavailable')}`);
    throw new Error('Project edit unavailable.');
  }

  const brief = parseProjectBrief(result.project.objective);

  return (
    <DashboardShell
      area="customer"
      title={t('editTitle')}
      lede={t('editLede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} />

      <section className="dash-action-banner">
        <div>
          <p className="dash-action-kicker">{t('journeyKicker')}</p>
          <h2 className="dash-action-title">{t('editBannerTitle')}</h2>
          <p className="dash-action-copy">{t('editBannerCopy')}</p>
        </div>
      </section>

      <ProjectBriefForm
        action={updateProjectAction}
        submitLabel={t('saveEdits')}
        cancelHref={`/projects/${projectId}`}
        cancelLabel={t('backToProjects')}
        projectId={projectId}
        defaults={{
          name: result.project.name,
          idea: brief.idea,
          product: brief.product,
          quantity: brief.quantity,
          location: brief.location,
          materials: brief.materials,
          quality: brief.quality,
          extras: brief.extras,
          budget: result.project.budget,
          deadline: result.project.deadline
        }}
      />
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/projects/[projectId]/edit');
