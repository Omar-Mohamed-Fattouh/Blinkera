import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listUserOrganizations } from '@blinkera/database/access';
import { listConversationsForOrganization, listConversationsForOps } from '@blinkera/database/conversations';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { Link } from '@/i18n/navigation';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { readActiveOrganization, readVerifiedAccount } from '@/lib/server/organization-session';
import { dashboardAreaForOrganizationKind } from '@/lib/server/workspace-area';

export const dynamic = 'force-dynamic';

export default async function MessagesIndexPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string; notice?: string; q?: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Cfm');
  const query = await searchParams;
  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    await redirectLocalized('/login?next=%2Fmessages');
    throw new Error('Unauthenticated');
  }
  const active = await readActiveOrganization();
  const identity = await readDashboardIdentity();
  if (!identity || active.status !== 'ready') {
    await redirectLocalized('/account');
    throw new Error('No org');
  }

  const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  const memberships = await listUserOrganizations(db, { userId: access.userId });
  const activeMembership = memberships.find((org) => org.id === active.organizationId);
  const area = dashboardAreaForOrganizationKind(activeMembership?.kind);

  const staffList = await listConversationsForOps(db, { userId: access.userId, limit: 50 });
  const orgList = await listConversationsForOrganization(db, {
    userId: access.userId,
    organizationId: active.organizationId,
    limit: 50,
    query: query.q || null
  });
  const rows = staffList.status === 'ok' ? staffList.rows : orgList.status === 'ok' ? orgList.rows : [];
  const filtered =
    staffList.status === 'ok' && query.q
      ? rows.filter(
          (row) =>
            row.subject?.toLowerCase().includes(query.q!.toLowerCase()) ||
            row.type.toLowerCase().includes(query.q!.toLowerCase())
        )
      : rows;

  return (
    <DashboardShell
      area={area}
      title={t('messagesTitle')}
      lede={t('messagesLede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />

      <section className="dash-next-strip">
        <div>
          <p className="dash-next-strip-kicker">{t('messagesTitle')}</p>
          <h2 className="dash-next-strip-title">{t('search')}</h2>
          <p className="dash-next-strip-copy">{t('messagesLede')}</p>
        </div>
        <form method="get" className="dash-feed-actions">
          <label className="sr-only" htmlFor="q">{t('search')}</label>
          <input id="q" name="q" defaultValue={query.q ?? ''} placeholder={t('search')} />
          <button type="submit" className="button ghost">{t('applyFilters')}</button>
        </form>
      </section>

      {filtered.length === 0 ? (
        <p className="muted">{t('emptyMessages')}</p>
      ) : (
        <ul className="dash-feed">
          {filtered.map((conversation) => (
            <li key={conversation.id} className="dash-feed-item">
              <div>
                <p className="dash-status">{conversation.status}</p>
                <h3 className="dash-feed-title">
                  {conversation.subject || conversation.type}
                </h3>
                <p className="dash-feed-meta">{conversation.type}</p>
              </div>
              <div className="dash-feed-actions">
                <Link href={`/messages/${conversation.id}`} className="button primary">
                  {t('openConversation')}
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </DashboardShell>
  );
}
