import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listConversationsForOrganization, listConversationsForOps } from '@blinkera/database/conversations';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { Link } from '@/i18n/navigation';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { readActiveOrganization, readVerifiedAccount } from '@/lib/server/organization-session';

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
      area="hub"
      title={t('messagesTitle')}
      lede={t('messagesLede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />
      <form method="get" className="journey-form dash-panel mb-6">
        <div className="field">
          <label htmlFor="q">{t('search')}</label>
          <input id="q" name="q" defaultValue={query.q ?? ''} />
        </div>
        <button type="submit" className="button ghost">{t('applyFilters')}</button>
      </form>
      {filtered.length === 0 ? (
        <p className="muted">{t('emptyMessages')}</p>
      ) : (
        <ul className="stack-list">
          {filtered.map((conversation) => (
            <li key={conversation.id}>
              <Link href={`/messages/${conversation.id}`} className="text-link">
                {conversation.subject || conversation.type}
              </Link>
              <span className="muted"> — {conversation.type} · {conversation.status}</span>
            </li>
          ))}
        </ul>
      )}
    </DashboardShell>
  );
}
