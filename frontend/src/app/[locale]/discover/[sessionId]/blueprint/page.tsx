import { pageMetadata } from '@/lib/seo';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import {
  buildRequirementDependencyGraph,
  businessBlueprintSchema
} from '@blinkera/domain/business-blueprint';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { getLatestBlueprintForSession } from '@blinkera/database/ai-discovery';
import { FormMessage } from '@/components/AuthShell';
import { BlueprintReviewForm } from '@/components/BlueprintReviewForm';
import { DashboardShell } from '@/components/DashboardShell';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { requireBuyerDiscoveryAccess } from '@/lib/server/workspace-guard';
import { ToastMessage } from '@/components/ToastMessage';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function DiscoverBlueprintPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string; sessionId: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale, sessionId } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('AiBlueprint');
  const query = await searchParams;
  if (!z.uuid().safeParse(sessionId).success) {
    notFound();
  }

  const access = await requireBuyerDiscoveryAccess(`/discover/${sessionId}/blueprint`);
  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }

  let loaded: Awaited<ReturnType<typeof getLatestBlueprintForSession>>;
  try {
    loaded = await getLatestBlueprintForSession(
      getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
      { sessionId, userId: access.userId }
    );
  } catch (error) {
    logServerError('discovery.blueprint_load_failed', 'customer', error);
    return (
      <DashboardShell
        area="customer"
        title={t('title')}
        lede={t('unavailable')}
        userName={identity.userName}
        userEmail={identity.userEmail}
        organizationName={identity.organizationName}
        unreadNotificationCount={identity.unreadNotificationCount}
      >
        <ToastMessage kind="error">{t('unavailable')}</ToastMessage>
      </DashboardShell>
    );
  }

  if (loaded.status !== 'ok') {
    notFound();
  }

  let blueprint;
  try {
    blueprint = businessBlueprintSchema.parse(JSON.parse(loaded.blueprintJson));
  } catch {
    return (
      <DashboardShell
        area="customer"
        title={t('title')}
        lede={t('invalid')}
        userName={identity.userName}
        userEmail={identity.userEmail}
        organizationName={identity.organizationName}
        unreadNotificationCount={identity.unreadNotificationCount}
      >
        <ToastMessage kind="error">{t('invalid')}</ToastMessage>
      </DashboardShell>
    );
  }

  const approved =
    loaded.session.stage === 'APPROVED_BY_BUYER'
    || loaded.session.stage === 'SUBMITTED_FOR_OPERATIONS_REVIEW'
    || blueprint.completeness.stage === 'APPROVED_BY_BUYER';
  const graph = buildRequirementDependencyGraph(blueprint);

  return (
    <DashboardShell
      area="customer"
      title={blueprint.title}
      lede={t('lede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />
      <p className="notice">{blueprint.honesty}</p>
      <p className="muted">
        {t('version')}: v{loaded.version.versionNumber} · {t('adapter')}: {loaded.version.adapter} · {t('stage')}: {blueprint.completeness.stage}
      </p>

      <BlueprintReviewForm
        sessionId={sessionId}
        blueprint={blueprint}
        approved={approved}
        createProjectHref={`/projects/new?fromDiscovery=${sessionId}`}
        backHref={`/discover/${sessionId}`}
        labels={{
          overview: t('overview'),
          budget: t('budget'),
          product: t('product'),
          execution: t('execution'),
          risks: t('risks'),
          nextSteps: t('nextSteps'),
          idea: t('idea'),
          objective: t('objective'),
          model: t('model'),
          market: t('market'),
          outcome: t('outcome'),
          location: t('location'),
          experience: t('experience'),
          constraints: t('constraints'),
          offerWhat: t('offerWhat'),
          offerQuantity: t('offerQuantity'),
          offerQuality: t('offerQuality'),
          makeOrBuy: t('makeOrBuy'),
          saveOverview: t('saveOverview'),
          confirmed: t('confirmed'),
          assumption: t('assumption'),
          missing: t('missing'),
          requirements: t('requirements'),
          requirementsHint: t('requirementsHint'),
          reviewHint: t('reviewHint'),
          accept: t('accept'),
          reject: t('reject'),
          pending: t('pending'),
          priority: t('priority'),
          requiredness: t('requiredness'),
          confidence: t('confidence'),
          saveDecisions: t('saveDecisions'),
          approve: t('approve'),
          approved: t('approved'),
          createProject: t('createProject'),
          backDiscovery: t('backDiscovery'),
          sourceLabel: t('sourceLabel'),
          blockers: t('blockers'),
          missingInfo: t('missingInfo'),
          dependsOn: t('dependsOn')
        }}
      />

      <details className="blueprint-deps">
        <summary>{t('dependencies')}</summary>
        <p className="notice">{graph.honesty}</p>
        <ul className="summary-list">
          {graph.nodes.map((node) => (
            <li key={node.id}>
              <strong>{node.title}</strong>
              <div className="muted">
                {node.blocking ? t('blocking') : t('nonBlocking')}
                {node.dependsOn.length > 0 ? ` · ${t('dependsOn')}: ${node.dependsOn.join(', ')}` : ''}
              </div>
            </li>
          ))}
        </ul>
      </details>
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/discover/[sessionId]/blueprint');
