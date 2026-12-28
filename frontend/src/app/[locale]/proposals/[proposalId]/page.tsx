import { pageMetadata } from '@/lib/seo';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { buildProposalAssistantSignals } from '@blinkera/domain/proposals';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { getProviderNegotiationThread } from '@blinkera/database/negotiations';
import { getProviderProposal } from '@blinkera/database/proposals';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { Link } from '@/i18n/navigation';
import {
  postProviderNegotiationAction,
  submitProposalAction,
  withdrawProposalAction
} from '@/lib/server/proposal-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { readActiveOrganization } from '@/lib/server/organization-session';
import { logServerError } from '@/lib/server/logger';
import { ToastMessage } from '@/components/ToastMessage';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function ProposalDetailPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string; proposalId: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale, proposalId } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Proposals');
  const query = await searchParams;
  if (!z.uuid().safeParse(proposalId).success) {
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

  let result: Awaited<ReturnType<typeof getProviderProposal>> | { status: 'unavailable' };
  let negotiation: Awaited<ReturnType<typeof getProviderNegotiationThread>> | null = null;
  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    result = await getProviderProposal(database, {
      userId: access.userId,
      organizationId: access.organizationId,
      proposalId
    });
    if (result.status === 'ok') {
      negotiation = await getProviderNegotiationThread(database, {
        userId: access.userId,
        organizationId: access.organizationId,
        proposalId
      });
    }
  } catch (error) {
    logServerError('proposal.read_failed', 'proposals', error);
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

  const current = result.versions.find((version) => version.versionNumber === result.proposal.currentVersion)
    ?? result.versions.at(-1);
  const assistant = current
    ? buildProposalAssistantSignals({
      title: current.title,
      summary: current.summary,
      priceAmount: current.priceAmount,
      currency: current.currency,
      deliveryTimeline: current.deliveryTimeline,
      commercialTerms: current.commercialTerms,
      providerHasType: result.providerHasType,
      categoryFit: result.categoryFit,
      opportunityPublicBrief: result.opportunityPublicBrief
    })
    : null;

  return (
    <DashboardShell
      area="provider"
      title={current?.title ?? t('detailTitle')}
      lede={t('opportunityLabel', { title: result.opportunityTitle })}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />
      <p className="mb-4">
        <Link className="button ghost" href={`/provider-deals/${proposalId}`}>
          {locale === 'ar' ? 'فتح تفاصيل الصفقة والاتفاقية' : 'Open deal and agreement details'}
        </Link>
      </p>
      <ul className="summary-list">
        <li><strong>{t('status')}:</strong> {result.proposal.status}</li>
        <li><strong>{t('currentVersion')}:</strong> v{result.proposal.currentVersion}</li>
        {current ? (
          <>
            <li><strong>{t('price')}:</strong> {current.currency} {current.priceAmount}</li>
            <li><strong>{t('delivery')}:</strong> {current.deliveryTimeline}</li>
          </>
        ) : null}
      </ul>
      {assistant ? (
        <section className="dash-panel" aria-label={t('assistantHeading')}>
          <h2>{t('assistantHeading')}</h2>
          <p className="notice">{assistant.honesty}</p>
          <p className="muted">
            {t('assistantHonesty')} · {t('assistantAdapter')}: {assistant.adapter} · {t('assistantScore')}: {assistant.readinessScore}
          </p>
          <ul className="summary-list">
            {assistant.dimensions.map((dimension) => (
              <li key={dimension.key}>
                <strong>
                  {dimension.passed ? t('assistantPass') : t('assistantFail')}
                  {' · '}
                  {dimension.label}
                </strong>
                {': '}
                {dimension.evidence}
              </li>
            ))}
          </ul>
          {assistant.gaps.length > 0 ? (
            <>
              <p><strong>{t('assistantGaps')}</strong></p>
              <ul className="summary-list">
                {assistant.gaps.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </>
          ) : null}
          {assistant.nextActions.length > 0 ? (
            <>
              <p><strong>{t('assistantNext')}</strong></p>
              <ul className="summary-list">
                {assistant.nextActions.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </>
          ) : null}
        </section>
      ) : null}
      {current ? (
        <>
          <h2>{t('summary')}</h2>
          <p className="notice whitespace-pre-wrap">{current.summary}</p>
          {current.commercialTerms ? (
            <>
              <h2>{t('commercialTerms')}</h2>
              <p className="notice whitespace-pre-wrap">{current.commercialTerms}</p>
            </>
          ) : null}
        </>
      ) : null}

      <div className="actions">
        {result.proposal.status === 'draft' ? (
          <form action={submitProposalAction}>
            <input type="hidden" name="proposalId" value={result.proposal.id} />
            <button className="primary" type="submit">{t('submit')}</button>
          </form>
        ) : null}
        {result.proposal.status === 'draft' || result.proposal.status === 'submitted' || result.proposal.status === 'under_review' ? (
          <form action={withdrawProposalAction}>
            <input type="hidden" name="proposalId" value={result.proposal.id} />
            <button className="ghost" type="submit">{t('withdraw')}</button>
          </form>
        ) : null}
        <Link className="button ghost" href={`/opportunities/${result.opportunityId}`}>{t('backOpportunity')}</Link>
      </div>

      <h2>{t('negotiationHeading')}</h2>
      {negotiation && negotiation.status === 'ok' && negotiation.thread ? (
        <>
          <p className="notice">{t('negotiationOpenHint')}</p>
          <ul className="summary-list">
            {negotiation.messages.map((message) => (
              <li key={message.id}>
                <strong>{message.authorKind}</strong>
                <span className="muted"> · {message.createdAt.toISOString()}</span>
                <div>{message.body}</div>
              </li>
            ))}
          </ul>
          {negotiation.thread.status === 'open' ? (
            <form action={postProviderNegotiationAction} className="stack-form">
              <input type="hidden" name="proposalId" value={result.proposal.id} />
              <input type="hidden" name="threadId" value={negotiation.thread.id} />
              <label>
                {t('negotiationMessage')}
                <textarea name="body" rows={3} required minLength={1} maxLength={2000} />
              </label>
              <div className="actions">
                <button className="primary" type="submit">{t('postNegotiation')}</button>
              </div>
            </form>
          ) : (
            <p className="notice">{t('negotiationClosed')}</p>
          )}
        </>
      ) : (
        <p className="notice">{t('negotiationEmpty')}</p>
      )}

      <div className="dash-action-buttons mb-6">
        <Link className="button ghost" href={`/support/new?proposalId=${proposalId}`}>
          Support ticket
        </Link>
      </div>

      <h2>{t('versionHistory')}</h2>
      <ul className="summary-list">
        {result.versions.map((version) => (
          <li key={version.id}>
            <strong>v{version.versionNumber}</strong>
            <span className="muted"> · {version.currency} {version.priceAmount} · {version.deliveryTimeline}</span>
            <div>{version.title}</div>
          </li>
        ))}
      </ul>
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/proposals/[proposalId]');
