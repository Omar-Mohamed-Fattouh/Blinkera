import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { getMatchedOpportunityForProvider } from '@blinkera/database/opportunities';
import { AuthShell, FormMessage } from '@/components/AuthShell';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { Link } from '@/i18n/navigation';
import { saveProposalDraftAction } from '@/lib/server/proposal-actions';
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
    return <WorkspaceNotice title={t('detailTitle')} status={access.status} />;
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

  const opportunity = result.opportunity;
  const canPropose = opportunity.matchStatus === 'eligible' || opportunity.matchStatus === 'invited';

  return (
    <AuthShell area="provider" title={opportunity.title} lede={t('detailLede')}>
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
              <textarea name="summary" required rows={5} placeholder={t('proposalPlaceholder')} />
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
              <input name="deliveryTimeline" required maxLength={200} placeholder="6–8 weeks after deposit" />
            </label>
            <label>
              {t('commercialTerms')}
              <textarea name="commercialTerms" rows={3} placeholder="Payment schedule, MOQ, warranty, exclusions." />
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

      <p className="mt-6"><Link href="/opportunities">{t('back')}</Link></p>
    </AuthShell>
  );
}
