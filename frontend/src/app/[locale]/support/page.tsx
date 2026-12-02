import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listSupportTicketsForOrganization, listTicketCategories } from '@blinkera/database/support-tickets';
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
  const active = await readActiveOrganization();
  if (active.status !== 'ready') {
    await redirectLocalized('/account');
    throw new Error('No org');
  }
  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/account');
    throw new Error('No identity');
  }

  const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  const tickets = await listSupportTicketsForOrganization(db, {
    userId: access.userId,
    organizationId: active.organizationId
  });
  const categories = await listTicketCategories(db);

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
          {tickets.rows.map((ticket) => (
            <li key={ticket.id}>
              <Link href={`/support/${ticket.id}`} className="text-link">
                {ticket.title}
              </Link>
              <span className="muted"> — {ticket.status} · {ticket.priority}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="muted mt-6">{categories.length} categories configured.</p>
    </DashboardShell>
  );
}
