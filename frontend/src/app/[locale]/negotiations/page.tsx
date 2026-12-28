import { pageMetadata } from '@/lib/seo';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listCustomerNegotiations } from '@blinkera/database/negotiations';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { Link } from '@/i18n/navigation';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { logServerError } from '@/lib/server/logger';
import { listCustomerNegotiationsViaMarketplaceApi } from '@/lib/server/marketplace-api';
import { readActiveOrganization } from '@/lib/server/organization-session';
import { ToastMessage } from '@/components/ToastMessage';

class NoCompanyYet extends Error {}

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export default async function NegotiationsPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Negotiations');
  const query = await searchParams;

  const access = await readActiveOrganization();
  if (access.status === 'anonymous') {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }
  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated.');
  }

  let forbidden = false;
  let unavailable = false;
  let rows: Array<{
    threadId: string;
    status: string;
    projectName: string;
    providerName: string;
    updatedAt: string;
  }> = [];

  try {
    if (access.status !== 'ready') {
      throw new NoCompanyYet();
    }
    const nest = await listCustomerNegotiationsViaMarketplaceApi({ limit: 50 });
    if (nest.status === 'ok') {
      rows = nest.rows.map((row) => ({
        threadId: row.threadId,
        status: row.status,
        projectName: row.projectName,
        providerName: row.providerName,
        updatedAt: row.updatedAt
      }));
    } else if (nest.status === 'forbidden') {
      forbidden = true;
    } else {
      const database = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
      const result = await listCustomerNegotiations(database, {
        userId: access.userId,
        organizationId: access.organizationId,
        limit: 50
      });
      if (result.status === 'forbidden') {
        forbidden = true;
      } else {
        rows = result.rows.map((row) => ({
          threadId: row.threadId,
          status: row.status,
          projectName: row.projectName,
          providerName: row.providerName,
          updatedAt: row.updatedAt.toISOString()
        }));
      }
    }
  } catch (error) {
    if (error instanceof NoCompanyYet) {
      rows = [];
    } else {
      logServerError('negotiations.list_failed', 'customer', error);
      unavailable = true;
    }
  }

  return (
    <DashboardShell
      area="customer"
      title={t('title')}
      lede={forbidden ? t('forbidden') : t('lede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />
      {forbidden ? (
        <p><Link href="/account">{t('openAccount')}</Link></p>
      ) : (
        <>
          {unavailable ? <ToastMessage kind="error">{t('unavailable')}</ToastMessage> : null}
          {rows.length === 0 ? (
            <p className="notice">{t('empty')}</p>
          ) : (
            <ul className="summary-list">
              {rows.map((row) => (
                <li key={row.threadId}>
                  <Link href={`/negotiations/${row.threadId}`} className="font-semibold no-underline">
                    {row.projectName}
                  </Link>
                  <span className="muted"> · {row.providerName} · {row.status}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="dash-action-buttons">
            <Link className="button ghost" href="/recommendations">{t('backRecs')}</Link>
          </div>
        </>
      )}
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/negotiations');
