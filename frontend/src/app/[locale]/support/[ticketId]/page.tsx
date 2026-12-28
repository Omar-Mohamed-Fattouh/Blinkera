import { pageMetadata } from '@/lib/seo';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listUserOrganizations } from '@blinkera/database/access';
import { getConversationDetail } from '@blinkera/database/conversations';
import { getSupportTicketDetail } from '@blinkera/database/support-tickets';
import { resolvePlatformStaffNavMode } from '@blinkera/domain/authorization';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { Link } from '@/i18n/navigation';
import {
  postConversationMessageAction,
  transitionSupportTicketAction
} from '@/lib/server/cfm-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { redirectLocalized } from '@/lib/server/locale-redirect';
import { readActiveOrganization, readVerifiedAccount } from '@/lib/server/organization-session';

export const dynamic = 'force-dynamic';

type CfmTranslate = {
  (key: string): string;
  has: (key: string) => boolean;
};

function ticketStatusLabel(t: CfmTranslate, status: string): string {
  const map: Record<string, string> = {
    OPEN: 'statusOpen',
    ASSIGNED: 'statusAssigned',
    IN_PROGRESS: 'statusInProgress',
    WAITING_FOR_CUSTOMER: 'statusWaitingForCustomer',
    ESCALATED: 'statusEscalated',
    RESOLVED: 'statusResolved',
    CLOSED: 'statusClosed',
    REOPENED: 'statusReopened'
  };
  const key = map[status];
  return key && t.has(key) ? t(key) : status;
}

function ticketPriorityLabel(t: CfmTranslate, priority: string): string {
  const map: Record<string, string> = {
    LOW: 'priorityLow',
    NORMAL: 'priorityNormal',
    HIGH: 'priorityHigh',
    URGENT: 'priorityUrgent'
  };
  const key = map[priority];
  return key && t.has(key) ? t(key) : priority;
}

