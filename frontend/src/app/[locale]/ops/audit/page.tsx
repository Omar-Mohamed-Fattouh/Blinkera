import { pageMetadata } from '@/lib/seo';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listCommercialAuditEventsForOps } from '@blinkera/database/commercial-audit';
import { resolvePlatformStaffNavMode } from '@blinkera/domain/authorization';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { Link } from '@/i18n/navigation';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { requirePlatformFinanceWorkspace } from '@/lib/server/workspace-guard';

export const dynamic = 'force-dynamic';

export default async function CommercialAuditPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string; agreementId?: string; commerceTransactionId?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Cfm');
  const query = await searchParams;
  const access = await requirePlatformFinanceWorkspace('/ops/audit');
  const staffMode = resolvePlatformStaffNavMode(access.role);
  const identity = await readDashboardIdentity();
  if (!identity) {
    throw new Error('No identity');
  }

  const events = await listCommercialAuditEventsForOps(
    getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL),
    {
      userId: access.userId,
      agreementId: query.agreementId || undefined,
      commerceTransactionId: query.commerceTransactionId || undefined,
      limit: 100
    }
  );

  return (
    <DashboardShell
      area="ops"
      staffMode={staffMode}
      title={t('auditTitle')}
      lede={t('auditLede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />
      <form method="get" className="journey-form dash-panel mb-6">
        <div className="field">
          <label htmlFor="agreementId">{t('agreementIdLabel')}</label>
          <input id="agreementId" name="agreementId" defaultValue={query.agreementId ?? ''} />
        </div>
        <div className="field">
          <label htmlFor="commerceTransactionId">{t('transactionIdLabel')}</label>
          <input
            id="commerceTransactionId"
            name="commerceTransactionId"
            defaultValue={query.commerceTransactionId ?? ''}
          />
        </div>
        <button type="submit" className="button ghost">{t('applyFilters')}</button>
      </form>
      {events.status !== 'ok' || events.rows.length === 0 ? (
        <p className="muted">{t('emptyAudit')}</p>
      ) : (
        <ul className="stack-list">
          {events.rows.map((event) => (
            <li key={event.id}>
              <strong>{event.eventKind}</strong>
              <span className="muted"> · {event.createdAt.toISOString()}</span>
              <div>{event.summary}</div>
              {event.commerceTransactionId ? (
                <Link href={`/transactions/${event.commerceTransactionId}`} className="text-link">
                  {event.commerceTransactionId.slice(0, 8)}
                </Link>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      <div className="dash-action-buttons mt-6">
        <Link href="/finance" className="button ghost">{t('financeTitle')}</Link>
        <Link href="/ops/inbox" className="button ghost">{t('inboxTitle')}</Link>
      </div>
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/ops/audit');
