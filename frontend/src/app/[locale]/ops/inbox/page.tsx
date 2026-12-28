import { pageMetadata } from '@/lib/seo';
import {
  ChatBubbleLeftRightIcon,
  ClockIcon,
  ExclamationTriangleIcon,
  FunnelIcon,
  LifebuoyIcon,
  PlusCircleIcon
} from '@heroicons/react/24/outline';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import {
  listConversationsForOps,
  listOrganizationsForMessaging
} from '@blinkera/database/conversations';
import { listDisputesForOps } from '@blinkera/database/disputes';
import { listSlaTargets, listSupportTicketsForOps } from '@blinkera/database/support-tickets';
import { resolvePlatformStaffNavMode } from '@blinkera/domain/authorization';
import type {
  SupportTicketPriority,
  SupportTicketStatus,
  SupportTeam
} from '@blinkera/domain/support-tickets';
import { FormMessage } from '@/components/AuthShell';
import { DashboardShell } from '@/components/DashboardShell';
import {
  ExecutiveCard,
  ExecutiveEmpty,
  ExecutiveHero,
  ExecutiveKpiCard,
  ExecutiveTabs,
  StatusPill
} from '@/components/executive/ExecutiveUi';
import { Link } from '@/i18n/navigation';
import { humanizeCode } from '@/lib/format-human';
import {
  createOpsConversationAction,
  openDisputeAction,
  upsertSlaTargetAction
} from '@/lib/server/cfm-actions';
import { readDashboardIdentity } from '@/lib/server/dashboard';
import { requirePlatformSupportWorkspace } from '@/lib/server/workspace-guard';

export const dynamic = 'force-dynamic';

type InboxTab = 'tickets' | 'conversations' | 'disputes' | 'sla';

function parseInboxTab(raw?: string): InboxTab {
  if (raw === 'conversations' || raw === 'disputes' || raw === 'sla') return raw;
  return 'tickets';
}

