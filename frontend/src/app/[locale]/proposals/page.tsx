import { pageMetadata } from '@/lib/seo';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listProviderProposals } from '@blinkera/database/proposals';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { WorkspaceNotice } from '@/components/WorkspaceNotice';
import { Link } from '@/i18n/navigation';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { listProposalsViaMarketplaceApi } from '@/lib/server/marketplace-api';
import { readActiveOrganization } from '@/lib/server/organization-session';
import { ToastMessage } from '@/components/ToastMessage';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function ProposalsPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Proposals');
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

  let forbidden = false;
  let unavailable = false;
  let rows: Array<{
    id: string;
    status: string;
    currentVersion: number;
    opportunityTitle: string;
    opportunityId: string;
  }> = [];

  try {
    const apiResult = await listProposalsViaMarketplaceApi({ limit: 50 });
    if (apiResult.status === 'ok') {
      rows = apiResult.rows.map((row) => ({
        id: row.id,
        status: row.status,
        currentVersion: row.currentVersion,
        opportunityTitle: row.opportunityTitle,
        opportunityId: row.opportunityId
      }));
    } else if (apiResult.status === 'forbidden') {
      forbidden = true;
    } else {
      const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
      const result = await listProviderProposals(database, {
        userId: access.userId,
        organizationId: access.organizationId,
        limit: 50
      });
      if (result.status === 'forbidden') {
        forbidden = true;
      } else {
        rows = result.rows;
      }
    }
  } catch (error) {
    logServerError('proposal.list_failed', 'proposals', error);
    unavailable = true;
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
      <p className="mb-4">
        <Link className="button ghost" href="/provider-deals">
          {locale === 'ar' ? 'العروض والصفقات' : 'Proposals and deals'}
        </Link>
      </p>

      {unavailable ? <ToastMessage kind="error">{t('listUnavailable')}</ToastMessage> : null}
      {forbidden ? <ToastMessage kind="error">{t('listForbidden')}</ToastMessage> : null}
      {!forbidden && rows.length === 0 ? <p className="notice">{t('empty')}</p> : null}
      {rows.length > 0 ? (
        <ul className="ops-card-list">
          {rows.map((row) => (
            <li key={row.id} className="ops-work-card">
              <div className="ops-work-card-head">
                <div>
                  <p className="ops-status-pill is-warn">{row.status}</p>
                  <h3>{row.opportunityTitle}</h3>
                  <p className="ops-work-meta">v{row.currentVersion}</p>
                </div>
                <Link className="button primary" href={`/proposals/${row.id}`}>
                  {t('openProposal')}
                </Link>
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="dash-action-buttons">
        <Link className="button ghost" href="/opportunities">{t('browse')}</Link>
      </div>
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/proposals');
