import { pageMetadata } from '@/lib/seo';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listSupportTicketsForOrganization } from '@blinkera/database/support-tickets';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { Link } from '@/i18n/navigation';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { readActiveOrganization, readVerifiedAccount } from '@/lib/server/organization-session';

export const dynamic = 'force-dynamic';

export default async function SupportCenterPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Cfm');
  const query = await searchParams;

  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    await redirectLocalized('/login?next=%2Fsupport');
    throw new Error('Unauthenticated');
  }
  // Without a company yet the page still renders, with no tickets to show.
  const active = await readActiveOrganization();
  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/account');
    throw new Error('No identity');
  }

  const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  const tickets = active.status === 'ready'
    ? await listSupportTicketsForOrganization(db, {
        userId: access.userId,
        organizationId: active.organizationId
      })
    : { status: 'ok' as const, rows: [] };

  const statusKeys: Record<string, string> = {
    OPEN: 'statusOpen',
    ASSIGNED: 'statusAssigned',
    IN_PROGRESS: 'statusInProgress',
    WAITING_FOR_CUSTOMER: 'statusWaitingForCustomer',
    ESCALATED: 'statusEscalated',
    RESOLVED: 'statusResolved',
    CLOSED: 'statusClosed',
    REOPENED: 'statusReopened'
  };
  const priorityKeys: Record<string, string> = {
    LOW: 'priorityLow',
    NORMAL: 'priorityNormal',
    HIGH: 'priorityHigh',
    URGENT: 'priorityUrgent'
  };

  return (
    <DashboardShell
      area="hub"
      title={t('supportTitle')}
      lede={t('supportLede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />
      <div className="dash-action-buttons mb-6">
        <Link href="/support/new" className="button primary">{t('newTicket')}</Link>
      </div>
      {tickets.status !== 'ok' || tickets.rows.length === 0 ? (
        <p className="muted">{t('emptyTickets')}</p>
      ) : (
        <ul className="stack-list">
          {tickets.rows.map((ticket) => {
            const sKey = statusKeys[ticket.status];
            const pKey = priorityKeys[ticket.priority];
            const statusText = sKey && t.has(sKey) ? t(sKey) : ticket.status;
            const priorityText = pKey && t.has(pKey) ? t(pKey) : ticket.priority;
            return (
              <li key={ticket.id}>
                <Link href={`/support/${ticket.id}`} className="text-link">
                  {ticket.title}
                </Link>
                <span className="muted"> — {statusText} · {priorityText}</span>
              </li>
            );
          })}
        </ul>
      )}
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/support');
