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
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { Link } from '@/i18n/navigation';
import { listAiMemoryItems } from '@blinkera/database/ai-platform';
import {
  discoveryAnswerLabel,
  discoveryDimensionLabel,
  discoveryOptionLabel,
  discoveryQuestionPrompt,
  discoveryQuestionWhy,
  discoveryStageLabel
} from '@/lib/i18n/discovery-labels';
import {
  answerDiscoveryAction,
  generateBlueprintAction
} from '@/lib/server/discovery-actions';
import {
  loadDiscoveryDocuments,
  runDiscoveryResearchAction,
  uploadDiscoveryDocumentAction
} from '@/lib/server/ai-platform-actions';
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

  const turn = await runAiWorkflow('business_discovery_turn', {
    idea: loaded.session.ideaText,
    answers: loaded.answers
  });

  const readyForBlueprint = turn.completeness.stage === 'BLUEPRINT_READY_FOR_REVIEW'
    || turn.completeness.stage === 'NEEDS_CLARIFICATION'
    || turn.nextQuestion === null;

  const documents = await loadDiscoveryDocuments(sessionId, access.userId);
  const memory = await listAiMemoryItems(
    getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
    { scopeKind: 'discovery_session', scopeId: sessionId }
  );
  const researchMemory = memory.items.find((item) => item.key === 'last_research_summary');
  const blueprint = await getLatestBlueprintForSession(
    getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
    { sessionId, userId: access.userId }
  );
  const hasBlueprint = blueprint.status === 'ok';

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
      <ul className="summary-list">
        <li>
          <strong>{t('stage')}:</strong> {discoveryStageLabel(t, turn.completeness.stage)}
        </li>
        <li><strong>{t('completeness')}:</strong> {turn.completeness.score}%</li>
        <li><strong>{t('adapter')}:</strong> {turn.adapter}{turn.fallbackReason ? ` · ${turn.fallbackReason}` : ''}</li>
      </ul>

      <h2>{t('ideaHeading')}</h2>
      <p className="notice" style={{ whiteSpace: 'pre-wrap' }}>{loaded.session.ideaText}</p>

      <h2>{t('collected')}</h2>
      {loaded.answers.length === 0 ? (
        <p className="notice">{t('collectedEmpty')}</p>
      ) : (
        <ul className="summary-list">
          {loaded.answers.map((row) => (
            <li key={row.questionId}>
              <strong>{discoveryQuestionPrompt(t, row.questionId, row.question)}</strong>
              <div>
                {row.skipped
                  ? t('skipped')
                  : discoveryAnswerLabel(t, row.questionId, row.answer)}
              </div>
              <div className="muted">
                {discoveryDimensionLabel(t, row.dimension)} · {row.source}
              </div>
            </li>
          ))}
        </ul>
      )}

      {turn.completeness.missingEssentialQuestionIds.length > 0 ? (
        <>
          <h2>{t('missing')}</h2>
          <ul className="summary-list">
            {turn.completeness.missingEssentialQuestionIds.map((questionId) => (
              <li key={questionId}>
                {discoveryQuestionPrompt(t, questionId, questionId)}
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {turn.nextQuestion ? (
        <form action={answerDiscoveryAction} className="ops-req-form">
          <h2>{t('nextQuestion')}</h2>
          <p>{discoveryQuestionPrompt(t, turn.nextQuestion.id, turn.nextQuestion.prompt)}</p>
          <p className="muted">
            {t('why')}: {discoveryQuestionWhy(t, turn.nextQuestion.id, turn.nextQuestion.whyItMatters)}
          </p>
          <input type="hidden" name="sessionId" value={sessionId} />
          <input type="hidden" name="questionId" value={turn.nextQuestion.id} />
          <input type="hidden" name="question" value={turn.nextQuestion.prompt} />
          <input type="hidden" name="dimension" value={turn.nextQuestion.dimension} />
          {turn.nextQuestion.options && turn.nextQuestion.options.length > 0 ? (
            <label>
              <span>{t('answer')}</span>
              <select name="answer" defaultValue="">
                <option value="">{t('choose')}</option>
                {turn.nextQuestion.options.map((option) => (
                  <option key={option} value={option}>
                    {discoveryOptionLabel(t, turn.nextQuestion!.id, option)}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label>
              <span>{t('answer')}</span>
              <textarea name="answer" rows={4} maxLength={2000} required={!turn.nextQuestion.essential ? false : undefined} />
            </label>
          )}
          <div className="dash-action-buttons">
            <button className="primary" type="submit">{t('saveAnswer')}</button>
            {!turn.nextQuestion.essential ? (
              <button className="ghost" type="submit" name="skipped" value="1">{t('skip')}</button>
            ) : null}
          </div>
        </form>
      ) : (
        <p className="notice">{t('essentialsDone')}</p>
      )}

      {readyForBlueprint ? (
        <form action={generateBlueprintAction} className="mt-6">
          <input type="hidden" name="sessionId" value={sessionId} />
          <button className="primary" type="submit">{t('generateBlueprint')}</button>
        </form>
      ) : null}

      <section className="dash-panel mt-6">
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

      <section className="dash-panel mt-6">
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
