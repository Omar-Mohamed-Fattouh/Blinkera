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
import { Link } from '@/i18n/navigation';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { readVerifiedAccount } from '@/lib/server/organization-session';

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

  const access = await readVerifiedAccount();
  if (access.status === 'anonymous') {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }
  if (access.status !== 'ready') {
    await redirectLocalized('/account');
    throw new Error('Unverified.');
  }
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
        <p className="error">{t('unavailable')}</p>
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
        <p className="error">{t('invalid')}</p>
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

      <h2>{t('overview')}</h2>
      <ul className="summary-list">
        <li>
          <strong>{t('idea')}:</strong> {blueprint.overview.idea.value}{' '}
          <span className="muted">({blueprint.overview.idea.source})</span>
        </li>
        <li>
          <strong>{t('objective')}:</strong> {blueprint.overview.objective.value}{' '}
          <span className="muted">({blueprint.overview.objective.source})</span>
        </li>
        <li>
          <strong>{t('model')}:</strong> {blueprint.overview.businessModel.value}{' '}
          <span className="muted">({blueprint.overview.businessModel.source})</span>
        </li>
        <li>
          <strong>{t('market')}:</strong> {blueprint.overview.targetMarket.value}{' '}
          <span className="muted">({blueprint.overview.targetMarket.source})</span>
        </li>
      </ul>

      <h2>{t('context')}</h2>
      <ul className="summary-list">
        <li><strong>{t('budget')}:</strong> {blueprint.customerContext.budget.value} <span className="muted">({blueprint.customerContext.budget.source})</span></li>
        <li><strong>{t('location')}:</strong> {blueprint.customerContext.location.value} <span className="muted">({blueprint.customerContext.location.source})</span></li>
        <li><strong>{t('experience')}:</strong> {blueprint.customerContext.experience.value}</li>
        <li><strong>{t('constraints')}:</strong> {blueprint.customerContext.constraints.value}</li>
      </ul>

      <BlueprintReviewForm
        sessionId={sessionId}
        blueprint={blueprint}
        approved={approved}
        createProjectHref={`/projects/new?fromDiscovery=${sessionId}`}
        backHref={`/discover/${sessionId}`}
        labels={{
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
          sourceLabel: t('sourceLabel')
        }}
      />

      <h2>{t('timeline')}</h2>
      <ul className="summary-list">
        {blueprint.timelinePhases.map((phase) => (
          <li key={phase.name}>
            <strong>{phase.name}</strong>
            <div>{phase.note}</div>
            {phase.dependsOn.length > 0 ? <div className="muted">{t('dependsOn')}: {phase.dependsOn.join(', ')}</div> : null}
          </li>
        ))}
      </ul>

      <h2>{t('risks')}</h2>
      <ul className="summary-list">
        {blueprint.risks.map((risk) => (
          <li key={`${risk.title}-${risk.detail}`}>
            <strong>{risk.title}</strong> · {risk.severity}
            <div>{risk.detail}</div>
          </li>
        ))}
      </ul>

      <h2>{t('dependencies')}</h2>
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

      <p className="notice">{blueprint.financialNotes.disclaimer}</p>

      {!approved ? (
        <p className="muted">
          <Link href={`/discover/${sessionId}`}>{t('backDiscovery')}</Link>
        </p>
      ) : null}
    </DashboardShell>
  );
}