export default async function OpsInboxPage({
  params,
  searchParams
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    error?: string;
    notice?: string;
    tab?: string;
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
  const activeTab = parseInboxTab(query.tab);
  const access = await requirePlatformSupportWorkspace('/ops/inbox');
  const staffMode = resolvePlatformStaffNavMode(access.role);
  const identity = await readDashboardIdentity();
  if (!identity) {
    throw new Error('No identity');
  }

  const db = getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
  const [tickets, conversations, messagingOrgs, disputes, sla] = await Promise.all([
    listSupportTicketsForOps(db, {
      userId: access.userId,
      statuses: query.status ? [query.status as SupportTicketStatus] : undefined,
      priorities: query.priority ? [query.priority as SupportTicketPriority] : undefined,
      team: query.team ? (query.team as SupportTeam) : null,
      categorySlug: query.category || null,
      unassignedOnly: query.unassigned === '1',
      query: query.q || null,
      limit: null
    }),
    listConversationsForOps(db, { userId: access.userId, limit: null }),
    listOrganizationsForMessaging(db, { userId: access.userId }),
    listDisputesForOps(db, { userId: access.userId, limit: null }),
    listSlaTargets(db, { userId: access.userId })
  ]);

  const ticketRows = tickets.status === 'ok' ? tickets.rows : [];
  const convRows = conversations.status === 'ok' ? conversations.rows : [];
  const disputeRows = disputes.status === 'ok' ? disputes.rows : [];
  const slaRows = sla.status === 'ok' ? sla.rows : [];
  const unassignedCount = ticketRows.filter((row) => !row.assigneeUserId).length;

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
  const typeLabels: Record<string, string> = {
    INTERNAL_OPERATIONS: t('conversationInternal'),
    BUYER_PROVIDER: t('conversationBuyerProvider'),
    SUPPORT: t('conversationSupport')
  };
  const disputeCategoryLabels: Record<string, string> = {
    general_complaint: t('disputeCat.general_complaint'),
    payment_dispute: t('disputeCat.payment_dispute'),
    quality_dispute: t('disputeCat.quality_dispute'),
    delivery_dispute: t('disputeCat.delivery_dispute'),
    fraud_concern: t('disputeCat.fraud_concern')
  };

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
      hero={false}
      pageHead={false}
    >
      <FormMessage error={query.error} notice={query.notice} />

      <ExecutiveHero
        eyebrow="Operations & Support Desk"
        title={t('inboxTitle')}
        subtitle={t('inboxLede')}
        actions={
          <Link
            href="/messages"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-[13px] font-semibold text-[#18442e] no-underline shadow-xs hover:bg-emerald-50 transition"
          >
            <ChatBubbleLeftRightIcon className="h-4 w-4" />
            <span>{t('messagesTitle')}</span>
          </Link>
        }
      />

      {/* Always-visible 4-card Support KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <ExecutiveKpiCard
          label={t('supportTitle')}
          value={ticketRows.length}
          hint={unassignedCount > 0 ? `${unassignedCount} ${t('unassigned')}` : 'All tickets triaged'}
          icon={<LifebuoyIcon className="h-4.5 w-4.5" />}
          tone={unassignedCount > 0 ? 'amber' : 'emerald'}
          href="/ops/inbox?tab=tickets"
        />
        <ExecutiveKpiCard
          label={t('messagesTitle')}
          value={convRows.length}
          hint="Active client & internal threads"
          icon={<ChatBubbleLeftRightIcon className="h-4.5 w-4.5" />}
          tone="sky"
          href="/ops/inbox?tab=conversations"
        />
        <ExecutiveKpiCard
          label={t('disputesTitle')}
          value={disputeRows.length}
          hint="Escalations & formal claims"
          icon={<ExclamationTriangleIcon className="h-4.5 w-4.5" />}
          tone={disputeRows.length > 0 ? 'rose' : 'slate'}
          href="/ops/inbox?tab=disputes"
        />
        <ExecutiveKpiCard
          label={t('slaTargets')}
          value={slaRows.length}
          hint="Response & resolution policies"
          icon={<ClockIcon className="h-4.5 w-4.5" />}
          tone="indigo"
          href="/ops/inbox?tab=sla"
        />
      </div>

      {/* Crystal-clear 4-tab navigation */}
      <ExecutiveTabs
        activeId={activeTab}
        tabs={[
          {
            id: 'tickets',
            label: t('supportTitle'),
            href: '/ops/inbox?tab=tickets',
            icon: <LifebuoyIcon className="h-4 w-4" />,
            badge: ticketRows.length,
            description:
              'Filter, triage, and assign incoming support tickets across customer, provider, technical, and finance teams.'
          },
          {
            id: 'conversations',
            label: t('messagesTitle'),
            href: '/ops/inbox?tab=conversations',
            icon: <ChatBubbleLeftRightIcon className="h-4 w-4" />,
            badge: convRows.length,
            description:
              'Browse live platform threads or open a new internal operations conversation with any organization.'
          },
          {
            id: 'disputes',
            label: t('disputesTitle'),
            href: '/ops/inbox?tab=disputes',
            icon: <ExclamationTriangleIcon className="h-4 w-4" />,
            badge: disputeRows.length,
            description:
              'Inspect formal payment, quality, or delivery disputes and log new dispute cases for resolution.'
          },
          {
            id: 'sla',
            label: t('slaTargets'),
            href: '/ops/inbox?tab=sla',
            icon: <ClockIcon className="h-4 w-4" />,
            badge: slaRows.length,
            description:
              'Configure first-response and resolution hour targets by ticket priority level.'
          }
        ]}
      />

      {/* TAB 1: Support Tickets */}
      {activeTab === 'tickets' ? (
        <div className="space-y-5">
          <ExecutiveCard title={t('applyFilters')} icon={<FunnelIcon className="h-4.5 w-4.5" />}>
            <form method="get" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
              <input type="hidden" name="tab" value="tickets" />
              <div className="field !m-0">
                <label htmlFor="status" className="text-xs font-semibold text-slate-600">
                  {t('status')}
                </label>
                <select id="status" name="status" defaultValue={query.status ?? ''}>
                  <option value="">{t('filterAll')}</option>
                  <option value="NEW">{t('statusNew')}</option>
                  <option value="ASSIGNED">{t('statusAssigned')}</option>
                  <option value="IN_PROGRESS">{t('statusInProgress')}</option>
                  <option value="ESCALATED">{t('statusEscalated')}</option>
                  <option value="RESOLVED">{t('statusResolved')}</option>
                </select>
              </div>
              <div className="field !m-0">
                <label htmlFor="priority" className="text-xs font-semibold text-slate-600">
                  {t('priority')}
                </label>
                <select id="priority" name="priority" defaultValue={query.priority ?? ''}>
                  <option value="">{t('filterAll')}</option>
                  <option value="LOW">{t('priorityLow')}</option>
                  <option value="NORMAL">{t('priorityNormal')}</option>
                  <option value="HIGH">{t('priorityHigh')}</option>
                  <option value="URGENT">{t('priorityUrgent')}</option>
                </select>
              </div>
              <div className="field !m-0">
                <label htmlFor="team" className="text-xs font-semibold text-slate-600">
                  {t('team')}
                </label>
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
              <div className="field !m-0">
                <label htmlFor="q" className="text-xs font-semibold text-slate-600">
                  {t('search')}
                </label>
                <input id="q" name="q" type="text" defaultValue={query.q ?? ''} placeholder="Search tickets..." />
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    name="unassigned"
                    value="1"
                    defaultChecked={query.unassigned === '1'}
                    className="accent-[#18442e]"
                  />
                  <span>{t('unassignedOnly')}</span>
                </label>
                <button type="submit" className="primary">
                  {t('applyFilters')}
                </button>
              </div>
            </form>
          </ExecutiveCard>

          <ExecutiveCard
            title={t('supportTitle')}
            badge={ticketRows.length}
            icon={<LifebuoyIcon className="h-5 w-5" />}
            flush
          >
            {ticketRows.length === 0 ? (
              <ExecutiveEmpty
                icon={<LifebuoyIcon className="h-5 w-5" />}
                title={t('emptyTickets')}
                description="Incoming buyer and provider support tickets will appear here for triage and SLA tracking."
              />
            ) : (
              <div className="divide-y divide-slate-100">
                {ticketRows.map((ticket) => (
                  <div
                    key={ticket.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-slate-50/70 transition"
                  >
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/support/${ticket.id}`}
                        className="text-[14px] font-semibold text-slate-900 hover:text-[#18442e] no-underline block truncate"
                      >
                        {ticket.title}
                      </Link>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        {ticket.categorySlug ? (
                          <span>{humanizeCode(ticket.categorySlug)}</span>
                        ) : null}
                        {!ticket.assigneeUserId ? (
                          <span className="text-amber-700 font-semibold">· {t('unassigned')}</span>
                        ) : null}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <StatusPill label={priorityLabels[ticket.priority] ?? humanizeCode(ticket.priority)} />
                      <StatusPill label={statusLabels[ticket.status] ?? humanizeCode(ticket.status)} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </ExecutiveCard>
        </div>
      ) : null}

      {/* TAB 2: Conversations */}
      {activeTab === 'conversations' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <ExecutiveCard
            title={t('messagesTitle')}
            badge={convRows.length}
            icon={<ChatBubbleLeftRightIcon className="h-5 w-5" />}
            action={
              <Link href="/messages" className="text-xs font-semibold text-[#18442e] no-underline hover:underline">
                Open Live Chat →
              </Link>
            }
            flush
            className="xl:col-span-7"
          >
            {convRows.length === 0 ? (
              <ExecutiveEmpty
                icon={<ChatBubbleLeftRightIcon className="h-5 w-5" />}
                title={t('emptyMessages')}
              />
            ) : (
              <div className="divide-y divide-slate-100">
                {convRows.map((conversation) => (
                  <Link
                    key={conversation.id}
                    href={`/messages/${conversation.id}`}
                    className="flex items-center justify-between gap-3 px-5 py-4 hover:bg-slate-50/70 transition no-underline"
                  >
                    <div className="min-w-0">
                      <div className="text-[14px] font-semibold text-slate-900 truncate">
                        {conversation.subject || t('untitled')}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {typeLabels[conversation.type] ?? humanizeCode(conversation.type)}
                      </div>
                    </div>
                    <StatusPill label={humanizeCode(conversation.status)} />
                  </Link>
                ))}
              </div>
            )}
          </ExecutiveCard>

          <ExecutiveCard
            title={t('startInternalConversation')}
            subtitle="Initiate a tracked operations thread with a buyer or provider workspace."
            icon={<PlusCircleIcon className="h-5 w-5" />}
            className="xl:col-span-5"
          >
            <form action={createOpsConversationAction} className="space-y-3.5">
              <div className="field !m-0">
                <label htmlFor="organizationId" className="text-xs font-semibold text-slate-600">
                  {t('organizationId')}
                </label>
                <select id="organizationId" name="organizationId" required defaultValue="">
                  <option value="" disabled>
                    Select organization...
                  </option>
                  {messagingOrgs.rows.map((org) => (
                    <option key={org.id} value={org.id}>
                      {org.name} ({humanizeCode(org.kind)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="field !m-0">
                <label htmlFor="subject" className="text-xs font-semibold text-slate-600">
                  {t('ticketTitle')}
                </label>
                <input
                  id="subject"
                  name="subject"
                  type="text"
                  required
                  defaultValue={t('internalOpsNoteDefault')}
                />
              </div>
              <div className="field !m-0">
                <label htmlFor="opsBody" className="text-xs font-semibold text-slate-600">
                  {t('replyLabel')}
                </label>
                <textarea id="opsBody" name="body" rows={3} />
              </div>
              <button type="submit" className="primary w-full">
                {t('startInternalConversation')}
              </button>
            </form>
          </ExecutiveCard>
        </div>
      ) : null}

      {/* TAB 3: Disputes */}
      {activeTab === 'disputes' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <ExecutiveCard
            title={t('disputesTitle')}
            badge={disputeRows.length}
            icon={<ExclamationTriangleIcon className="h-5 w-5" />}
            flush
            className="xl:col-span-7"
          >
            {disputeRows.length === 0 ? (
              <ExecutiveEmpty
                icon={<ExclamationTriangleIcon className="h-5 w-5" />}
                title={t('emptyDisputes')}
                description="No active payment, quality, or delivery disputes."
              />
            ) : (
              <div className="divide-y divide-slate-100">
                {disputeRows.map((dispute) => (
                  <Link
                    key={dispute.id}
                    href={`/disputes/${dispute.id}`}
                    className="flex items-center justify-between gap-3 px-5 py-4 hover:bg-slate-50 transition no-underline"
                  >
                    <span className="text-sm font-semibold text-slate-900">
                      {disputeCategoryLabels[dispute.category] ?? humanizeCode(dispute.category)}
                    </span>
                    <StatusPill label={humanizeCode(dispute.status)} />
                  </Link>
                ))}
              </div>
            )}
          </ExecutiveCard>

          <ExecutiveCard
            title={t('openDispute')}
            subtitle="Open a formal dispute case for compliance and operations review."
            icon={<PlusCircleIcon className="h-5 w-5" />}
            className="xl:col-span-5"
          >
            <form action={openDisputeAction} className="space-y-3.5">
              <div className="field !m-0">
                <label htmlFor="category" className="text-xs font-semibold text-slate-600">
                  {t('category')}
                </label>
                <select id="category" name="category" defaultValue="general_complaint">
                  <option value="general_complaint">{t('disputeCat.general_complaint')}</option>
                  <option value="payment_dispute">{t('disputeCat.payment_dispute')}</option>
                  <option value="quality_dispute">{t('disputeCat.quality_dispute')}</option>
                  <option value="delivery_dispute">{t('disputeCat.delivery_dispute')}</option>
                  <option value="fraud_concern">{t('disputeCat.fraud_concern')}</option>
                </select>
              </div>
              <div className="field !m-0">
                <label htmlFor="description" className="text-xs font-semibold text-slate-600">
                  {t('description')}
                </label>
                <textarea id="description" name="description" required rows={4} />
              </div>
              <button type="submit" className="primary w-full">
                {t('openDispute')}
              </button>
            </form>
          </ExecutiveCard>
        </div>
      ) : null}

      {/* TAB 4: SLA Targets */}
      {activeTab === 'sla' ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          <ExecutiveCard
            title={t('slaTargets')}
            subtitle="Active response and resolution guarantees across priority tiers."
            badge={slaRows.length}
            icon={<ClockIcon className="h-5 w-5" />}
            className="xl:col-span-7"
          >
            {sla.status !== 'ok' ? (
              <ExecutiveEmpty title={t('slaUnknown')} />
            ) : slaRows.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {slaRows.map((row) => (
                  <div
                    key={row.id}
                    className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4"
                  >
                    <div className="mb-2">
                      <StatusPill label={priorityLabels[row.priority] ?? humanizeCode(row.priority)} />
                    </div>
                    <div className="text-xs text-slate-700 leading-relaxed">
                      {t('slaRow', {
                        priority: priorityLabels[row.priority] ?? humanizeCode(row.priority),
                        first: row.firstResponseHours,
                        resolve: row.resolutionHours
                      })}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <ExecutiveEmpty title="No SLA targets configured yet." />
            )}
          </ExecutiveCard>

          <ExecutiveCard
            title={t('updateSla')}
            subtitle="Adjust response or resolution hours for any priority tier."
            icon={<ClockIcon className="h-5 w-5" />}
            className="xl:col-span-5"
          >
            <form action={upsertSlaTargetAction} className="space-y-3.5">
              <div className="field !m-0">
                <label htmlFor="slaPriority" className="text-xs font-semibold text-slate-600">
                  {t('priority')}
                </label>
                <select id="slaPriority" name="priority" defaultValue="NORMAL">
                  <option value="LOW">{t('priorityLow')}</option>
                  <option value="NORMAL">{t('priorityNormal')}</option>
                  <option value="HIGH">{t('priorityHigh')}</option>
                  <option value="URGENT">{t('priorityUrgent')}</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="field !m-0">
                  <label htmlFor="firstResponseHours" className="text-xs font-semibold text-slate-600">
                    {t('firstResponseHours')}
                  </label>
                  <input
                    id="firstResponseHours"
                    name="firstResponseHours"
                    type="number"
                    required
                    defaultValue="24"
                  />
                </div>
                <div className="field !m-0">
                  <label htmlFor="resolutionHours" className="text-xs font-semibold text-slate-600">
                    {t('resolutionHours')}
                  </label>
                  <input
                    id="resolutionHours"
                    name="resolutionHours"
                    type="number"
                    required
                    defaultValue="72"
                  />
                </div>
              </div>
              <button type="submit" className="primary w-full">
                {t('updateSla')}
              </button>
            </form>
          </ExecutiveCard>
        </div>
      ) : null}
    </DashboardShell>
  );
}

export const generateMetadata = pageMetadata('/ops/inbox');
