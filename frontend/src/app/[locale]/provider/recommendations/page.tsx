import { getTranslations, setRequestLocale } from 'next-intl/server';
import { unstable_rethrow } from 'next/navigation';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listAiOpportunityRecommendationsForProvider } from '@blinkera/database/provider-recommendations';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { Link } from '@/i18n/navigation';
import { submitAiFeedbackAction } from '@/lib/server/ai-platform-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { readActiveOrganization } from '@/lib/server/organization-session';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function ProviderRecommendationsPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('ProviderRecommendations');
  const query = await searchParams;
  const access = await readActiveOrganization();
  if (access.status === 'anonymous') {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }
  if (access.status !== 'ready') {
    return <WorkspaceNotice title={t('title')} status={access.status} area="provider" />;
  }
  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }

  let result: Awaited<ReturnType<typeof listAiOpportunityRecommendationsForProvider>> | { status: 'unavailable' };
  try {
    result = await listAiOpportunityRecommendationsForProvider(
      getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
      { userId: access.userId, organizationId: access.organizationId, limit: 40 }
    );
  } catch (error) {
    unstable_rethrow(error);
    logServerError('provider.recommendations_failed', 'provider', error);
    result = { status: 'unavailable' };
  }

  if (result.status === 'forbidden') {
    await redirectLocalized('/account');
    throw new Error('Forbidden.');
  }
  if (result.status !== 'ok') {
    return (
      <DashboardShell
        area="provider"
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

  return (
    <DashboardShell
      area="provider"
      title={t('title')}
      lede={t('lede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />
      <p className="notice">{result.honesty}</p>
      <p className="muted">{t('adapter')}: {result.adapter}</p>
      {result.recommendations.length === 0 ? (
        <p className="notice">{t('empty')}</p>
      ) : (
        <ul className="ops-card-list">
          {result.recommendations.map((item) => (
            <li key={item.id} className="ops-work-card">
              <h3>
                <Link href={`/opportunities/${item.id}`} className="text-link">{item.title}</Link>
              </h3>
              <p className="muted">
                {t('score')}: {item.matchScore} · {item.categorySlug ?? t('uncategorized')}
              </p>
              <p className="notice">{item.honesty}</p>
              <p>{item.publicBrief.slice(0, 280)}{item.publicBrief.length > 280 ? '…' : ''}</p>
              {item.scoreBreakdown?.length ? (
                <ul className="summary-list">
                  {item.scoreBreakdown.map((part) => (
                    <li key={part.key}>
                      <strong>{part.key}</strong>: {part.evidence} ({part.score}/100 · w{part.weight}%)
                    </li>
                  ))}
                </ul>
              ) : (
                <ul className="summary-list">
                  {item.reasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              )}
              {item.missingQualifications.length > 0 ? (
                <p className="notice"><strong>{t('missing')}:</strong> {item.missingQualifications.join(' · ')}</p>
              ) : null}
              <p><strong>{t('nextAction')}:</strong> {item.nextAction}</p>
              {item.embeddingSimilarity != null ? (
                <p className="muted">
                  {t('embeddingSimilarity', { value: item.embeddingSimilarity.toFixed(3) })}
                </p>
              ) : null}
              <form action={submitAiFeedbackAction} className="ops-req-form">
                <input type="hidden" name="targetKind" value="provider_recommendation" />
                <input type="hidden" name="targetId" value={item.id} />
                <input type="hidden" name="returnTo" value="/provider/recommendations" />
                <label>
                  <span>{t('feedback')}</span>
                  <input name="comment" maxLength={1000} placeholder={t('feedbackPlaceholder')} />
                </label>
                <div className="dash-action-buttons">
                  <button className="ghost" type="submit" name="helpful" value="1">{t('helpful')}</button>
                  <button className="ghost" type="submit" name="helpful" value="0">{t('notHelpful')}</button>
                </div>
              </form>
            </li>
          ))}
        </ul>
      )}
      <div className="dash-action-buttons mt-6">
        <Link href="/opportunities" className="button primary">{t('openInbox')}</Link>
      </div>
    </DashboardShell>
  );
}
