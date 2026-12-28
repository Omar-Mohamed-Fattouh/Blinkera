import { pageMetadata } from '@/lib/seo';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { z } from 'zod';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { loadBlueprintProjectDefaults } from '@blinkera/database/blueprint-project';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { ProjectBriefForm, type ProjectBriefDefaults } from '@/components/ProjectBriefForm';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { Link } from '@/i18n/navigation';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { readDiscoveryHandoff } from '@/lib/server/discovery-handoff';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { readActiveOrganization, readVerifiedAccount } from '@/lib/server/organization-session';
import { createProjectAction } from '@/lib/server/workspace-actions';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function NewProjectPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; fromDiscovery?: string }>;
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
  // A verified buyer without a company gets the company-name field on this same form.
  const needsCompanyName = access.status === 'no_organization';
  if (access.status !== 'ready' && !needsCompanyName) {
    return <WorkspaceNotice title={t('newTitle')} status={access.status} area="customer" />;
  }

  const account = access.status === 'ready' ? access : await readVerifiedAccount();
  if (account.status !== 'ready') {
    return <WorkspaceNotice title={t('newTitle')} status={account.status} area="customer" />;
  }

  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }

  const cookieHandoff = await readDiscoveryHandoff();
  const requestedSessionId =
    (query.fromDiscovery && z.uuid().safeParse(query.fromDiscovery).success
      ? query.fromDiscovery
      : null)
    ?? cookieHandoff;

  let defaults: ProjectBriefDefaults | undefined;
  let discoverySessionId: string | undefined;
  let blueprintNotice: string | null = null;
  let blueprintError: string | null = null;

  if (requestedSessionId) {
    try {
      const loaded = await loadBlueprintProjectDefaults(
        getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
        { sessionId: requestedSessionId, userId: account.userId }
      );
      if (loaded.status === 'ok') {
        defaults = loaded.defaults;
        discoverySessionId = loaded.sessionId;
        blueprintNotice = t('fromBlueprintNotice');
      } else if (loaded.status === 'not_found') {
        blueprintError = t('blueprintMissing');
      } else if (loaded.status === 'invalid') {
        blueprintError = t('blueprintInvalid');
      } else {
        blueprintError = t('blueprintUnavailable');
      }
    } catch (error) {
      logServerError('project.blueprint_prefill_failed', 'projects', error);
      blueprintError = t('blueprintUnavailable');
    }
  }

  return (
    <DashboardShell
      area="customer"
      title={t('journeyTitle')}
      lede={t('journeyLede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error ?? blueprintError ?? undefined} notice={blueprintNotice ?? undefined} />

      {blueprintError && requestedSessionId ? (
        <p className="notice">
          <Link href={`/discover/${requestedSessionId}/blueprint`}>{t('openBlueprint')}</Link>
          {' · '}
          <Link href={`/discover/${requestedSessionId}`}>{t('backToDiscovery')}</Link>
        </p>
      ) : null}

      <section className="dash-action-banner">
        <div>
          <p className="dash-action-kicker">{t('journeyKicker')}</p>
          <h2 className="dash-action-title">{t('journeyBannerTitle')}</h2>
          <p className="dash-action-copy">{t('journeyBannerCopy')}</p>
        </div>
        <ol className="journey-steps">
          <li>{t('wizardStep1')}</li>
          <li>{t('wizardStep2')}</li>
          <li>{t('wizardStep3')}</li>
        </ol>
      </section>

      <ProjectBriefForm
        action={createProjectAction}
        submitLabel={t('createDraft')}
        cancelHref="/projects"
        cancelLabel={t('backToProjects')}
        discoverySessionId={discoverySessionId}
        defaults={defaults}
        requireCompanyName={needsCompanyName}
      />
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/projects/new');
