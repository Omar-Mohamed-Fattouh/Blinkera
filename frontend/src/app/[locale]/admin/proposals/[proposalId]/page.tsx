import { pageMetadata } from '@/lib/seo';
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
  agreementStatusLabel,
  authorKindLabel,
  categoryLabel,
  intermediaryDisclosureLabel,
  negotiationStatusLabel,
  proposalStatusLabel
} from '@/lib/i18n/marketplace-labels';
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
import {
  getOpsProposalNegotiationViaMarketplaceApi,
  getOpsProposalViaMarketplaceApi
} from '@/lib/server/marketplace-api';
import { requirePlatformWorkspace } from '@/lib/server/workspace-guard';
import { ToastMessage } from '@/components/ToastMessage';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type NegotiationView = {
  status: 'ok';
  source: 'nest' | 'bff';
  thread: {
    id: string;
    status: string;
  } | null;
  messages: Array<{
    id: string;
    authorKind: string;
    body: string;
    createdAt: Date;
  }>;
  agreements: Array<{
    id: string;
    title: string;
    versionNumber: number;
    status: string;
    customerPartyName: string;
    providerPartyName: string;
    intermediaryDisclosure: string;
    scopeSummary: string;
    commercialTerms: string;
  }>;
};

type ProposalDetailView = {
  status: 'ok';
  source: 'nest' | 'bff';
  proposal: { id: string; status: string; currentVersion: number };
  providerName: string;
  opportunityId: string;
  opportunityTitle: string;
  opportunityCategorySlug: string | null;
  versions: Array<{
    versionNumber: number;
    title: string;
    summary: string;
    priceAmount: string;
    currency: string;
    deliveryTimeline: string;
    commercialTerms: string;
  }>;
  evaluations: Array<{
    totalScore: number;
    adapter: string;
    summary: string | null;
    criteriaJson: string;
    risksJson: string;
  }>;
  shortlist: { reason: string; decidedAt: Date } | null;
};

