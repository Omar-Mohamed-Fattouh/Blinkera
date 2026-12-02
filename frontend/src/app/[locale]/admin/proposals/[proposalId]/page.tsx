import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { previewCommissionForAgreementOps } from '@blinkera/database/commerce';
import { getNegotiationForProposalOps } from '@blinkera/database/negotiations';
import { getProposalForOps } from '@blinkera/database/proposals';
import {
  canEvaluateProposal,
  canShortlistProposal,
  isProposalStatus
} from '@blinkera/domain/proposals';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { Link } from '@/i18n/navigation';
import {
  closeNegotiationAction,
  createAgreementDraftAction,
  evaluateProposalAction,
  openNegotiationAction,
  postCommissionLedgerAction,
  postNegotiationMessageAction,
  recordAgreementAction,
  shortlistProposalAction
} from '@/lib/server/admin-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { requirePlatformWorkspace } from '@/lib/server/workspace-guard';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function parseJsonArray(value: string): unknown[] {
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default async function AdminProposalDetailPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string; proposalId: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const [{ locale, proposalId }, query] = await Promise.all([params, searchParams]);
  setRequestLocale(locale);
  const t = await getTranslations('Admin');

  if (!z.uuid().safeParse(proposalId).success) {
    notFound();
  }

  const access = await requirePlatformWorkspace(`/admin/proposals/${proposalId}`);
  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/ops');
    throw new Error('Expected identity.');
  }

  let result: Awaited<ReturnType<typeof getProposalForOps>> | { status: 'unavailable' };
  let negotiation: Awaited<ReturnType<typeof getNegotiationForProposalOps>> | null = null;
  const feePreviews = new Map<string, Awaited<ReturnType<typeof previewCommissionForAgreementOps>>>();
  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    result = await getProposalForOps(database, {
      userId: access.userId,
      proposalId
    });
    if (result.status === 'ok') {
      negotiation = await getNegotiationForProposalOps(database, {
        userId: access.userId,
        proposalId
      });
      if (negotiation?.status === 'ok') {
        for (const agreement of negotiation.agreements) {
          if (agreement.status !== 'recorded') {
            continue;
          }
          feePreviews.set(
            agreement.id,
            await previewCommissionForAgreementOps(database, {
              userId: access.userId,
              agreementId: agreement.id
            })
          );
        }
      }
    }
  } catch (error) {
    logServerError('admin.proposal_read_failed', 'admin', error);
    result = { status: 'unavailable' };
  }

  if (result.status === 'unavailable') {
    return (
      <DashboardShell
        area="ops"
        title={t('proposalDetailTitle')}
        lede={t('listUnavailable')}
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
        area="ops"
        title={t('proposalDetailTitle')}
        lede={t('platformMembership')}
        userName={identity.userName}
        userEmail={identity.userEmail}
        organizationName={identity.organizationName}
        unreadNotificationCount={identity.unreadNotificationCount}
      >
        <p className="notice">{t('cannotList')}</p>
      </DashboardShell>
    );
  }
  if (result.status !== 'ok') {
    notFound();
  }

  const { proposal, versions, evaluations, shortlist } = result;
  const currentVersion = versions.find((version) => version.versionNumber === proposal.currentVersion)
    ?? versions[versions.length - 1];
  const status = isProposalStatus(proposal.status) ? proposal.status : null;
  const latestEvaluation = evaluations[0] ?? null;
  const criteria = latestEvaluation ? parseJsonArray(latestEvaluation.criteriaJson) : [];
  const risks = latestEvaluation
    ? parseJsonArray(latestEvaluation.risksJson).filter((item): item is string => typeof item === 'string')
    : [];

  return (
    <DashboardShell
      area="ops"
      title={currentVersion?.title ?? t('proposalDetailTitle')}
      lede={t('proposalDetailLede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />
      <ul className="summary-list">
        <li><strong>{t('status')}:</strong> <span className="badge">{proposal.status}</span></li>
        <li><strong>{t('provider')}:</strong> {result.providerName}</li>
        <li>
          <strong>{t('opportunity')}:</strong>{' '}
          <Link href={`/admin/opportunities/${result.opportunityId}`} className="text-link">
            {result.opportunityTitle}
          </Link>
        </li>
        <li><strong>{t('category')}:</strong> {result.opportunityCategorySlug ?? t('notSet')}</li>
        <li><strong>{t('version')}:</strong> v{proposal.currentVersion}</li>
      </ul>

      {currentVersion ? (
        <>
          <h2>{t('proposalCurrentVersion')}</h2>
          <ul className="summary-list">
            <li><strong>{t('proposalPrice')}:</strong> {currentVersion.currency} {currentVersion.priceAmount}</li>
            <li><strong>{t('proposalDelivery')}:</strong> {currentVersion.deliveryTimeline}</li>
            <li><strong>{t('proposalTerms')}:</strong> {currentVersion.commercialTerms || t('notSet')}</li>
          </ul>
          <p className="notice" style={{ whiteSpace: 'pre-wrap' }}>{currentVersion.summary}</p>
        </>
      ) : null}

      <h2>{t('proposalEvaluation')}</h2>
      <p className="notice">{t('proposalEvaluationHint')}</p>
      {latestEvaluation ? (
        <ul className="summary-list">
          <li>
            <strong>{t('proposalScore')}:</strong> {latestEvaluation.totalScore}/100
            <span className="muted"> · {latestEvaluation.adapter}</span>
          </li>
          <li><strong>{t('proposalEvalSummary')}:</strong> {latestEvaluation.summary}</li>
        </ul>
      ) : (
        <p className="notice">{t('proposalNoEvaluation')}</p>
      )}
      {criteria.length > 0 ? (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>{t('proposalCriterion')}</th>
                <th>{t('proposalWeight')}</th>
                <th>{t('proposalScore')}</th>
                <th>{t('proposalExplanation')}</th>
              </tr>
            </thead>
            <tbody>
              {criteria.map((item, index) => {
                if (!item || typeof item !== 'object') {
                  return null;
                }
                const criterion = item as {
                  key?: string;
                  weight?: number;
                  score?: number;
                  explanation?: string;
                };
                return (
                  <tr key={`${criterion.key ?? 'row'}-${index}`}>
                    <td>{criterion.key ?? '—'}</td>
                    <td>{criterion.weight ?? '—'}</td>
                    <td>{criterion.score ?? '—'}</td>
                    <td>{criterion.explanation ?? '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}
      {risks.length > 0 ? (
        <ul className="summary-list">
          {risks.map((risk) => (
            <li key={risk}><strong>{t('proposalRisk')}:</strong> {risk}</li>
          ))}
        </ul>
      ) : null}

      {status && canEvaluateProposal(status) ? (
        <form action={evaluateProposalAction} className="mt-4">
          <input type="hidden" name="proposalId" value={proposal.id} />
          <div className="actions">
            <button className="primary" type="submit">{t('runEvaluation')}</button>
          </div>
        </form>
      ) : null}

      <h2>{t('proposalShortlist')}</h2>
      <p className="notice">{t('proposalShortlistHint')}</p>
      {shortlist ? (
        <ul className="summary-list">
          <li><strong>{t('proposalShortlistReason')}:</strong> {shortlist.reason}</li>
          <li><strong>{t('proposalShortlistedAt')}:</strong> {shortlist.decidedAt.toISOString()}</li>
        </ul>
      ) : null}
      {status && canShortlistProposal(status) ? (
        <form action={shortlistProposalAction} className="stack-form">
          <input type="hidden" name="proposalId" value={proposal.id} />
          <label>
            {t('proposalShortlistReasonLabel')}
            <textarea name="reason" rows={3} required minLength={8} maxLength={500} />
          </label>
          <div className="actions">
            <button className="primary" type="submit">{t('shortlistProposal')}</button>
          </div>
        </form>
      ) : null}

      <h2>{t('negotiationHeading')}</h2>
      <p className="notice">{t('negotiationHint')}</p>
      {negotiation && negotiation.status === 'ok' && negotiation.thread ? (
        <>
          <ul className="summary-list">
            <li><strong>{t('status')}:</strong> {negotiation.thread.status}</li>
          </ul>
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
            <>
              <form action={postNegotiationMessageAction} className="stack-form">
                <input type="hidden" name="proposalId" value={proposal.id} />
                <input type="hidden" name="threadId" value={negotiation.thread.id} />
                <label>
                  {t('negotiationMessageLabel')}
                  <textarea name="body" rows={3} required minLength={1} maxLength={2000} />
                </label>
                <div className="actions">
                  <button className="primary" type="submit">{t('postNegotiationMessage')}</button>
                </div>
              </form>
              <form action={closeNegotiationAction} className="mt-4">
                <input type="hidden" name="proposalId" value={proposal.id} />
                <input type="hidden" name="threadId" value={negotiation.thread.id} />
                <div className="actions">
                  <button className="ghost" type="submit">{t('closeNegotiation')}</button>
                </div>
              </form>
            </>
          ) : null}
        </>
      ) : (
        <form action={openNegotiationAction} className="stack-form">
          <input type="hidden" name="proposalId" value={proposal.id} />
          <label>
            {t('negotiationOpenLabel')}
            <textarea name="openingMessage" rows={3} required minLength={1} maxLength={2000} />
          </label>
          <div className="actions">
            <button className="primary" type="submit">{t('openNegotiation')}</button>
          </div>
        </form>
      )}

      <h2>{t('agreementHeading')}</h2>
      <p className="notice">{t('agreementHint')}</p>
      {negotiation && negotiation.status === 'ok' && negotiation.agreements.length > 0 ? (
        <ul className="summary-list">
          {negotiation.agreements.map((agreement) => (
            <li key={agreement.id}>
              <strong>{agreement.title}</strong>
              <span className="muted"> · v{agreement.versionNumber} · {agreement.status}</span>
              <div>{agreement.customerPartyName} ↔ {agreement.providerPartyName}</div>
              <div className="muted">{agreement.intermediaryDisclosure}</div>
              {agreement.status === 'draft' || agreement.status === 'pending_review' ? (
                <form action={recordAgreementAction} className="mt-4">
                  <input type="hidden" name="proposalId" value={proposal.id} />
                  <input type="hidden" name="agreementId" value={agreement.id} />
                  <div className="actions">
                    <button className="ghost" type="submit">{t('recordAgreement')}</button>
                  </div>
                </form>
              ) : null}
              {agreement.status === 'recorded' ? (
                <div className="mt-4">
                  {(() => {
                    const preview = feePreviews.get(agreement.id);
                    if (!preview || preview.status === 'forbidden') {
                      return null;
                    }
                    if (preview.status === 'missing_policy') {
                      return <p className="notice">{t('feePreviewMissingPolicy')}</p>;
                    }
                    if (preview.status !== 'ok') {
                      return null;
                    }
                    return (
                      <div className="notice">
                        <p><strong>{t('feePreviewHeading')}</strong></p>
                        <ul className="summary-list">
                          <li>{t('feePreviewProjectValue')}: {preview.currency} {preview.projectValue}</li>
                          <li>{t('feePreviewProviderCommission')}: {preview.currency} {preview.providerCommission} ({preview.providerPolicyName})</li>
                          <li>{t('feePreviewProviderNet')}: {preview.currency} {preview.providerNet}</li>
                          <li>{t('feePreviewCustomerFee')}: {preview.customerFee ? `${preview.currency} ${preview.customerFee}` : '—'}{preview.customerPolicyName ? ` (${preview.customerPolicyName})` : ''}</li>
                          <li>{t('feePreviewPlatformTotal')}: {preview.currency} {preview.platformTotal}</li>
                        </ul>
                        <p className="muted">{t('feePreviewHonesty')}</p>
                      </div>
                    );
                  })()}
                  <form action={postCommissionLedgerAction} className="mt-4">
                    <input type="hidden" name="proposalId" value={proposal.id} />
                    <input type="hidden" name="agreementId" value={agreement.id} />
                    <div className="actions">
                      <button className="ghost" type="submit">{t('postCommissionLedger')}</button>
                    </div>
                  </form>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="notice">{t('agreementEmpty')}</p>
      )}
      {status === 'shortlisted' || status === 'accepted' ? (
        <form action={createAgreementDraftAction} className="stack-form">
          <input type="hidden" name="proposalId" value={proposal.id} />
          <label>
            {t('agreementTitleLabel')}
            <input name="title" required minLength={3} maxLength={160} />
          </label>
          <label>
            {t('agreementScopeLabel')}
            <textarea name="scopeSummary" rows={3} required minLength={8} maxLength={2000} />
          </label>
          <label>
            {t('agreementTermsLabel')}
            <textarea name="commercialTerms" rows={3} required minLength={8} maxLength={2000} />
          </label>
          <div className="actions">
            <button className="primary" type="submit">{t('createAgreementDraft')}</button>
          </div>
        </form>
      ) : null}

      <div className="dash-action-buttons mt-6">
        <Link href={`/support/new?proposalId=${proposalId}`} className="button ghost">
          Support ticket
        </Link>
        <Link href="/admin/proposals" className="button ghost">{t('allProposals')}</Link>
        <Link href={`/admin/opportunities/${result.opportunityId}`} className="button ghost">
          {t('backToOpportunity')}
        </Link>
      </div>
    </DashboardShell>
  );
}
