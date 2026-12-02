import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { listConversationsForOps } from '@blinkera/database/conversations';
import { listDisputesForOps } from '@blinkera/database/disputes';
import { listSlaTargets, listSupportTicketsForOps } from '@blinkera/database/support-tickets';
import type { SupportTicketPriority, SupportTicketStatus, SupportTeam } from '@blinkera/domain/support-tickets';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import { Link } from '@/i18n/navigation';
import { createOpsConversationAction, openDisputeAction, upsertSlaTargetAction } from '@/lib/server/cfm-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { resolvePlatformStaffNavMode } from '@blinkera/domain/authorization';
import { requirePlatformSupportWorkspace } from '@/lib/server/workspace-guard';

export const dynamic = 'force-dynamic';

export default async function OpsInboxPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    error?: string;
    notice?: string;
    status?: string;
    priority?: string;
    team?: string;
    category?: string;
    unassigned?: string;
    q?: string;
  }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('Cfm');
  const query = await searchParams;
  const access = await requirePlatformSupportWorkspace('/ops/inbox');
  const staffMode = resolvePlatformStaffNavMode(access.role);
  const identity = await readDashboardIdentity();
  if (!identity) {
    throw new Error('No identity');
  }

  const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  const tickets = await listSupportTicketsForOps(db, {
    userId: access.userId,
    statuses: query.status ? [query.status as SupportTicketStatus] : undefined,
    priorities: query.priority ? [query.priority as SupportTicketPriority] : undefined,
    team: query.team ? (query.team as SupportTeam) : null,
    categorySlug: query.category || null,
    unassignedOnly: query.unassigned === '1',
    query: query.q || null,
    limit: 100
  });
  const conversations = await listConversationsForOps(db, { userId: access.userId, limit: 50 });
  const disputes = await listDisputesForOps(db, { userId: access.userId, limit: 50 });
  const sla = await listSlaTargets(db, { userId: access.userId });

  return (
    <DashboardShell
      area="ops"
      staffMode={staffMode}
      title={t('inboxTitle')}
      lede={t('inboxLede')}
      userName={identity.userName}
      userEmail={identity.userEmail}
      organizationName={identity.organizationName}
      unreadNotificationCount={identity.unreadNotificationCount}
    >
      <FormMessage error={query.error} notice={query.notice} />

      <form method="get" className="journey-form dash-panel mb-6">
        <div className="field">
          <label htmlFor="status">{t('status')}</label>
          <select id="status" name="status" defaultValue={query.status ?? ''}>
            <option value="">{t('filterAll')}</option>
            <option value="NEW">{t('statusNew')}</option>
            <option value="ASSIGNED">{t('statusAssigned')}</option>
            <option value="IN_PROGRESS">{t('statusInProgress')}</option>
            <option value="ESCALATED">{t('statusEscalated')}</option>
            <option value="RESOLVED">{t('statusResolved')}</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="priority">{t('priority')}</label>
          <select id="priority" name="priority" defaultValue={query.priority ?? ''}>
            <option value="">{t('filterAll')}</option>
            <option value="LOW">{t('priorityLow')}</option>
            <option value="NORMAL">{t('priorityNormal')}</option>
            <option value="HIGH">{t('priorityHigh')}</option>
            <option value="URGENT">{t('priorityUrgent')}</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="team">{t('team')}</label>
          <select id="team" name="team" defaultValue={query.team ?? ''}>
            <option value="">{t('filterAll')}</option>
            <option value="customer_support">{t('teamCustomerSupport')}</option>
            <option value="provider_support">{t('teamProviderSupport')}</option>
            <option value="technical_support">{t('teamTechnicalSupport')}</option>
            <option value="finance_support">{t('teamFinanceSupport')}</option>
            <option value="operations">{t('teamOperations')}</option>
            <option value="dispute_resolution">{t('teamDisputeResolution')}</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="q">{t('search')}</label>
          <input id="q" name="q" defaultValue={query.q ?? ''} />
        </div>
        <label>
          <input type="checkbox" name="unassigned" value="1" defaultChecked={query.unassigned === '1'} /> {t('unassignedOnly')}
        </label>
        <button type="submit" className="primary">{t('applyFilters')}</button>
      </form>

      <section>
        <h2>{t('supportTitle')}</h2>
        {tickets.status !== 'ok' || tickets.rows.length === 0 ? (
          <p className="muted">{t('emptyTickets')}</p>
        ) : (
          <ul className="stack-list">
            {tickets.rows.map((ticket) => {
              const statusLabels: Record<string, string> = {
                NEW: t('statusNew'),
                ASSIGNED: t('statusAssigned'),
                IN_PROGRESS: t('statusInProgress'),
                ESCALATED: t('statusEscalated'),
                RESOLVED: t('statusResolved')
              };
              const priorityLabels: Record<string, string> = {
                LOW: t('priorityLow'),
                NORMAL: t('priorityNormal'),
                HIGH: t('priorityHigh'),
                URGENT: t('priorityUrgent')
              };
              return (
                <li key={ticket.id}>
                  <Link href={`/support/${ticket.id}`} className="text-link">{ticket.title}</Link>
                  <span className="muted">
                    {' '}
                    — {statusLabels[ticket.status] ?? ticket.status} · {priorityLabels[ticket.priority] ?? ticket.priority}
                    {ticket.categorySlug ? ` · ${ticket.categorySlug.replaceAll('_', ' ')}` : ''}
                    {ticket.assigneeUserId ? '' : ` · ${t('unassigned')}`}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="mt-8">
        <h2>{t('messagesTitle')}</h2>
        {conversations.status !== 'ok' || conversations.rows.length === 0 ? (
          <p className="muted">{t('emptyMessages')}</p>
        ) : (
          <ul className="stack-list">
            {conversations.rows.map((conversation) => {
              const typeLabels: Record<string, string> = {
                INTERNAL_OPERATIONS: t('conversationInternal'),
                BUYER_PROVIDER: t('conversationBuyerProvider'),
                SUPPORT: t('conversationSupport')
              };
              return (
                <li key={conversation.id}>
                  <Link href={`/messages/${conversation.id}`} className="text-link">
                    {typeLabels[conversation.type] ?? conversation.type.replaceAll('_', ' ')}
                  </Link>
                  <span className="muted"> — {conversation.status} · {conversation.subject || t('untitled')}</span>
                </li>
              );
            })}
          </ul>
        )}
        <form action={createOpsConversationAction} className="journey-form dash-panel mt-4">
          <input type="hidden" name="type" value="INTERNAL_OPERATIONS" />
          <div className="field">
            <label htmlFor="organizationId">{t('organizationId')}</label>
            <input id="organizationId" name="organizationId" required />
          </div>
          <div className="field">
            <label htmlFor="subject">{t('ticketTitle')}</label>
            <input id="subject" name="subject" required defaultValue={t('internalOpsNoteDefault')} />
          </div>
          <button type="submit" className="button ghost">{t('startInternalConversation')}</button>
        </form>
      </section>

      <section className="mt-8">
        <h2>{t('disputesTitle')}</h2>
        {disputes.status !== 'ok' || disputes.rows.length === 0 ? (
          <p className="muted">{t('emptyDisputes')}</p>
        ) : (
          <ul className="stack-list">
            {disputes.rows.map((dispute) => {
              const categoryLabels: Record<string, string> = {
                general_complaint: t('disputeCat.general_complaint'),
                payment_dispute: t('disputeCat.payment_dispute'),
                quality_dispute: t('disputeCat.quality_dispute'),
                delivery_dispute: t('disputeCat.delivery_dispute'),
                fraud_concern: t('disputeCat.fraud_concern')
              };
              return (
                <li key={dispute.id}>
                  <Link href={`/disputes/${dispute.id}`} className="text-link">
                    {categoryLabels[dispute.category] ?? dispute.category}
                  </Link>
                  <span className="muted"> — {dispute.status}</span>
                </li>
              );
            })}
          </ul>
        )}
        <form action={openDisputeAction} className="journey-form dash-panel mt-4">
          <div className="field">
            <label htmlFor="category">{t('category')}</label>
            <select id="category" name="category" defaultValue="general_complaint">
              <option value="general_complaint">{t('disputeCat.general_complaint')}</option>
              <option value="payment_dispute">{t('disputeCat.payment_dispute')}</option>
              <option value="quality_dispute">{t('disputeCat.quality_dispute')}</option>
              <option value="delivery_dispute">{t('disputeCat.delivery_dispute')}</option>
              <option value="fraud_concern">{t('disputeCat.fraud_concern')}</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="description">{t('description')}</label>
            <textarea id="description" name="description" required rows={3} />
          </div>
          <button type="submit" className="primary">{t('openDispute')}</button>
        </form>
      </section>

      <section className="mt-8">
        <h2>{t('slaTargets')}</h2>
        <form action={upsertSlaTargetAction} className="journey-form dash-panel mb-4">
          <div className="field">
            <label htmlFor="slaPriority">{t('priority')}</label>
            <select id="slaPriority" name="priority" defaultValue="NORMAL">
              <option value="LOW">{t('priorityLow')}</option>
              <option value="NORMAL">{t('priorityNormal')}</option>
              <option value="HIGH">{t('priorityHigh')}</option>
              <option value="URGENT">{t('priorityUrgent')}</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="firstResponseHours">{t('firstResponseHours')}</label>
            <input id="firstResponseHours" name="firstResponseHours" type="number" required defaultValue="24" />
          </div>
          <div className="field">
            <label htmlFor="resolutionHours">{t('resolutionHours')}</label>
            <input id="resolutionHours" name="resolutionHours" type="number" required defaultValue="72" />
          </div>
          <button type="submit" className="primary">{t('updateSla')}</button>
        </form>
        {sla.status !== 'ok' ? (
          <p className="muted">{t('slaUnknown')}</p>
        ) : (
          <ul className="stack-list">
            {sla.rows.map((row) => {
              const priorityLabels: Record<string, string> = {
                LOW: t('priorityLow'),
                NORMAL: t('priorityNormal'),
                HIGH: t('priorityHigh'),
                URGENT: t('priorityUrgent')
              };
              return (
                <li key={row.id}>
                  {t('slaRow', {
                    priority: priorityLabels[row.priority] ?? row.priority,
                    first: row.firstResponseHours,
                    resolve: row.resolutionHours
                  })}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </DashboardShell>
  );
}
