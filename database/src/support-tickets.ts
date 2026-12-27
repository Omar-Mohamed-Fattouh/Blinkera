import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import {
  canTransitionSupportTicket,
  measureSupportSla,
  type SupportTeam,
  type SupportTicketPriority,
  type SupportTicketStatus
} from '@blinkera/domain/support-tickets';
import { authorizeOrganizationAction, authorizePlatformAction } from './access';
import { createConversation, postConversationMessage } from './conversations';
import { createOrganizationNotifications } from './notifications';
import {
  organization,
  slaTargets,
  supportTicketEvents,
  supportTickets,
  ticketCategories
} from './schema';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

export async function listTicketCategories<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(db: Database<TQueryResult, TFullSchema, TSchema>) {
  return db
    .select()
    .from(ticketCategories)
    .where(eq(ticketCategories.active, true))
    .orderBy(asc(ticketCategories.sortOrder));
}

export async function createSupportTicket<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    organizationId: string;
    title: string;
    categorySlug: string;
    subcategorySlug?: string | null;
    description: string;
    priority?: SupportTicketPriority;
    projectId?: string | null;
    opportunityId?: string | null;
    proposalId?: string | null;
    agreementId?: string | null;
    commerceTransactionId?: string | null;
    preferredContactMethod?: string;
  }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'support:ticket:create'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const title = input.title.trim();
  const description = input.description.trim();
  if (!title || title.length > 200 || !description || description.length > 4000) {
    return { status: 'invalid' as const, reason: 'Title and description are required.' };
  }

  const [requesterOrg] = await db.select({ kind: organization.kind })
    .from(organization).where(eq(organization.id, input.organizationId)).limit(1);
  const conversation = await createConversation(db, {
    userId: input.userId,
    type: 'SUPPORT_TICKET',
    subject: title,
    organizationId: input.organizationId,
    projectId: input.projectId,
    opportunityId: input.opportunityId,
    proposalId: input.proposalId,
    agreementId: input.agreementId,
    status: 'open',
    participants: [
      { userId: input.userId, organizationId: input.organizationId, participantRole: requesterOrg?.kind === 'provider' ? 'provider' : 'buyer' }
    ]
  });
  if (conversation.status !== 'ok') {
    return { status: 'failed' as const };
  }

  const [ticket] = await db
    .insert(supportTickets)
    .values({
      conversationId: conversation.conversation.id,
      title,
      categorySlug: input.categorySlug,
      subcategorySlug: input.subcategorySlug ?? null,
      description,
      status: 'NEW',
      priority: input.priority ?? 'NORMAL',
      requesterUserId: input.userId,
      requesterOrganizationId: input.organizationId,
      projectId: input.projectId ?? null,
      opportunityId: input.opportunityId ?? null,
      proposalId: input.proposalId ?? null,
      agreementId: input.agreementId ?? null,
      commerceTransactionId: input.commerceTransactionId ?? null,
      preferredContactMethod: input.preferredContactMethod ?? 'in_app'
    })
    .returning();

  if (!ticket) {
    return { status: 'failed' as const };
  }

  await db.insert(supportTicketEvents).values({
    ticketId: ticket.id,
    actorUserId: input.userId,
    previousStatus: null,
    newStatus: 'NEW',
    reason: 'Ticket created',
    visibility: 'customer_visible'
  });

  await postConversationMessage(db, {
    userId: input.userId,
    conversationId: conversation.conversation.id,
    organizationId: input.organizationId,
    body: description,
    visibility: 'customer_visible',
    isSystemEvent: false
  });

  await createOrganizationNotifications(db, {
    organizationId: input.organizationId,
    kind: 'support_ticket_created',
    title: 'Support ticket created',
    body: title.slice(0, 160),
    href: `/support/${ticket.id}`
  });

  return { status: 'ok' as const, ticket, conversationId: conversation.conversation.id };
}

export async function listSupportTicketsForOrganization<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; organizationId: string; statuses?: SupportTicketStatus[] }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'support:ticket:read'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const rows = input.statuses?.length
    ? await db
        .select()
        .from(supportTickets)
        .where(and(
          eq(supportTickets.requesterOrganizationId, input.organizationId),
          inArray(supportTickets.status, input.statuses)
        ))
        .orderBy(desc(supportTickets.updatedAt))
    : await db
        .select()
        .from(supportTickets)
        .where(eq(supportTickets.requesterOrganizationId, input.organizationId))
        .orderBy(desc(supportTickets.updatedAt));

  return { status: 'ok' as const, rows };
}

export async function listSupportTicketsForOps<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    statuses?: SupportTicketStatus[];
    priorities?: SupportTicketPriority[];
    team?: SupportTeam | null;
    categorySlug?: string | null;
    projectId?: string | null;
    unassignedOnly?: boolean;
    assigneeUserId?: string | null;
    query?: string | null;
    limit?: number | null;
  }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'support:ticket:read'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  let rows = await db
    .select()
    .from(supportTickets)
    .orderBy(desc(supportTickets.updatedAt));

  if (input.statuses?.length) {
    rows = rows.filter((row) => input.statuses!.includes(row.status as SupportTicketStatus));
  }
  if (input.priorities?.length) {
    rows = rows.filter((row) => input.priorities!.includes(row.priority as SupportTicketPriority));
  }
  if (input.unassignedOnly) {
    rows = rows.filter((row) => !row.assigneeUserId);
  }
  if (input.assigneeUserId) {
    rows = rows.filter((row) => row.assigneeUserId === input.assigneeUserId);
  }
  if (input.team) {
    rows = rows.filter((row) => row.team === input.team);
  }
  if (input.categorySlug) {
    rows = rows.filter((row) => row.categorySlug === input.categorySlug);
  }
  if (input.projectId) {
    rows = rows.filter((row) => row.projectId === input.projectId);
  }
  if (input.query?.trim()) {
    const q = input.query.trim().toLowerCase();
    rows = rows.filter(
        (row) => row.title.toLowerCase().includes(q) || row.description.toLowerCase().includes(q)
      );
  }

  // Apply the limit after filtering so older matching tickets remain searchable.
  if (input.limit !== null) {
    rows = rows.slice(0, Math.min(input.limit ?? 100, 200));
  }
  return { status: 'ok' as const, rows };
}

