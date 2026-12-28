import { pageMetadata } from '@/lib/seo';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { scoreProviderMatch } from '@blinkera/domain/provider-matching';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { getEmbeddingSimilarity, getProviderProposalDraftContext } from '@blinkera/database/ai-platform';
import { getMatchedOpportunityForProvider } from '@blinkera/database/opportunities';
import { getProviderProfile } from '@blinkera/database/providers';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { Link } from '@/i18n/navigation';
import {
  categoryLabel,
  eligibilityReasonLabel,
  matchStatusLabel
} from '@/lib/i18n/marketplace-labels';
import { generateProviderProposalDraftAction } from '@/lib/server/ai-platform-actions';
import { saveProposalDraftAction } from '@/lib/server/proposal-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { getMatchedOpportunityViaMarketplaceApi } from '@/lib/server/marketplace-api';
import { readActiveOrganization } from '@/lib/server/organization-session';
import { logServerError } from '@/lib/server/logger';
import { ToastMessage } from '@/components/ToastMessage';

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
  const tLabels = await getTranslations('MarketplaceLabels');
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

  type MatchedOk = Extract<
    Awaited<ReturnType<typeof getMatchedOpportunityForProvider>>,
    { status: 'ok' }
  >;
  let result: MatchedOk | { status: 'unavailable' | 'forbidden' | 'not_found' };
  let matchExplanation: ReturnType<typeof scoreProviderMatch> | null = null;
  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    const nestMatched = await getMatchedOpportunityViaMarketplaceApi({ opportunityId });
    let matched: MatchedOk | { status: 'forbidden' | 'not_found' | 'unavailable' };
    if (nestMatched.status === 'ok') {
      matched = {
        status: 'ok',
        opportunity: nestMatched.opportunity
      };
    } else if (nestMatched.status === 'forbidden' || nestMatched.status === 'not_found') {
      matched = { status: nestMatched.status };
    } else {
      matched = await getMatchedOpportunityForProvider(database, {
        userId: access.userId,
        organizationId: access.organizationId,
        opportunityId
      });
    }

    const [profileResult, embeddingSimilarity] = await Promise.all([
      getProviderProfile(database, {
        userId: access.userId,
        organizationId: access.organizationId
      }),
      getEmbeddingSimilarity(
        database,
        { ownerKind: 'provider_profile', ownerId: access.organizationId },
        { ownerKind: 'opportunity', ownerId: opportunityId }
      )
    ]);
    result = matched;
    if (matched.status === 'ok' && profileResult.status === 'ok') {
      const profile = profileResult.profile;
      matchExplanation = scoreProviderMatch({
        providerOrganizationId: access.organizationId,
        customerOrganizationId: matched.opportunity.customerOrganizationId,
        profileStatus: profile.status,
        categorySlugs: profileResult.categorySlugs,
        opportunityCategorySlug: matched.opportunity.categorySlug,
        providerTypeSlug: profile.providerTypeSlug,
        serviceArea: profile.serviceArea,
        opportunityServiceAreaHint: matched.opportunity.publicBrief.slice(0, 120),
        profileCompleteness: profile.profileCompleteness,
        verificationStatus: profile.verificationStatus,
        portfolioCount: null,
        capabilityOverlapCount: profileResult.capabilities.length,
        embeddingSimilarity
      });
    }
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
        <ToastMessage kind="error">{t('connectionHint')}</ToastMessage>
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
  const matchSignalLabels: Record<string, string> = {
    categoryFit: t('matchSignal.categoryFit'),
    verification: t('matchSignal.verification'),
    profileCompleteness: t('matchSignal.profileCompleteness'),
    portfolio: t('matchSignal.portfolio'),
    capabilities: t('matchSignal.capabilities'),
    location: t('matchSignal.location'),
    embeddingSimilarity: t('matchSignal.embeddingSimilarity')
  };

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
    const memory = await getProviderProposalDraftContext(
      getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
      { userId: access.userId, organizationId: access.organizationId, opportunityId }
    );
    if (memory.status === 'ok' && memory.draft) {
      aiDraft = JSON.parse(memory.draft.valueJson) as AiProposalDraft;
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
        <li>
          <strong>{t('matchStatus')}:</strong>{' '}
          {matchStatusLabel(tLabels, opportunity.matchStatus)}
        </li>
        <li>
          <strong>{t('category')}:</strong>{' '}
          {categoryLabel(tLabels, opportunity.categorySlug, t('notSet'))}
        </li>
        {opportunity.publishedAt ? (
          <li>
            <strong>{t('publishedAt')}:</strong>{' '}
            {new Intl.DateTimeFormat(locale, {
              dateStyle: 'medium',
              timeStyle: 'short'
            }).format(opportunity.publishedAt)}
          </li>
        ) : null}
        <li>
          <strong>{t('eligibility')}:</strong>{' '}
          {eligibilityReasonLabel(tLabels, opportunity.eligibilityReason)}
        </li>
      </ul>
      {matchExplanation ? (
        <section className="dash-panel mt-4" aria-labelledby="match-explain-heading">
          <h2 id="match-explain-heading">{t('matchExplainTitle')}</h2>
          <p className="notice">
            {matchExplanation.honesty.includes('Embedding similarity was not available')
              ? t('matchHonestyNoEmbedding')
              : matchExplanation.honesty.includes('embedding similarity')
                ? t('matchHonestyWithEmbedding')
                : t('matchHonestyBase')}
          </p>
          <p>
            <strong>{t('matchScore')}:</strong> {matchExplanation.totalScore}
            {' · '}
            <strong>{t('matchHardGate')}:</strong>{' '}
            {matchExplanation.eligible ? t('matchEligible') : t('matchIneligible')}
          </p>
          <p className="muted">
            {eligibilityReasonLabel(tLabels, matchExplanation.hardReason)}
          </p>
          {matchExplanation.missingMandatory.length > 0 ? (
            <p className="notice" role="status">
              <strong>{t('matchGaps')}:</strong> {matchExplanation.missingMandatory.join(' · ')}
            </p>
          ) : null}
          <ul className="summary-list">
            {matchExplanation.breakdown.map((part) => {
              let evidence = part.evidence;
              const verification = /^Verification status: (.+)$/.exec(part.evidence);
              const completeness = /^Profile completeness (\d+)%$/.exec(part.evidence);
              const portfolio = /^Published\/portfolio items counted: (\d+)$/.exec(part.evidence);
              const capabilities = /^Capability overlap signals: (\d+)$/.exec(part.evidence);
              const location = /^Provider area "([\s\S]*)" vs hint "([\s\S]*)"$/.exec(part.evidence);
              const embedding = /^Labeled embedding cosine similarity (.+)$/.exec(part.evidence);
              if (verification) {
                const statusKey = `verificationStatus.${verification[1]}`;
                const statusLabel = t.has(statusKey) ? t(statusKey) : verification[1];
                evidence = t('matchEvidenceVerification', { status: statusLabel });
              } else if (completeness) {
                evidence = t('matchEvidenceCompleteness', { value: completeness[1] });
              } else if (portfolio) {
                evidence = t('matchEvidencePortfolio', { count: portfolio[1] });
              } else if (capabilities) {
                evidence = t('matchEvidenceCapabilities', { count: capabilities[1] });
              } else if (location) {
                evidence = t('matchEvidenceLocation', {
                  area: location[1],
                  hint: location[2]
                });
              } else if (embedding) {
                evidence = t('matchEvidenceEmbedding', { value: embedding[1] });
              } else {
                evidence = eligibilityReasonLabel(tLabels, part.evidence);
              }
              return (
                <li key={part.key}>
                  <strong>{matchSignalLabels[part.key] ?? part.key}</strong>
                  {': '}
                  {evidence}
                  {' '}
                  ({t('matchWeightedScore', { score: part.score, weight: part.weight })})
                </li>
              );
            })}
          </ul>
          <p className="muted">{t('matchNotWinRate')}</p>
        </section>
      ) : null}
      <h2>{t('publicBrief')}</h2>
      <p className="notice whitespace-pre-wrap">{opportunity.publicBrief}</p>

      {canPropose ? (
        <>
          <form action={generateProviderProposalDraftAction} className="mt-4">
            <input type="hidden" name="opportunityId" value={opportunity.id} />
            <button className="ghost" type="submit">{t('generateAiDraft')}</button>
          </form>
          {aiDraft ? (
            <section className="dash-panel mt-4">
              <h2>{t('aiDraftTitle')}</h2>
              <p className="notice">{aiDraft.honesty}</p>
              <p className="muted">{t('aiDraftAdapter', { adapter: aiDraft.adapter ?? 'deterministic_dev' })}</p>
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
                placeholder={t('deliveryTimelinePlaceholder')}
                defaultValue={aiDraft?.deliveryTimelineDraft ?? ''}
              />
            </label>
            <label>
              {t('commercialTerms')}
              <textarea
                name="commercialTerms"
                rows={3}
                placeholder={t('commercialTermsPlaceholder')}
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
          {t('supportTicket')}
        </Link>
        <Link className="button ghost" href="/opportunities">{t('back')}</Link>
      </div>
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/opportunities/[opportunityId]');