export default async function SupportTicketDetailPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string; ticketId: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { locale, ticketId } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Cfm');
  const query = await searchParams;
  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    await redirectLocalized('/login');
    throw new Error('Unauthenticated');
  }
  const active = await readActiveOrganization();
  const identity = await readDashboardIdentity();
  if (!identity) {
    await redirectLocalized('/account');
    throw new Error('No identity');
  }

  const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  const memberships = await listUserOrganizations(db, { userId: access.userId });
  const platform = memberships.find((org) => org.kind === 'platform');
  const staffMode = platform ? resolvePlatformStaffNavMode(platform.role) : undefined;
  const detail = await getSupportTicketDetail(db, {
    userId: access.userId,
    ticketId,
    organizationId: active.status === 'ready' ? active.organizationId : null
  });
  if (detail.status !== 'ok') {
    await redirectLocalized('/support');
    throw new Error('Ticket unavailable');
  }

  const conversation = await getConversationDetail(db, {
    userId: access.userId,
    conversationId: detail.ticket.conversationId,
    organizationId: active.status === 'ready' ? active.organizationId : null
  });

  return (
    <DashboardShell
      area={detail.isStaff ? 'ops' : 'hub'}
      title={`${t('ticketDetail')}: ${detail.ticket.title}`}
      lede={t('supportLede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
      staffMode={detail.isStaff ? staffMode ?? 'support' : undefined}
    >
      <FormMessage error={query.error} notice={query.notice} />
      <p>
        <strong>{t('status')}:</strong>{' '}
        {ticketStatusLabel(t, detail.ticket.status)} · {ticketPriorityLabel(t, detail.ticket.priority)}
      </p>
      <p className="muted">{detail.ticket.description}</p>
      <section className="mt-6">
        <h2>{t('sla')}</h2>
        {detail.sla.firstResponseBreached === null && detail.sla.resolutionBreached === null ? (
          <p className="muted">{t('slaUnknown')}</p>
        ) : (
          <ul>
            <li>First response hours: {detail.sla.firstResponseHours?.toFixed(2) ?? '—'}</li>
            <li>First response breached: {String(detail.sla.firstResponseBreached)}</li>
            <li>Resolution hours: {detail.sla.resolutionHours?.toFixed(2) ?? '—'}</li>
            <li>Resolution breached: {String(detail.sla.resolutionBreached)}</li>
          </ul>
        )}
      </section>
      <section className="mt-6">
        <h2>{t('events')}</h2>
        <ul className="stack-list">
          {detail.events.map((event) => (
            <li key={event.id}>
              {event.previousStatus ?? '∅'} → {event.newStatus}
              {event.reason ? ` — ${event.reason}` : ''}
              <span className="muted"> · {event.visibility}</span>
            </li>
          ))}
        </ul>
      </section>
      {conversation.status === 'ok' ? (
        <section className="mt-6">
          <h2>{t('messagesTitle')}</h2>
          <ul className="stack-list">
            {conversation.messages.map((message) => (
              <li key={message.id} className={message.visibility === 'internal' ? 'internal-note' : undefined}>
                <p>{message.body}</p>
                <p className="muted">{message.visibility} · {message.createdAt.toISOString()}</p>
              </li>
            ))}
          </ul>
          {conversation.canPost ? (
            <form action={postConversationMessageAction} className="journey-form mt-4">
              <input type="hidden" name="conversationId" value={detail.ticket.conversationId} />
              <textarea name="body" required maxLength={4000} rows={4} />
              {detail.isStaff ? (
                <label>
                  <input type="checkbox" name="visibility" value="internal" /> {t('internalNote')}
                </label>
              ) : null}
              <button type="submit" className="primary">{t('postMessage')}</button>
            </form>
          ) : null}
          <p className="mt-2">
            <Link href={`/messages/${detail.ticket.conversationId}`} className="text-link">{t('openConversation')}</Link>
          </p>
        </section>
      ) : null}
      {detail.isStaff ? (
        <form action={transitionSupportTicketAction} className="journey-form dash-panel mt-6">
          <input type="hidden" name="ticketId" value={detail.ticket.id} />
          <div className="field">
            <label htmlFor="newStatus">{t('status')}</label>
            <select id="newStatus" name="newStatus" defaultValue={detail.ticket.status}>
              <option value="OPEN">{t('statusOpen')}</option>
              <option value="ASSIGNED">{t('statusAssigned')}</option>
              <option value="IN_PROGRESS">{t('statusInProgress')}</option>
              <option value="WAITING_FOR_CUSTOMER">{t('statusWaitingForCustomer')}</option>
              <option value="ESCALATED">{t('statusEscalated')}</option>
              <option value="RESOLVED">{t('statusResolved')}</option>
              <option value="CLOSED">{t('statusClosed')}</option>
              <option value="REOPENED">{t('statusReopened')}</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="priority">{t('priority')}</label>
            <select id="priority" name="priority" defaultValue={detail.ticket.priority}>
              <option value="LOW">{t('priorityLow')}</option>
              <option value="NORMAL">{t('priorityNormal')}</option>
              <option value="HIGH">{t('priorityHigh')}</option>
              <option value="URGENT">{t('priorityUrgent')}</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="team">{t('team')}</label>
            <select id="team" name="team" defaultValue={detail.ticket.team ?? ''}>
              <option value="">—</option>
              <option value="customer_support">{t('teamCustomerSupport')}</option>
              <option value="provider_support">{t('teamProviderSupport')}</option>
              <option value="technical_support">{t('teamTechnicalSupport')}</option>
              <option value="finance_support">{t('teamFinanceSupport')}</option>
              <option value="operations">{t('teamOperations')}</option>
              <option value="dispute_resolution">{t('teamDisputeResolution')}</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="assigneeUserId">{t('assigneeUserId')}</label>
            <input
              id="assigneeUserId"
              name="assigneeUserId"
              defaultValue={detail.ticket.assigneeUserId ?? access.userId}
              placeholder={access.userId}
            />
          </div>
          <div className="field">
            <label htmlFor="reason">{t('reason')}</label>
            <input id="reason" name="reason" maxLength={1000} />
          </div>
          <button type="submit" className="primary">{t('updateTicket')}</button>
        </form>
      ) : null}
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/support/[ticketId]');
