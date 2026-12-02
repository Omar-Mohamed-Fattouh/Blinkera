import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listConversationsForOps } from '@blinkera/database/conversations';
import { listDisputesForOps } from '@blinkera/database/disputes';
import { listSupportTicketsForOps } from '@blinkera/database/support-tickets';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { Link } from '@/i18n/navigation';
import { openDisputeAction } from '@/lib/server/cfm-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { requirePlatformSupportWorkspace } from '@/lib/server/workspace-guard';

export const dynamic = 'force-dynamic';

export default async function OpsInboxPage({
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
  const access = await requirePlatformSupportWorkspace('/ops/inbox');
  const identity = await readDashboardIdentity();
  if (!identity) {
    throw new Error('No identity');
  }

  const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  const tickets = await listSupportTicketsForOps(db, { userId: access.userId, limit: 50 });
  const conversations = await listConversationsForOps(db, { userId: access.userId, limit: 50 });
  const disputes = await listDisputesForOps(db, { userId: access.userId, limit: 50 });

  return (
    <DashboardShell
      area="ops"
      staffMode="support"
      title={t('inboxTitle')}
      lede={t('inboxLede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />
      <section>
        <h2>Support tickets</h2>
        {tickets.status !== 'ok' || tickets.rows.length === 0 ? (
          <p className="muted">{t('emptyTickets')}</p>
        ) : (
          <ul className="stack-list">
            {tickets.rows.map((ticket) => (
              <li key={ticket.id}>
                <Link href={`/support/${ticket.id}`} className="text-link">{ticket.title}</Link>
                <span className="muted"> — {ticket.status} · {ticket.priority}{ticket.assigneeUserId ? '' : ' · unassigned'}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="mt-8">
        <h2>Conversations</h2>
        {conversations.status !== 'ok' || conversations.rows.length === 0 ? (
          <p className="muted">No conversations.</p>
        ) : (
          <ul className="stack-list">
            {conversations.rows.map((conversation) => (
              <li key={conversation.id}>
                <Link href={`/messages/${conversation.id}`} className="text-link">
                  {conversation.type}
                </Link>
                <span className="muted"> — {conversation.status} · {conversation.subject || 'untitled'}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="mt-8">
        <h2>Disputes</h2>
        {disputes.status !== 'ok' || disputes.rows.length === 0 ? (
          <p className="muted">No disputes.</p>
        ) : (
          <ul className="stack-list">
            {disputes.rows.map((dispute) => (
              <li key={dispute.id}>{dispute.category} — {dispute.status}</li>
            ))}
          </ul>
        )}
        <form action={openDisputeAction} className="journey-form dash-panel mt-4">
          <div className="field">
            <label htmlFor="category">Category</label>
            <select id="category" name="category" defaultValue="general_complaint">
              <option value="general_complaint">general_complaint</option>
              <option value="payment_dispute">payment_dispute</option>
              <option value="quality_dispute">quality_dispute</option>
              <option value="fraud_concern">fraud_concern</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="description">Description</label>
            <textarea id="description" name="description" required rows={3} />
          </div>
          <button type="submit" className="primary">Open dispute</button>
        </form>
      </section>
    </DashboardShell>
  );
}
