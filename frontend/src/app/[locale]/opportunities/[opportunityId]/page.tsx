import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listAiMemoryItems } from '@blinkera/database/ai-platform';
import { getMatchedOpportunityForProvider } from '@blinkera/database/opportunities';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { Link } from '@/i18n/navigation';
import { generateProviderProposalDraftAction } from '@/lib/server/ai-platform-actions';
import { saveProposalDraftAction } from '@/lib/server/proposal-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { readActiveOrganization } from '@/lib/server/organization-session';
import { logServerError } from '@/lib/server/logger';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function ProviderOpportunityDetailPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string; opportunityId: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale, opportunityId } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Opportunities');
  const query = await searchParams;
  if (!z.uuid().safeParse(opportunityId).success) {
    notFound();
  }

  const access = await readActiveOrganization();
  if (access.status === 'anonymous') {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }
  if (access.status !== 'ready') {
    return <WorkspaceNotice title={t('detailTitle')} status={access.status} area="provider" />;
  }

  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }

  let result: Awaited<ReturnType<typeof getMatchedOpportunityForProvider>> | { status: 'unavailable' };
  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    result = await getMatchedOpportunityForProvider(database, {
      userId: access.userId,
      organizationId: access.organizationId,
      opportunityId
    });
  } catch (error) {
    logServerError('opportunity.provider_read_failed', 'opportunities', error);
    result = { status: 'unavailable' };
  }

  if (result.status === 'unavailable') {
    return (
      <DashboardShell
        area="provider"
        title={t('detailTitle')}
        lede={t('loadFailed')}
        userName={identity.userName}
        userEmail={identity.userEmail}
        organizationName={identity.organizationName}
        unreadNotificationCount={identity.unreadNotificationCount}
      >
        <p className="error" role="alert">{t('connectionHint')}</p>
      </DashboardShell>
    );
  }
  if (result.status === 'forbidden') {
    return (
      <DashboardShell
        area="provider"
        title={t('detailTitle')}
        lede={t('forbidden')}
        userName={identity.userName}
        userEmail={identity.userEmail}
        organizationName={identity.organizationName}
        unreadNotificationCount={identity.unreadNotificationCount}
      >
        <p><Link href="/account">{t('openAccount')}</Link></p>
      </DashboardShell>
    );
  }
  if (result.status !== 'ok') {
    notFound();
  }

  const opportunity = result.opportunity;
  const canPropose = opportunity.matchStatus === 'eligible' || opportunity.matchStatus === 'invited';

  type AiProposalDraft = {
    summary?: string;
    approach?: string;
    deliveryTimelineDraft?: string;
    commercialTermsDraft?: string;
    clarifyingQuestions?: string[];
    honesty?: string;
    adapter?: string;
  };
  let aiDraft: AiProposalDraft | null = null;
  try {
    const memory = await listAiMemoryItems(
      getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
      { scopeKind: 'opportunity', scopeId: opportunityId }
    );
    const latest = memory.items.find((item) => item.key === 'proposal_draft_latest');
    if (latest) {
      aiDraft = JSON.parse(latest.valueJson) as AiProposalDraft;
    }
  } catch {
    aiDraft = null;
  }

  return (
    <DashboardShell
      area="provider"
      title={opportunity.title}
      lede={t('detailLede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />
      <ul className="summary-list">
        <li><strong>{t('matchStatus')}:</strong> {opportunity.matchStatus}</li>
        <li><strong>{t('category')}:</strong> {opportunity.categorySlug ?? t('notSet')}</li>
        {opportunity.publishedAt ? (
          <li><strong>{t('publishedAt')}:</strong> {opportunity.publishedAt.toISOString()}</li>
        ) : null}
        <li><strong>{t('eligibility')}:</strong> {opportunity.eligibilityReason}</li>
      </ul>
      <h2>{t('publicBrief')}</h2>
      <p className="notice whitespace-pre-wrap">{opportunity.publicBrief}</p>

      {canPropose ? (
        <>
          <form action={generateProviderProposalDraftAction} className="mt-4">
            <input type="hidden" name="opportunityId" value={opportunity.id} />
            <button className="ghost" type="submit">Generate AI proposal draft</button>
          </form>
          {aiDraft ? (
            <section className="dash-panel mt-4">
              <h2>AI draft (review before submit)</h2>
              <p className="notice">{aiDraft.honesty}</p>
              <p className="muted">Adapter: {aiDraft.adapter}</p>
              <p style={{ whiteSpace: 'pre-wrap' }}>{aiDraft.summary}</p>
              <p style={{ whiteSpace: 'pre-wrap' }}>{aiDraft.approach}</p>
              {(aiDraft.clarifyingQuestions ?? []).length > 0 ? (
                <ul className="summary-list">
                  {(aiDraft.clarifyingQuestions ?? []).map((question) => (
                    <li key={question}>{question}</li>
                  ))}
                </ul>
              ) : null}
            </section>
          ) : null}
          <h2>{t('draftProposal')}</h2>
          <form action={saveProposalDraftAction} className="stack-form">
            <input type="hidden" name="opportunityId" value={opportunity.id} />
            <label>
              {t('proposalTitle')}
              <input
                name="title"
                required
                maxLength={160}
                defaultValue={t('proposalDefaultTitle', { title: opportunity.title })}
              />
            </label>
            <label>
              {t('summary')}
              <textarea
                name="summary"
                required
                rows={5}
                placeholder={t('proposalPlaceholder')}
                defaultValue={aiDraft?.summary ?? ''}
              />
            </label>
            <div className="form-grid">
              <label>
                {t('priceAmount')}
                <input name="priceAmount" required inputMode="decimal" placeholder="125000.00" />
              </label>
              <label>
                {t('currency')}
                <input name="currency" defaultValue="EGP" maxLength={3} />
              </label>
            </div>
            <label>
              {t('deliveryTimeline')}
              <input
                name="deliveryTimeline"
                required
                maxLength={200}
                placeholder="6–8 weeks after deposit"
                defaultValue={aiDraft?.deliveryTimelineDraft ?? ''}
              />
            </label>
            <label>
              {t('commercialTerms')}
              <textarea
                name="commercialTerms"
                rows={3}
                placeholder="Payment schedule, MOQ, warranty, exclusions."
                defaultValue={aiDraft?.commercialTermsDraft ?? ''}
              />
            </label>
            <div className="actions">
              <button className="primary" type="submit">{t('saveDraft')}</button>
              <Link className="button ghost" href="/proposals">{t('viewProposals')}</Link>
            </div>
          </form>
        </>
      ) : (
        <p className="notice">{t('notEligible')}</p>
      )}

      <div className="dash-action-buttons">
        <Link className="button ghost" href={`/support/new?opportunityId=${opportunityId}`}>
          Support ticket
        </Link>
        <Link className="button ghost" href="/opportunities">{t('back')}</Link>
      </div>
    </DashboardShell>
  );
}