function parseJsonArray(value: string): unknown[] {
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function localizeEvaluationCopy(
  t: (key: string) => string,
  text: string | null | undefined
): string {
  const value = (text ?? '').trim();
  if (!value) {
    return '';
  }
  if (value.includes('Deterministic development scoring only')) {
    return t('evalSummaryDeterministic');
  }
  if (value.includes('Delivery timeline needs clarification')) {
    return t('evalRiskTimeline');
  }
  return value;
}

function localizeAdapterLabel(t: (key: string) => string, adapter: string): string {
  if (adapter === 'deterministic_dev') {
    return t('evalAdapterDeterministic');
  }
  return adapter.replaceAll('_', ' ');
}

function localizeProposalField(
  t: (key: string) => string,
  kind: 'summary' | 'delivery' | 'terms' | 'title',
  value: string
): string {
  const text = value.trim();
  if (!text) {
    return text;
  }
  if (kind === 'summary') {
    if (
      text === 'Labeled synthetic proposal for local ops review.'
      || text.startsWith('عرض تجريبي محلي للمراجعة التشغيلية')
    ) {
      return t('synthProposalSummary');
    }
  }
  if (kind === 'delivery' && (text === '45d' || text === '45 يوماً')) {
    return t('synthDelivery45d');
  }
  if (kind === 'terms' && (text === 'Net 30' || text === 'صافي 30 يوماً')) {
    return t('synthTermsNet30');
  }
  if (kind === 'title') {
    if (text.startsWith('SYNTH offer — ')) {
      return `${t('synthOfferTitlePrefix')} ${text.slice('SYNTH offer — '.length)}`;
    }
    if (text.startsWith('عرض — ')) {
      return `${t('synthOfferTitlePrefix')} ${text.slice('عرض — '.length)}`;
    }
  }
  return text;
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
  const tLabels = await getTranslations('MarketplaceLabels');

  if (!z.uuid().safeParse(proposalId).success) {
    notFound();
  }

  const access = await requirePlatformWorkspace(`/admin/proposals/${proposalId}`);
  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/ops');
    throw new Error('Expected identity.');
  }

  let result:
    | ProposalDetailView
    | { status: 'unavailable' }
    | { status: 'forbidden' }
    | { status: 'not_found' };
  let negotiation: NegotiationView | null = null;
  const feePreviews = new Map<string, Awaited<ReturnType<typeof previewCommissionForAgreementOps>>>();
  try {
    const apiResult = await getOpsProposalViaMarketplaceApi(proposalId);
    if (apiResult.status === 'ok') {
      result = {
        status: 'ok',
        source: 'nest',
        proposal: {
          id: apiResult.proposal.id,
          status: apiResult.proposal.status,
          currentVersion: apiResult.proposal.currentVersion
        },
        providerName: apiResult.proposal.providerName,
        opportunityId: apiResult.proposal.opportunityId,
        opportunityTitle: apiResult.proposal.opportunityTitle,
        opportunityCategorySlug: apiResult.proposal.opportunityCategorySlug,
        versions: apiResult.currentVersion ? [apiResult.currentVersion] : [],
        evaluations: apiResult.latestEvaluation
          ? [{
              totalScore: apiResult.latestEvaluation.totalScore,
              adapter: apiResult.latestEvaluation.adapter,
              summary: apiResult.latestEvaluation.summary,
              criteriaJson: apiResult.latestEvaluation.criteriaJson,
              risksJson: apiResult.latestEvaluation.risksJson
            }]
          : [],
        shortlist: apiResult.shortlist
          ? {
              reason: apiResult.shortlist.reason,
              decidedAt: new Date(apiResult.shortlist.decidedAt)
            }
          : null
      };
    } else if (apiResult.status === 'forbidden') {
      result = { status: 'forbidden' };
    } else if (apiResult.status === 'not_found') {
      result = { status: 'not_found' };
    } else {
      const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
      const bff = await getProposalForOps(database, {
        userId: access.userId,
        proposalId
      });
      if (bff.status === 'ok') {
        result = {
          status: 'ok',
          source: 'bff',
          proposal: {
            id: bff.proposal.id,
            status: bff.proposal.status,
            currentVersion: bff.proposal.currentVersion
          },
          providerName: bff.providerName,
          opportunityId: bff.opportunityId,
          opportunityTitle: bff.opportunityTitle,
          opportunityCategorySlug: bff.opportunityCategorySlug,
          versions: bff.versions.map((version) => ({
            versionNumber: version.versionNumber,
            title: version.title,
            summary: version.summary,
            priceAmount: version.priceAmount,
            currency: version.currency,
            deliveryTimeline: version.deliveryTimeline,
            commercialTerms: version.commercialTerms
          })),
          evaluations: bff.evaluations.map((evaluation) => ({
            totalScore: evaluation.totalScore,
            adapter: evaluation.adapter,
            summary: evaluation.summary,
            criteriaJson: evaluation.criteriaJson,
            risksJson: evaluation.risksJson
          })),
          shortlist: bff.shortlist
            ? {
                reason: bff.shortlist.reason,
                decidedAt: bff.shortlist.decidedAt
              }
            : null
        };
      } else if (bff.status === 'forbidden') {
        result = { status: 'forbidden' };
      } else {
        result = { status: 'not_found' };
      }
    }

    if (result.status === 'ok') {
      const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
      const apiNegotiation = await getOpsProposalNegotiationViaMarketplaceApi(proposalId);
      if (apiNegotiation.status === 'ok') {
        negotiation = {
          status: 'ok',
          source: 'nest',
          thread: apiNegotiation.thread
            ? {
                id: apiNegotiation.thread.id,
                status: apiNegotiation.thread.status
              }
            : null,
          messages: apiNegotiation.messages.map((message) => ({
            id: message.id,
            authorKind: message.authorKind,
            body: message.body,
            createdAt: new Date(message.createdAt)
          })),
          agreements: apiNegotiation.agreements.map((agreement) => ({
            id: agreement.id,
            title: agreement.title,
            versionNumber: agreement.versionNumber,
            status: agreement.status,
            customerPartyName: agreement.customerPartyName,
            providerPartyName: agreement.providerPartyName,
            intermediaryDisclosure: agreement.intermediaryDisclosure,
            scopeSummary: agreement.scopeSummary,
            commercialTerms: agreement.commercialTerms
          }))
        };
      } else {
        const bffNegotiation = await getNegotiationForProposalOps(database, {
          userId: access.userId,
          proposalId
        });
        if (bffNegotiation.status === 'ok') {
          negotiation = {
            status: 'ok',
            source: 'bff',
            thread: bffNegotiation.thread
              ? {
                  id: bffNegotiation.thread.id,
                  status: bffNegotiation.thread.status
                }
              : null,
            messages: bffNegotiation.messages.map((message) => ({
              id: message.id,
              authorKind: message.authorKind,
              body: message.body,
              createdAt: message.createdAt
            })),
            agreements: bffNegotiation.agreements.map((agreement) => ({
              id: agreement.id,
              title: agreement.title,
              versionNumber: agreement.versionNumber,
              status: agreement.status,
              customerPartyName: agreement.customerPartyName,
              providerPartyName: agreement.providerPartyName,
              intermediaryDisclosure: agreement.intermediaryDisclosure,
              scopeSummary: agreement.scopeSummary,
              commercialTerms: agreement.commercialTerms
            }))
          };
        }
      }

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
        <ToastMessage kind="error">{t('connectionHint')}</ToastMessage>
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

  const pageTitle = currentVersion
    ? localizeProposalField(t, 'title', currentVersion.title)
    : t('proposalDetailTitle');

  return (
    <DashboardShell
      area="ops"
      title={pageTitle}
      lede={t('proposalDetailLede')}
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
        <li>
          <strong>{t('status')}:</strong>{' '}
          <span className="badge">{proposalStatusLabel(tLabels, proposal.status)}</span>
        </li>
        <li><strong>{t('provider')}:</strong> {result.providerName}</li>
        <li>
          <strong>{t('opportunity')}:</strong>{' '}
          <Link href={`/admin/opportunities/${result.opportunityId}`} className="text-link">
            {result.opportunityCategorySlug
              ? categoryLabel(tLabels, result.opportunityCategorySlug)
              : result.opportunityTitle}
          </Link>
        </li>
        <li>
          <strong>{t('category')}:</strong>{' '}
          {categoryLabel(tLabels, result.opportunityCategorySlug, t('notSet'))}
        </li>
        <li><strong>{t('version')}:</strong> <span dir="ltr">v{proposal.currentVersion}</span></li>
      </ul>

      {currentVersion ? (
        <>
          <h2>{t('proposalCurrentVersion')}</h2>
          <ul className="summary-list">
            <li><strong>{t('proposalPrice')}:</strong> {currentVersion.currency} {currentVersion.priceAmount}</li>
            <li>
              <strong>{t('proposalDelivery')}:</strong>{' '}
              {locale === 'ar' && /^\d+ days?$/.test(currentVersion.deliveryTimeline.trim())
                ? `${parseInt(currentVersion.deliveryTimeline, 10).toLocaleString('ar-EG')} ${
                    parseInt(currentVersion.deliveryTimeline, 10) >= 3 && parseInt(currentVersion.deliveryTimeline, 10) <= 10
                      ? 'أيام' : parseInt(currentVersion.deliveryTimeline, 10) >= 11 ? 'يوماً' : 'يوم'
                  }`
                : localizeProposalField(t, 'delivery', currentVersion.deliveryTimeline)}
            </li>
            <li>
              <strong>{t('proposalTerms')}:</strong>{' '}
              {currentVersion.commercialTerms
                ? localizeProposalField(t, 'terms', currentVersion.commercialTerms)
                : t('notSet')}
            </li>
          </ul>
          <p className="notice" style={{ whiteSpace: 'pre-wrap' }}>
            {localizeProposalField(t, 'summary', currentVersion.summary)}
          </p>
        </>
      ) : null}

      <h2>{t('proposalEvaluation')}</h2>
      <p className="notice">{t('proposalEvaluationHint')}</p>
      {latestEvaluation ? (
        <ul className="summary-list">
          <li>
            <strong>{t('proposalScore')}:</strong> {latestEvaluation.totalScore}/100
            <span className="muted"> · {localizeAdapterLabel(t, latestEvaluation.adapter)}</span>
          </li>
          <li>
            <strong>{t('proposalEvalSummary')}:</strong>{' '}
            {localizeEvaluationCopy(t, latestEvaluation.summary)}
          </li>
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
            <li key={risk}>
              <strong>{t('proposalRisk')}:</strong> {localizeEvaluationCopy(t, risk)}
            </li>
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
          <li>
            <strong>{t('proposalShortlistedAt')}:</strong>{' '}
            <time dateTime={shortlist.decidedAt.toISOString()} suppressHydrationWarning>
              {new Intl.DateTimeFormat(locale, {
                dateStyle: 'medium',
                timeStyle: 'short'
              }).format(shortlist.decidedAt)}
            </time>
          </li>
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
            <li>
              <strong>{t('status')}:</strong>{' '}
              {negotiationStatusLabel(tLabels, negotiation.thread.status)}
            </li>
          </ul>
          <ul className="summary-list">
            {negotiation.messages.map((message) => (
              <li key={message.id}>
                <strong>{authorKindLabel(tLabels, message.authorKind)}</strong>
                <span className="muted">
                  {' '}·{' '}
                  <time dateTime={message.createdAt.toISOString()} suppressHydrationWarning>
                    {new Intl.DateTimeFormat(locale, {
                      dateStyle: 'medium',
                      timeStyle: 'short'
                    }).format(message.createdAt)}
                  </time>
                </span>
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
              <span className="muted">
                {' '}· v{agreement.versionNumber} · {agreementStatusLabel(tLabels, agreement.status)}
              </span>
              <div>{agreement.customerPartyName} ↔ {agreement.providerPartyName}</div>
              <div className="muted">
                {intermediaryDisclosureLabel(tLabels, agreement.intermediaryDisclosure)}
              </div>
              {agreement.status === 'draft' ? (
                <form action={recordAgreementAction} className="mt-4">
                  <input type="hidden" name="proposalId" value={proposal.id} />
                  <input type="hidden" name="agreementId" value={agreement.id} />
                  <div className="actions">
                    <button className="ghost" type="submit">{t('recordAgreement')}</button>
                  </div>
                </form>
              ) : null}
              {agreement.status === 'pending_review' ? (
                <div className="actions mt-4">
                  <Link className="ghost" href={`/provider-deals/${proposal.id}`}>{t('openAgreementReview')}</Link>
                </div>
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
          {t('supportTicket')}
        </Link>
        <Link href="/admin/proposals" className="button ghost">{t('allProposals')}</Link>
        <Link href={`/admin/opportunities/${result.opportunityId}`} className="button ghost">
          {t('backToOpportunity')}
        </Link>
      </div>
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/admin/proposals/[proposalId]');
