import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { runAiWorkflow } from '@blinkera/ai/orchestrator';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import {
  getDiscoverySessionForUser,
  getLatestBlueprintForSession
} from '@blinkera/database/ai-discovery';
import { listAiMemoryItems } from '@blinkera/database/ai-platform';
import { DiscoveryTurnComposer } from '@/components/DiscoveryTurnComposer';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { Link } from '@/i18n/navigation';
import {
  discoveryAnswerLabel,
  discoveryDimensionLabel,
  discoveryQuestionPrompt,
  discoveryStageLabel
} from '@/lib/i18n/discovery-labels';
import {
  loadDiscoveryDocuments,
  runDiscoveryResearchAction,
  uploadDiscoveryDocumentAction
} from '@/lib/server/ai-platform-actions';
import {
  answerDiscoveryAction,
  generateBlueprintAction
} from '@/lib/server/discovery-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { readVerifiedAccount } from '@/lib/server/organization-session';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function DiscoverSessionPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string; sessionId: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale, sessionId } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('AiDiscovery');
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

  let loaded: Awaited<ReturnType<typeof getDiscoverySessionForUser>>;
  try {
    loaded = await getDiscoverySessionForUser(
      getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
      { sessionId, userId: access.userId }
    );
  } catch (error) {
    logServerError('discovery.session_load_failed', 'customer', error);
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

  const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  const memory = await listAiMemoryItems(db, {
    scopeKind: 'discovery_session',
    scopeId: sessionId
  });
  const researchMemory = memory.items.find((item) => item.key === 'last_research_summary');

  const turn = await runAiWorkflow('business_discovery_turn', {
    idea: loaded.session.ideaText,
    answers: loaded.answers,
    researchContext: researchMemory?.valueJson ?? null
  });

  const readyForBlueprint = turn.completeness.stage === 'BLUEPRINT_READY_FOR_REVIEW'
    || turn.completeness.stage === 'NEEDS_CLARIFICATION'
    || turn.nextQuestion === null;

  const documents = await loadDiscoveryDocuments(sessionId, access.userId);
  const blueprint = await getLatestBlueprintForSession(db, {
    sessionId,
    userId: access.userId
  });
  const hasBlueprint = blueprint.status === 'ok';
  const suggestedChips = 'suggestedAnswerChips' in turn && Array.isArray(turn.suggestedAnswerChips)
    ? turn.suggestedAnswerChips.filter((chip): chip is string => typeof chip === 'string')
    : [];

  return (
    <DashboardShell
      area="customer"
      title={t('sessionTitle')}
      lede={t('sessionLede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />
      <p className="notice">{t('honesty')}</p>

      <div className="discovery-progress">
        <span>{discoveryStageLabel(t, turn.completeness.stage)}</span>
        <span>{turn.completeness.score}%</span>
        <span className="muted">
          {turn.adapter}{turn.fallbackReason ? ` · ${turn.fallbackReason}` : ''}
        </span>
      </div>

      <div className="discovery-thread">
        <div className="discovery-bubble discovery-bubble-user">
          <p className="discovery-bubble-label">{t('ideaHeading')}</p>
          <p className="discovery-bubble-text" style={{ whiteSpace: 'pre-wrap' }}>
            {loaded.session.ideaText}
          </p>
        </div>

        {turn.summary ? (
          <div className="discovery-bubble discovery-bubble-ai">
            <p className="discovery-bubble-text">{turn.summary}</p>
          </div>
        ) : null}

        {loaded.answers.map((row) => (
          <div key={row.questionId} className="discovery-exchange">
            <div className="discovery-bubble discovery-bubble-ai">
              <p className="discovery-bubble-text">
                {discoveryQuestionPrompt(t, row.questionId, row.question)}
              </p>
              <p className="discovery-bubble-meta">
                {discoveryDimensionLabel(t, row.dimension)} · {row.source}
              </p>
            </div>
            <div className="discovery-bubble discovery-bubble-user">
              <p className="discovery-bubble-text">
                {row.skipped
                  ? t('skipped')
                  : discoveryAnswerLabel(t, row.questionId, row.answer)}
              </p>
            </div>
          </div>
        ))}

        {turn.completeness.missingEssentialQuestionIds.length > 0 ? (
          <div className="discovery-missing">
            <strong>{t('missing')}</strong>
            <ul>
              {turn.completeness.missingEssentialQuestionIds.map((questionId) => (
                <li key={questionId}>
                  {discoveryQuestionPrompt(t, questionId, questionId)}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {turn.nextQuestion ? (
          <DiscoveryTurnComposer
            t={t}
            sessionId={sessionId}
            question={turn.nextQuestion}
            suggestedChips={suggestedChips}
          />
        ) : (
          <p className="notice">{t('essentialsDone')}</p>
        )}
      </div>

      {readyForBlueprint ? (
        <form action={generateBlueprintAction} className="mt-6">
          <input type="hidden" name="sessionId" value={sessionId} />
          <button className="primary" type="submit">{t('generateBlueprint')}</button>
        </form>
      ) : null}

      <details className="discovery-tools mt-6">
        <summary>{t('toolsTitle')}</summary>
        <section className="dash-panel mt-3">
          <h2>{t('researchTitle')}</h2>
          <p className="notice">{t('researchHonesty')}</p>
          <form action={runDiscoveryResearchAction} className="ops-req-form">
            <input type="hidden" name="sessionId" value={sessionId} />
            <label>
              <span>{t('researchQuery')}</span>
              <input name="query" maxLength={500} defaultValue={loaded.session.ideaText.slice(0, 200)} required />
            </label>
            <button className="ghost" type="submit">{t('runResearch')}</button>
          </form>
          {researchMemory ? (
            <p className="notice" style={{ whiteSpace: 'pre-wrap' }}>{researchMemory.valueJson}</p>
          ) : null}
        </section>

        <section className="dash-panel mt-3">
          <h2>{t('documentsTitle')}</h2>
          <p className="notice">{t('documentsHonesty')}</p>
          <form action={uploadDiscoveryDocumentAction} className="ops-req-form">
            <input type="hidden" name="sessionId" value={sessionId} />
            <label>
              <span>{t('fileName')}</span>
              <input name="fileName" maxLength={260} defaultValue="notes.txt" />
            </label>
            <label>
              <span>{t('mimeType')}</span>
              <input name="mimeType" maxLength={120} defaultValue="text/plain" />
            </label>
            <label>
              <span>{t('documentContent')}</span>
              <textarea name="content" rows={5} maxLength={50000} required />
            </label>
            <button className="ghost" type="submit">{t('storeDocument')}</button>
          </form>
          {documents.status === 'ok' && documents.documents.length > 0 ? (
            <ul className="summary-list">
              {documents.documents.map((doc) => (
                <li key={doc.id}>
                  <strong>{doc.fileName}</strong> · {doc.reviewStatus} · {doc.extractionAdapter}
                  {doc.extractedText ? (
                    <div className="muted">{doc.extractedText.slice(0, 240)}{doc.extractedText.length > 240 ? '…' : ''}</div>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      </details>

      <div className="dash-action-buttons mt-6">
        {hasBlueprint ? (
          <>
            <Link href={`/discover/${sessionId}/blueprint`} className="button ghost">{t('viewBlueprint')}</Link>
            <Link href={`/projects/new?fromDiscovery=${sessionId}`} className="button primary">{t('openProject')}</Link>
          </>
        ) : readyForBlueprint ? (
          <p className="notice">{t('generateBlueprintFirst')}</p>
        ) : null}
        <Link href="/discover" className="button ghost">{t('newSession')}</Link>
      </div>
    </DashboardShell>
  );
}
