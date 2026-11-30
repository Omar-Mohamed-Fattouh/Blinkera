import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { getOpportunityForOps } from '@blinkera/database/opportunities';
import { listProposalsForOps } from '@blinkera/database/proposals';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { Link } from '@/i18n/navigation';
import { publishOpportunityAction } from '@/lib/server/admin-actions';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { readVerifiedAccount } from '@/lib/server/organization-session';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function AdminOpportunityDetailPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string; opportunityId: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const [{ locale, opportunityId }, query] = await Promise.all([params, searchParams]);
  setRequestLocale(locale);
  const t = await getTranslations('Admin');
  const tOpp = await getTranslations('Opportunities');

  if (!z.uuid().safeParse(opportunityId).success) {
    notFound();
  }

  const access = await readVerifiedAccount();
  if (access.status === 'anonymous') {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }
  if (access.status !== 'ready') {
    return (
      <AuthShell area="ops" title={tOpp('detailTitle')} lede={t('staffRequired')}>
        <p className="error" role="alert">{t('verifyEmailFirst')}</p>
      </AuthShell>
    );
  }

  let result: Awaited<ReturnType<typeof getOpportunityForOps>> | { status: 'unavailable' };
  let proposalRows: Array<{
    id: string;
    status: string;
    currentVersion: number;
    providerName: string;
  }> = [];
  try {
    const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
    result = await getOpportunityForOps(database, {
      userId: access.userId,
      opportunityId
    });
    if (result.status === 'ok') {
      const proposalsResult = await listProposalsForOps(database, {
        userId: access.userId,
        opportunityId,
        limit: 50
      });
      if (proposalsResult.status === 'ok') {
        proposalRows = proposalsResult.rows;
      }
    }
  } catch (error) {
    logServerError('admin.opportunity_read_failed', 'admin', error);
    result = { status: 'unavailable' };
  }

  if (result.status === 'unavailable') {
    return (
      <AuthShell area="ops" title={tOpp('detailTitle')} lede={tOpp('loadFailed')}>
        <p className="error" role="alert">{tOpp('connectionHint')}</p>
      </AuthShell>
    );
  }
  if (result.status === 'forbidden') {
    return (
      <AuthShell area="ops" title={tOpp('detailTitle')} lede={t('platformMembership')}>
        <p className="notice">{t('cannotList')}</p>
      </AuthShell>
    );
  }
  if (result.status !== 'ok') {
    notFound();
  }

  const { opportunity, matches } = result;

  return (
    <AuthShell area="ops" title={opportunity.title} lede={t('opportunityLede')}>
      <FormMessage error={query.error} notice={query.notice} />
      <ul className="summary-list">
        <li><strong>{t('status')}:</strong> {opportunity.status}</li>
        <li><strong>{t('customer')}:</strong> {result.customerOrganizationName}</li>
        <li><strong>{t('project')}:</strong> {result.projectName} ({result.projectStatus})</li>
        <li><strong>{t('category')}:</strong> {opportunity.categorySlug ?? tOpp('notSet')}</li>
        {opportunity.publishedAt ? (
          <li><strong>{t('publishedAt')}:</strong> {opportunity.publishedAt.toISOString()}</li>
        ) : null}
      </ul>

      <h2>{t('publicBrief')}</h2>
      <p className="notice" style={{ whiteSpace: 'pre-wrap' }}>{opportunity.publicBrief}</p>

      {opportunity.status === 'draft' ? (
        <form action={publishOpportunityAction}>
          <input type="hidden" name="opportunityId" value={opportunity.id} />
          <p className="notice">{t('publishHint')}</p>
          <div className="actions">
            <button className="primary" type="submit">{t('publish')}</button>
          </div>
        </form>
      ) : null}

      <h2>{t('matches')}</h2>
      {matches.length === 0 ? (
        <p className="notice">
          {opportunity.status === 'published' ? t('noMatchesPublished') : t('matchesAfterPublish')}
        </p>
      ) : (
        <ul className="summary-list">
          {matches.map((match) => (
            <li key={match.id}>
              <strong>{match.providerName}</strong>
              <span className="muted"> · {match.status}</span>
              <div>{match.eligibilityReason}</div>
            </li>
          ))}
        </ul>
      )}

      <h2>{t('proposals')}</h2>
      {proposalRows.length === 0 ? (
        <p className="notice">{t('noProposals')}</p>
      ) : (
        <ul className="summary-list">
          {proposalRows.map((proposal) => (
            <li key={proposal.id}>
              <Link href={`/admin/proposals/${proposal.id}`} className="font-semibold no-underline">
                {proposal.providerName}
              </Link>
              <span className="muted"> · {proposal.status} · v{proposal.currentVersion}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-6">
        <Link href="/admin/opportunities">{t('allOpportunities')}</Link>
        {' · '}
        <Link href="/admin/proposals">{t('allProposals')}</Link>
      </p>
    </AuthShell>
  );
}
