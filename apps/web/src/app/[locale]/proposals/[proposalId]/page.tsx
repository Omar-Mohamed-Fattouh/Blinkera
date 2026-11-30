import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { getProviderProposal } from '@blinkera/database/proposals';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { Link } from '@/i18n/navigation';
import { submitProposalAction, withdrawProposalAction } from '@/lib/server/proposal-actions';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { readActiveOrganization } from '@/lib/server/organization-session';
import { logServerError } from '@/lib/server/logger';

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
    return <WorkspaceNotice title={t('detailTitle')} status={access.status} />;
  }

  let result: Awaited<ReturnType<typeof getProviderProposal>> | { status: 'unavailable' };
  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    result = await getProviderProposal(database, {
      userId: access.userId,
      organizationId: access.organizationId,
      proposalId
    });
  } catch (error) {
    logServerError('proposal.read_failed', 'proposals', error);
    result = { status: 'unavailable' };
  }

  if (result.status === 'unavailable') {
    return (
      <AuthShell area="provider" title={t('detailTitle')} lede={t('loadFailed')}>
        <p className="error" role="alert">{t('connectionHint')}</p>
      </AuthShell>
    );
  }
  if (result.status === 'forbidden') {
    return (
      <AuthShell area="provider" title={t('detailTitle')} lede={t('forbidden')}>
        <p><Link href="/account">{t('openAccount')}</Link></p>
      </AuthShell>
    );
  }
  if (result.status !== 'ok') {
    notFound();
  }

  const current = result.versions.find((version) => version.versionNumber === result.proposal.currentVersion)
    ?? result.versions.at(-1);

  return (
    <AuthShell
      area="provider"
      title={current?.title ?? t('detailTitle')}
      lede={t('opportunityLabel', { title: result.opportunityTitle })}
    >
      <FormMessage error={query.error} notice={query.notice} />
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
    </AuthShell>
  );
}