export async function listSlaTargets<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(db: Database<TQueryResult, TFullSchema, TSchema>, input: { userId: string }) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'support:ticket:read'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }
  const rows = await db.select().from(slaTargets).orderBy(asc(slaTargets.priority));
  return { status: 'ok' as const, rows };
}

export async function upsertSlaTarget<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    priority: SupportTicketPriority;
    firstResponseHours: number;
    resolutionHours: number;
  }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'support:ticket:act'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }
  if (
    !Number.isFinite(input.firstResponseHours) ||
    !Number.isFinite(input.resolutionHours) ||
    input.firstResponseHours <= 0 ||
    input.resolutionHours <= 0
  ) {
    return { status: 'invalid' as const };
  }

  const [existing] = await db
    .select()
    .from(slaTargets)
    .where(eq(slaTargets.priority, input.priority))
    .limit(1);

  if (existing) {
    const [row] = await db
      .update(slaTargets)
      .set({
        firstResponseHours: Math.round(input.firstResponseHours),
        resolutionHours: Math.round(input.resolutionHours),
        active: true,
        updatedByUserId: input.userId,
        updatedAt: new Date()
      })
      .where(eq(slaTargets.id, existing.id))
      .returning();
    return { status: 'ok' as const, target: row };
  }

  const [row] = await db
    .insert(slaTargets)
    .values({
      priority: input.priority,
      firstResponseHours: Math.round(input.firstResponseHours),
      resolutionHours: Math.round(input.resolutionHours),
      updatedByUserId: input.userId
    })
    .returning();
  return { status: 'ok' as const, target: row };
}

export async function getSupportTicketDetail<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; ticketId: string; organizationId?: string | null }
) {
  const [ticket] = await db
    .select()
    .from(supportTickets)
    .where(eq(supportTickets.id, input.ticketId))
    .limit(1);
  if (!ticket) {
    return { status: 'not_found' as const };
  }

  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'support:ticket:read'
  });
  if (!staff) {
    if (!input.organizationId || ticket.requesterOrganizationId !== input.organizationId) {
      return { status: 'forbidden' as const };
    }
    const membership = await authorizeOrganizationAction(db, {
      userId: input.userId,
      organizationId: input.organizationId,
      permission: 'support:ticket:read'
    });
    if (!membership) {
      return { status: 'forbidden' as const };
    }
  }

  const events = await db
    .select()
    .from(supportTicketEvents)
    .where(eq(supportTicketEvents.ticketId, ticket.id))
    .orderBy(asc(supportTicketEvents.createdAt));

  const visibleEvents = staff
    ? events
    : events.filter((event) => event.visibility === 'customer_visible');

  const sla = measureSupportSla({
    priority: ticket.priority as SupportTicketPriority,
    createdAt: ticket.createdAt,
    firstResponseAt: ticket.firstResponseAt,
    resolvedAt: ticket.resolvedAt
  });

  return { status: 'ok' as const, ticket, events: visibleEvents, sla, isStaff: Boolean(staff) };
}

export async function transitionSupportTicket<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    ticketId: string;
    newStatus: SupportTicketStatus;
    reason?: string;
    visibility?: 'customer_visible' | 'internal';
    assigneeUserId?: string | null;
    team?: SupportTeam | null;
    priority?: SupportTicketPriority;
  }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'support:ticket:act'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const [ticket] = await db
    .select()
    .from(supportTickets)
    .where(eq(supportTickets.id, input.ticketId))
    .limit(1);
  if (!ticket) {
    return { status: 'not_found' as const };
  }

  const from = ticket.status as SupportTicketStatus;
  if (!canTransitionSupportTicket(from, input.newStatus)) {
    return { status: 'invalid' as const, reason: `Cannot transition from ${from} to ${input.newStatus}.` };
  }

  const now = new Date();
  const [updated] = await db
    .update(supportTickets)
    .set({
      status: input.newStatus,
      assigneeUserId: input.assigneeUserId === undefined ? ticket.assigneeUserId : input.assigneeUserId,
      team: input.team === undefined ? ticket.team : input.team,
      priority: input.priority ?? ticket.priority,
      firstResponseAt:
        ticket.firstResponseAt ??
        (['OPEN', 'ASSIGNED', 'IN_PROGRESS'].includes(input.newStatus) ? now : null),
      resolvedAt: input.newStatus === 'RESOLVED' ? now : ticket.resolvedAt,
      closedAt: input.newStatus === 'CLOSED' ? now : ticket.closedAt,
      updatedAt: now
    })
    .where(eq(supportTickets.id, ticket.id))
    .returning();

  await db.insert(supportTicketEvents).values({
    ticketId: ticket.id,
    actorUserId: input.userId,
    previousStatus: from,
    newStatus: input.newStatus,
    reason: input.reason?.trim() || null,
    visibility: input.visibility ?? 'customer_visible'
  });

  await createOrganizationNotifications(db, {
    organizationId: ticket.requesterOrganizationId,
    kind: 'support_ticket_updated',
    title: 'Support ticket updated',
    body: `${ticket.title} → ${input.newStatus}`.slice(0, 160),
    href: `/support/${ticket.id}`
  });

  return { status: 'ok' as const, ticket: updated };
}
