import { and, asc, count, desc, eq, gt, inArray, isNotNull, isNull, ne, or, sql } from 'drizzle-orm';
import type { TablesRelationalConfig } from 'drizzle-orm/relations';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import {
  canDownloadMessageAttachment,
  canExternalParticipantSeeMessage,
  canPostToConversationStatus,
  evaluateChatUnlock,
  type ConversationParticipantRole,
  type ConversationStatus,
  type ConversationType,
  type MessageVisibility
} from '@blinkera/domain/conversations';
import { sanitizeOpportunityText } from '@blinkera/domain/provider-commercial';
import { authorizeOrganizationAction, authorizePlatformAction } from './access';
import { createOrganizationNotifications } from './notifications';
import {
  agreements,
  chatUnlockPolicies,
  commerceTransactions,
  conversationMessages,
  conversationParticipants,
  conversations,
  conversationUserStates,
  member,
  messageAttachments,
  messageReactions,
  messageReads,
  messageReports,
  messageStars,
  negotiationThreads,
  opportunities,
  organization,
  paymentIntents,
  projects,
  providerOpportunityRequirements,
  proposals,
  supportTicketEvents,
  supportTickets,
  user,
  userPresence,
  userProfiles
} from './schema';
import { isCommerceTransactionActive, isCommerceTransactionTerminal } from '@blinkera/domain/commerce-transactions';
import { isPaymentSettled, type PaymentStatus } from '@blinkera/domain/payments';
import type { CommerceTransactionStatus } from '@blinkera/domain/commerce-transactions';

type Database<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
> = PgDatabase<TQueryResult, TFullSchema, TSchema>;

async function loadConversationAccess<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; conversationId: string; organizationId?: string | null }
) {
  const [conversation] = await db
    .select()
    .from(conversations)
    .where(eq(conversations.id, input.conversationId))
    .limit(1);
  if (!conversation) {
    return { status: 'not_found' as const };
  }

  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'conversation:moderate'
  });
  if (staff) {
    return {
      status: 'ok' as const,
      conversation,
      isStaff: true,
      isExternal: false,
      canPost: canPostToConversationStatus(conversation.status as ConversationStatus)
        && (conversation.type !== 'BUYER_PROVIDER_TRANSACTION' || conversation.unlockCanPost || conversation.status === 'open'),
      canSeeInternal: true
    };
  }

  const orgId = input.organizationId;
  if (!orgId) {
    // Personal conversations are available only to their direct participants.
    if (
      conversation.organizationId !== null ||
      conversation.counterpartyOrganizationId !== null ||
      conversation.type === 'INTERNAL_OPERATIONS' ||
      conversation.type === 'BUYER_PROVIDER_TRANSACTION'
    ) {
      return { status: 'forbidden' as const };
    }
    const [directParticipant] = await db
      .select({ id: conversationParticipants.id })
      .from(conversationParticipants)
      .where(and(
        eq(conversationParticipants.conversationId, conversation.id),
        eq(conversationParticipants.userId, input.userId)
      ))
      .limit(1);
    if (!directParticipant) {
      return { status: 'forbidden' as const };
    }
    if (conversation.status === 'locked') {
      return { status: 'locked' as const, conversation };
    }
    return {
      status: 'ok' as const,
      conversation,
      isStaff: false,
      isExternal: true,
      canPost: canPostToConversationStatus(conversation.status as ConversationStatus),
      canSeeInternal: false
    };
  }

  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: orgId,
    permission: 'conversation:read'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const isParty =
    conversation.organizationId === orgId ||
    conversation.counterpartyOrganizationId === orgId;

  const [participant] = await db
    .select()
    .from(conversationParticipants)
    .where(and(
      eq(conversationParticipants.conversationId, conversation.id),
      or(
        eq(conversationParticipants.userId, input.userId),
        eq(conversationParticipants.organizationId, orgId)
      )
    ))
    .limit(1);

  if (!isParty && !participant) {
    return { status: 'forbidden' as const };
  }

  if (conversation.type === 'INTERNAL_OPERATIONS') {
    return { status: 'forbidden' as const };
  }

  if (conversation.type === 'BUYER_PROVIDER_TRANSACTION') {
    if (!conversation.unlockAllowed && conversation.status === 'locked') {
      return { status: 'locked' as const, conversation };
    }
  }

  const canPostBase = canPostToConversationStatus(conversation.status as ConversationStatus);
  const canPost =
    canPostBase &&
    (conversation.type !== 'BUYER_PROVIDER_TRANSACTION' || conversation.unlockCanPost) &&
    Boolean(
      await authorizeOrganizationAction(db, {
        userId: input.userId,
        organizationId: orgId,
        permission: 'conversation:post'
      })
    );

  return {
    status: 'ok' as const,
    conversation,
    isStaff: false,
    isExternal: true,
    canPost,
    canSeeInternal: false
  };
}

export async function createConversation<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    type: ConversationType;
    subject?: string;
    organizationId?: string | null;
    counterpartyOrganizationId?: string | null;
    projectId?: string | null;
    opportunityId?: string | null;
    proposalId?: string | null;
    agreementId?: string | null;
    sourceNegotiationThreadId?: string | null;
    status?: ConversationStatus;
    participants?: Array<{
      userId?: string | null;
      organizationId?: string | null;
      participantRole: ConversationParticipantRole;
    }>;
  }
) {
  const [row] = await db
    .insert(conversations)
    .values({
      type: input.type,
      status: input.status ?? (input.type === 'BUYER_PROVIDER_TRANSACTION' ? 'locked' : 'open'),
      subject: input.subject ?? '',
      organizationId: input.organizationId ?? null,
      counterpartyOrganizationId: input.counterpartyOrganizationId ?? null,
      projectId: input.projectId ?? null,
      opportunityId: input.opportunityId ?? null,
      proposalId: input.proposalId ?? null,
      agreementId: input.agreementId ?? null,
      sourceNegotiationThreadId: input.sourceNegotiationThreadId ?? null,
      createdByUserId: input.userId
    })
    .returning();

  if (!row) {
    return { status: 'failed' as const };
  }

  if (input.participants?.length) {
    await db.insert(conversationParticipants).values(
      input.participants.map((participant) => ({
        conversationId: row.id,
        userId: participant.userId ?? null,
        organizationId: participant.organizationId ?? null,
        participantRole: participant.participantRole
      }))
    );
  }

  return { status: 'ok' as const, conversation: row };
}

export async function ensureNegotiationBridgeConversation<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; negotiationThreadId: string }
) {
  const [existing] = await db
    .select()
    .from(conversations)
    .where(eq(conversations.sourceNegotiationThreadId, input.negotiationThreadId))
    .limit(1);
  if (existing) {
    return { status: 'ok' as const, conversation: existing };
  }

  const [thread] = await db
    .select({
      id: negotiationThreads.id,
      proposalId: negotiationThreads.proposalId,
      status: negotiationThreads.status
    })
    .from(negotiationThreads)
    .where(eq(negotiationThreads.id, input.negotiationThreadId))
    .limit(1);
  if (!thread) {
    return { status: 'not_found' as const };
  }

  const [proposal] = await db
    .select({
      id: proposals.id,
      providerOrganizationId: proposals.providerOrganizationId,
      opportunityId: proposals.opportunityId
    })
    .from(proposals)
    .where(eq(proposals.id, thread.proposalId))
    .limit(1);
  if (!proposal) {
    return { status: 'not_found' as const };
  }

  return createConversation(db, {
    userId: input.userId,
    type: 'BUYER_PROVIDER_TRANSACTION',
    subject: 'Buyer–Provider transaction conversation',
    counterpartyOrganizationId: proposal.providerOrganizationId,
    proposalId: proposal.id,
    opportunityId: proposal.opportunityId,
    sourceNegotiationThreadId: thread.id,
    status: thread.status === 'closed' ? 'read_only' : 'locked',
    participants: [
      {
        organizationId: proposal.providerOrganizationId,
        participantRole: 'provider'
      }
    ]
  });
}

export async function listConversationsForOrganization<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; organizationId: string; limit?: number | null; query?: string | null }
) {
  const membership = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'conversation:read'
  });
  if (!membership) {
    return { status: 'forbidden' as const };
  }

  const q = input.query?.trim();
  const query = db
    .select()
    .from(conversations)
    .where(and(
      or(
        eq(conversations.organizationId, input.organizationId),
        eq(conversations.counterpartyOrganizationId, input.organizationId)
      ),
      sql`${conversations.type} <> 'INTERNAL_OPERATIONS'`,
      q
        ? or(
            sql`${conversations.subject} ilike ${`%${q}%`}`,
            sql`${conversations.type} ilike ${`%${q}%`}`
          )
        : undefined
    ))
    .orderBy(desc(conversations.updatedAt));
  const rows = input.limit === null ? await query : await query.limit(input.limit ?? 50);

  return { status: 'ok' as const, rows };
}

export async function listConversationsForOps<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; limit?: number | null }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'conversation:moderate'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const query = db
    .select()
    .from(conversations)
    .orderBy(desc(conversations.updatedAt));
  const rows = input.limit === null ? await query : await query.limit(input.limit ?? 100);

  return { status: 'ok' as const, rows };
}

export async function getConversationDetail<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; conversationId: string; organizationId?: string | null }
) {
  const access = await loadConversationAccess(db, input);
  if (access.status !== 'ok') {
    return access;
  }

  const messages = await db
    .select()
    .from(conversationMessages)
    .where(eq(conversationMessages.conversationId, access.conversation.id))
    .orderBy(asc(conversationMessages.createdAt));

  const visible = messages.filter((message) =>
    canExternalParticipantSeeMessage(
      message.visibility as MessageVisibility,
      access.isExternal
    )
  );

  const messageIds = visible.map((message) => message.id);
  const attachments = messageIds.length
    ? await db
        .select()
        .from(messageAttachments)
        .where(inArray(messageAttachments.messageId, messageIds))
    : [];

  const reads = messageIds.length
    ? await db
        .select()
        .from(messageReads)
        .where(inArray(messageReads.messageId, messageIds))
    : [];

  return {
    status: 'ok' as const,
    conversation: access.conversation,
    messages: visible,
    attachments,
    reads,
    canPost: access.canPost,
    canSeeInternal: access.canSeeInternal
  };
}

export async function postConversationMessage<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    conversationId: string;
    organizationId?: string | null;
    body: string;
    visibility?: MessageVisibility;
    isSystemEvent?: boolean;
    replyToMessageId?: string | null;
    forwardedFromMessageId?: string | null;
    durationMs?: number | null;
  }
) {
  const body = input.body.trim();
  if (!body || body.length > 4000) {
    return { status: 'invalid' as const, reason: 'Message body must be 1–4000 characters.' };
  }

  const access = await loadConversationAccess(db, input);
  if (access.status === 'locked') {
    return { status: 'locked' as const, reason: access.conversation.unlockReason ?? 'Conversation is locked.' };
  }
  if (access.status !== 'ok') {
    return access;
  }
  if (!access.canPost) {
    return { status: 'forbidden' as const, reason: 'Posting is not allowed for this conversation.' };
  }

  const visibility: MessageVisibility =
    input.visibility === 'internal' && access.canSeeInternal
      ? 'internal'
      : 'customer_visible';

  const [message] = await db
    .insert(conversationMessages)
    .values({
      conversationId: access.conversation.id,
      authorUserId: input.userId,
      visibility,
      body,
      isSystemEvent: input.isSystemEvent ?? false,
      replyToMessageId: input.replyToMessageId ?? null,
      forwardedFromMessageId: input.forwardedFromMessageId ?? null,
      durationMs: typeof input.durationMs === 'number' && input.durationMs > 0 ? Math.round(input.durationMs) : null
    })
    .returning();

  await db
    .update(conversations)
    .set({ updatedAt: new Date() })
    .where(eq(conversations.id, access.conversation.id));

  if (!input.isSystemEvent && visibility === 'customer_visible' &&
      ['SUPPORT_TICKET', 'DISPUTE_CASE'].includes(access.conversation.type)) {
    const [ticket] = await db.select().from(supportTickets)
      .where(eq(supportTickets.conversationId, access.conversation.id)).limit(1);
    if (ticket) {
      const now = new Date();
      let nextStatus: string | null = null;
      let firstResponseAt = ticket.firstResponseAt;
      if (input.userId === ticket.requesterUserId) {
        if (ticket.status === 'WAITING_FOR_CUSTOMER') nextStatus = 'IN_PROGRESS';
      } else {
        const staff = await authorizePlatformAction(db, { userId: input.userId, permission: 'support:ticket:act' });
        if (staff) {
          firstResponseAt ??= now;
          if (['NEW', 'OPEN', 'ASSIGNED', 'REOPENED'].includes(ticket.status)) nextStatus = 'IN_PROGRESS';
        }
      }
      if (nextStatus || firstResponseAt !== ticket.firstResponseAt) {
        await db.transaction(async (tx) => {
          const updated = await tx.update(supportTickets).set({
            status: nextStatus ?? ticket.status,
            firstResponseAt,
            updatedAt: now
          }).where(and(eq(supportTickets.id, ticket.id), eq(supportTickets.status, ticket.status)))
            .returning({ id: supportTickets.id });
          if (updated.length && nextStatus) {
            await tx.insert(supportTicketEvents).values({
              ticketId: ticket.id,
              actorUserId: input.userId,
              previousStatus: ticket.status,
              newStatus: nextStatus,
              reason: input.userId === ticket.requesterUserId ? 'Customer replied.' : 'Support replied to the customer.',
              visibility: 'customer_visible'
            });
          }
        });
      }
    }
  }

  // Clear typing indicator for sender & unarchive thread if archived
  await db
    .insert(userPresence)
    .values({
      userId: input.userId,
      lastSeenAt: new Date(),
      typingConversationId: null,
      typingUntil: null
    })
    .onConflictDoUpdate({
      target: userPresence.userId,
      set: {
        lastSeenAt: new Date(),
        typingConversationId: null,
        typingUntil: null
      }
    });

  const notifyOrgIds = [
    access.conversation.organizationId,
    access.conversation.counterpartyOrganizationId
  ].filter((value): value is string => Boolean(value));

  // Message unreads live on the Messages inbox badge (via message_reads), not in /notifications.
  return { status: 'ok' as const, message, notifyOrgIds };
}

export async function markConversationRead<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; conversationId: string; organizationId?: string | null }
) {
  const access = await loadConversationAccess(db, input);
  if (access.status !== 'ok') {
    return access;
  }

  // Preserve the existing receipt scope: every message in the authorized conversation.
  await db.execute(sql`
    insert into ${messageReads} ("message_id", "user_id")
    select ${conversationMessages.id}, ${input.userId}
    from ${conversationMessages}
    where ${conversationMessages.conversationId} = ${access.conversation.id}
      and not exists (
        select 1
        from ${messageReads}
        where ${messageReads.messageId} = ${conversationMessages.id}
          and ${messageReads.userId} = ${input.userId}
      )
    on conflict ("message_id", "user_id") do nothing
  `);

  return { status: 'ok' as const };
}

export async function approveBuyerProviderChatUnlock<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    conversationId: string;
    agreementRecorded?: boolean;
    initialPaymentConfirmed?: boolean;
    transactionActive?: boolean;
    transactionTerminal?: boolean;
    providerSelected?: boolean;
    proposalAccepted?: boolean;
  }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'chat:unlock'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const [conversation] = await db
    .select()
    .from(conversations)
    .where(eq(conversations.id, input.conversationId))
    .limit(1);
  if (!conversation || conversation.type !== 'BUYER_PROVIDER_TRANSACTION') {
    return { status: 'not_found' as const };
  }

  const decision = evaluateChatUnlock({
    providerSelected: input.providerSelected ?? Boolean(conversation.proposalId),
    proposalAccepted: input.proposalAccepted ?? false,
    agreementRecorded: input.agreementRecorded ?? Boolean(conversation.agreementId),
    initialPaymentConfirmed: input.initialPaymentConfirmed ?? false,
    opsApprovedUnlock: true,
    transactionActive: input.transactionActive ?? false,
    transactionTerminal: input.transactionTerminal ?? false,
    shortlistClarificationEnabled: conversation.shortlistClarificationEnabled
  });

  const nextStatus: ConversationStatus = decision.canPost
    ? 'open'
    : decision.allowed
      ? 'read_only'
      : 'locked';

  const [updated] = await db
    .update(conversations)
    .set({
      unlockAllowed: decision.allowed,
      unlockCanPost: decision.canPost,
      unlockStage: decision.stage,
      unlockReason: decision.reason,
      unlockPolicyVersion: decision.policyVersion,
      unlockApprovedByUserId: input.userId,
      unlockApprovedAt: new Date(),
      status: nextStatus,
      updatedAt: new Date()
    })
    .where(eq(conversations.id, conversation.id))
    .returning();

  if (updated?.organizationId) {
    await createOrganizationNotifications(db, {
      organizationId: updated.organizationId,
      kind: 'chat_unlocked',
      title: 'Buyer–Provider chat updated',
      body: decision.reason.slice(0, 160),
      href: `/messages/${updated.id}`
    });
  }
  if (updated?.counterpartyOrganizationId) {
    await createOrganizationNotifications(db, {
      organizationId: updated.counterpartyOrganizationId,
      kind: 'chat_unlocked',
      title: 'Buyer–Provider chat updated',
      body: decision.reason.slice(0, 160),
      href: `/messages/${updated.id}`
    });
  }

  return { status: 'ok' as const, conversation: updated, decision };
}

export async function setShortlistClarification<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; conversationId: string; enabled: boolean }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'chat:unlock'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const decision = evaluateChatUnlock({
    providerSelected: true,
    proposalAccepted: true,
    agreementRecorded: false,
    initialPaymentConfirmed: false,
    opsApprovedUnlock: false,
    transactionActive: false,
    transactionTerminal: false,
    shortlistClarificationEnabled: input.enabled
  });

  const [updated] = await db
    .update(conversations)
    .set({
      shortlistClarificationEnabled: input.enabled,
      unlockAllowed: decision.allowed,
      unlockCanPost: decision.canPost,
      unlockStage: decision.stage,
      unlockReason: decision.reason,
      unlockPolicyVersion: decision.policyVersion,
      status: decision.canPost ? 'open' : 'locked',
      updatedAt: new Date()
    })
    .where(eq(conversations.id, input.conversationId))
    .returning();

  return updated
    ? { status: 'ok' as const, conversation: updated, decision }
    : { status: 'not_found' as const };
}

const ALLOWED_ATTACHMENT_MIME = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'text/plain',
  'text/csv',
  'audio/webm',
  'audio/ogg',
  'audio/mpeg',
  'audio/mp4',
  'audio/wav',
  'audio/x-m4a',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
]);

function normalizeMimeType(raw: string): string {
  return raw.split(';')[0]?.trim().toLowerCase() ?? '';
}

export async function addMessageAttachment<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    organizationId?: string | null;
    messageId: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    storageKey: string;
  }
) {
  const normalizedMime = normalizeMimeType(input.mimeType);
  if (!ALLOWED_ATTACHMENT_MIME.has(normalizedMime) || input.sizeBytes <= 0 || input.sizeBytes > 10_485_760) {
    return { status: 'invalid' as const, reason: 'Attachment type or size not allowed.' };
  }

  const [message] = await db
    .select()
    .from(conversationMessages)
    .where(eq(conversationMessages.id, input.messageId))
    .limit(1);
  if (!message) {
    return { status: 'not_found' as const };
  }

  const access = await loadConversationAccess(db, {
    userId: input.userId,
    conversationId: message.conversationId,
    organizationId: input.organizationId
  });
  if (access.status !== 'ok' || !access.canPost) {
    return { status: 'forbidden' as const };
  }
  if (message.authorUserId !== input.userId && !access.canSeeInternal) {
    return { status: 'forbidden' as const };
  }

  const [attachment] = await db
    .insert(messageAttachments)
    .values({
      messageId: message.id,
      storageKey: input.storageKey,
      fileName: input.fileName.slice(0, 200),
      mimeType: normalizedMime,
      sizeBytes: input.sizeBytes
    })
    .returning();

  return { status: 'ok' as const, attachment };
}

export async function getMessageAttachmentForDownload<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; organizationId?: string | null; attachmentId: string }
) {
  const [attachment] = await db
    .select()
    .from(messageAttachments)
    .where(eq(messageAttachments.id, input.attachmentId))
    .limit(1);
  if (!attachment) {
    return { status: 'not_found' as const };
  }

  const [message] = await db
    .select()
    .from(conversationMessages)
    .where(eq(conversationMessages.id, attachment.messageId))
    .limit(1);
  if (!message || message.deletedAt) {
    return { status: 'not_found' as const };
  }

  const access = await loadConversationAccess(db, {
    userId: input.userId,
    conversationId: message.conversationId,
    organizationId: input.organizationId
  });
  if (access.status !== 'ok') {
    return { status: 'forbidden' as const };
  }
  if (
    !canDownloadMessageAttachment({
      conversationAccessOk: true,
      messageVisibility: message.visibility as MessageVisibility,
      viewerIsExternal: access.isExternal
    })
  ) {
    return { status: 'forbidden' as const };
  }

  return { status: 'ok' as const, attachment, message };
}

export async function reportConversationMessage<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    organizationId?: string | null;
    messageId: string;
    reason: string;
  }
) {
  const reason = input.reason.trim();
  if (!reason) {
    return { status: 'invalid' as const };
  }

  const [message] = await db
    .select()
    .from(conversationMessages)
    .where(eq(conversationMessages.id, input.messageId))
    .limit(1);
  if (!message) {
    return { status: 'not_found' as const };
  }

  const access = await loadConversationAccess(db, {
    userId: input.userId,
    conversationId: message.conversationId,
    organizationId: input.organizationId
  });
  if (access.status !== 'ok') {
    return { status: 'forbidden' as const };
  }

  const [report] = await db
    .insert(messageReports)
    .values({
      messageId: message.id,
      reporterUserId: input.userId,
      reason
    })
    .returning();

  return { status: 'ok' as const, report };
}

export async function archiveConversation<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; conversationId: string }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'conversation:moderate'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const [updated] = await db
    .update(conversations)
    .set({ status: 'archived', updatedAt: new Date() })
    .where(eq(conversations.id, input.conversationId))
    .returning();

  return updated ? { status: 'ok' as const, conversation: updated } : { status: 'not_found' as const };
}

export async function listOrganizationsForMessaging<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(db: Database<TQueryResult, TFullSchema, TSchema>, input: { userId: string }) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'conversation:moderate'
  });
  if (!staff) {
    return { status: 'forbidden' as const, rows: [] as Array<{ id: string; name: string; kind: string }> };
  }
  const rows = await db
    .select({ id: organization.id, name: organization.name, kind: organization.kind })
    .from(organization)
    .orderBy(asc(organization.kind), asc(organization.name));
  return { status: 'ok' as const, rows };
}

export async function startOrganizationOpsConversation<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    organizationId: string;
    subject: string;
    initialMessage: string;
    projectId?: string | null;
  }
) {
  const subject = input.subject.trim();
  const body = input.initialMessage.trim();
  if (subject.length < 2 || subject.length > 200) {
    return { status: 'invalid' as const, reason: 'Subject must be 2–200 characters.' };
  }
  if (!body || body.length > 4000) {
    return { status: 'invalid' as const, reason: 'Message must be 1–4000 characters.' };
  }

  const allowed = await authorizeOrganizationAction(db, {
    userId: input.userId,
    organizationId: input.organizationId,
    permission: 'conversation:post'
  });
  if (!allowed) {
    return { status: 'forbidden' as const };
  }

  const [org] = await db
    .select({ id: organization.id, kind: organization.kind })
    .from(organization)
    .where(eq(organization.id, input.organizationId))
    .limit(1);
  if (!org || (org.kind !== 'customer' && org.kind !== 'provider')) {
    return { status: 'forbidden' as const };
  }

  const type: ConversationType =
    org.kind === 'provider' ? 'PROJECT_PROVIDER_OPERATIONS' : 'PROJECT_BUYER_OPERATIONS';
  const participantRole: ConversationParticipantRole =
    org.kind === 'provider' ? 'provider' : 'buyer';

  const created = await createConversation(db, {
    userId: input.userId,
    type,
    subject,
    organizationId: org.id,
    projectId: input.projectId ?? null,
    status: 'open',
    participants: [
      { organizationId: org.id, participantRole },
      { userId: input.userId, participantRole }
    ]
  });

  if (created.conversation) {
    await postConversationMessage(db, {
      userId: input.userId,
      conversationId: created.conversation.id,
      organizationId: org.id,
      body,
      visibility: 'customer_visible'
    });
  }

  return created;
}

export async function createScopedOpsConversation<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    type?: 'PROJECT_BUYER_OPERATIONS' | 'PROJECT_PROVIDER_OPERATIONS' | 'INTERNAL_OPERATIONS';
    organizationId: string;
    subject: string;
    initialMessage?: string | null;
    projectId?: string | null;
    opportunityId?: string | null;
    proposalId?: string | null;
  }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'conversation:moderate'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const [targetOrg] = await db
    .select({ id: organization.id, kind: organization.kind })
    .from(organization)
    .where(eq(organization.id, input.organizationId))
    .limit(1);
  if (!targetOrg) {
    return { status: 'not_found' as const };
  }

  const resolvedType: 'PROJECT_BUYER_OPERATIONS' | 'PROJECT_PROVIDER_OPERATIONS' | 'INTERNAL_OPERATIONS' =
    input.type
    ?? (targetOrg.kind === 'provider'
      ? 'PROJECT_PROVIDER_OPERATIONS'
      : targetOrg.kind === 'customer'
        ? 'PROJECT_BUYER_OPERATIONS'
        : 'INTERNAL_OPERATIONS');

  const created = await createConversation(db, {
    userId: input.userId,
    type: resolvedType,
    subject: input.subject.trim() || 'Operations conversation',
    organizationId: targetOrg.id,
    projectId: input.projectId,
    opportunityId: input.opportunityId,
    proposalId: input.proposalId,
    status: 'open',
    participants: [
      {
        organizationId: targetOrg.id,
        participantRole:
          resolvedType === 'PROJECT_PROVIDER_OPERATIONS'
            ? 'provider'
            : resolvedType === 'INTERNAL_OPERATIONS'
              ? 'ops'
              : 'buyer'
      },
      { userId: input.userId, participantRole: 'ops' }
    ]
  });

  const initialBody = input.initialMessage?.trim();
  if (initialBody && created.conversation) {
    await postConversationMessage(db, {
      userId: input.userId,
      conversationId: created.conversation.id,
      body: initialBody,
      visibility: resolvedType === 'INTERNAL_OPERATIONS' ? 'internal' : 'customer_visible'
    });
  }

  return created;
}

async function loadActiveUnlockPolicy<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(db: Database<TQueryResult, TFullSchema, TSchema>) {
  const [policy] = await db
    .select()
    .from(chatUnlockPolicies)
    .where(eq(chatUnlockPolicies.active, true))
    .orderBy(desc(chatUnlockPolicies.createdAt))
    .limit(1);
  return policy ?? null;
}

export async function listChatUnlockPoliciesForOps<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(db: Database<TQueryResult, TFullSchema, TSchema>, input: { userId: string }) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'chat:unlock'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }
  const rows = await db
    .select()
    .from(chatUnlockPolicies)
    .orderBy(desc(chatUnlockPolicies.createdAt))
    .limit(20);
  return { status: 'ok' as const, rows };
}

export async function upsertActiveChatUnlockPolicy<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    version: string;
    name: string;
    requireProviderSelected: boolean;
    requireProposalAccepted: boolean;
    requireAgreementRecorded: boolean;
    requireInitialPayment: boolean;
    requireOpsApproval: boolean;
    allowShortlistClarification: boolean;
    completedReadOnly: boolean;
  }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'chat:unlock'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  await db.update(chatUnlockPolicies).set({ active: false }).where(eq(chatUnlockPolicies.active, true));

  const [policy] = await db
    .insert(chatUnlockPolicies)
    .values({
      version: input.version.slice(0, 40) || 'cfm-unlock-v1',
      name: input.name.slice(0, 120) || 'Active unlock policy',
      requireProviderSelected: input.requireProviderSelected,
      requireProposalAccepted: input.requireProposalAccepted,
      requireAgreementRecorded: input.requireAgreementRecorded,
      requireInitialPayment: input.requireInitialPayment,
      requireOpsApproval: input.requireOpsApproval,
      allowShortlistClarification: input.allowShortlistClarification,
      completedReadOnly: input.completedReadOnly,
      active: true,
      createdByUserId: input.userId
    })
    .returning();

  return { status: 'ok' as const, policy };
}

export async function syncBuyerProviderUnlockFromState<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; conversationId: string; opsApprovedUnlock?: boolean }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'chat:unlock'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const [conversation] = await db
    .select()
    .from(conversations)
    .where(eq(conversations.id, input.conversationId))
    .limit(1);
  if (!conversation || conversation.type !== 'BUYER_PROVIDER_TRANSACTION') {
    return { status: 'not_found' as const };
  }

  const [tx] = conversation.agreementId
    ? await db
        .select()
        .from(commerceTransactions)
        .where(eq(commerceTransactions.agreementId, conversation.agreementId))
        .limit(1)
    : [null];

  const payments = tx
    ? await db
        .select()
        .from(paymentIntents)
        .where(eq(paymentIntents.commerceTransactionId, tx.id))
    : [];
  const paymentConfirmed = payments.some((payment) => isPaymentSettled(payment.status as PaymentStatus));

  const policy = await loadActiveUnlockPolicy(db);
  const decision = evaluateChatUnlock({
    providerSelected: Boolean(conversation.proposalId),
    proposalAccepted: Boolean(conversation.proposalId),
    agreementRecorded: Boolean(conversation.agreementId),
    initialPaymentConfirmed: paymentConfirmed,
    opsApprovedUnlock: input.opsApprovedUnlock ?? Boolean(conversation.unlockApprovedAt),
    transactionActive: tx
      ? isCommerceTransactionActive(tx.status as CommerceTransactionStatus)
      : false,
    transactionTerminal: tx
      ? isCommerceTransactionTerminal(tx.status as CommerceTransactionStatus)
      : false,
    shortlistClarificationEnabled: conversation.shortlistClarificationEnabled,
    policy: policy
      ? {
          version: policy.version,
          requireProviderSelected: policy.requireProviderSelected,
          requireProposalAccepted: policy.requireProposalAccepted,
          requireAgreementRecorded: policy.requireAgreementRecorded,
          requireInitialPayment: policy.requireInitialPayment,
          requireOpsApproval: policy.requireOpsApproval,
          allowShortlistClarification: policy.allowShortlistClarification,
          completedReadOnly: policy.completedReadOnly
        }
      : undefined
  });

  const nextStatus: ConversationStatus = decision.canPost
    ? 'open'
    : decision.allowed
      ? 'read_only'
      : 'locked';

  const [updated] = await db
    .update(conversations)
    .set({
      unlockAllowed: decision.allowed,
      unlockCanPost: decision.canPost,
      unlockStage: decision.stage,
      unlockReason: decision.reason,
      unlockPolicyVersion: decision.policyVersion,
      status: nextStatus,
      updatedAt: new Date()
    })
    .where(eq(conversations.id, conversation.id))
    .returning();

  return { status: 'ok' as const, conversation: updated, decision };
}

function buildWelcomeCopy(kind: 'customer' | 'provider', locale: string): {
  subject: string;
  body: string;
} {
  const isAr = locale.toLowerCase().startsWith('ar');
  if (kind === 'provider') {
    if (isAr) {
      return {
        subject: 'أهلاً بك كشريك ومزود في بلينكيرا',
        body: [
          'مرحباً بك في شبكة مزودي بلينكيرا!',
          '',
          'خطوتك الأولى هي استكمال ملف شركتك ورفع المستندات التعريفية ليتم توثيق حسابك وتصلك الفرص التجارية المناسبة لتخصصك.',
          '',
          'لأي استفسار حول التوثيق أو الفرص أو العروض، اكتب لنا هنا مباشرة وسيرد عليك فريق عمليات بلينكيرا.'
        ].join('\n')
      };
    }
    return {
      subject: 'Welcome to Blinkera — Provider Onboarding',
      body: [
        'Welcome to the Blinkera Provider Network!',
        '',
        'Your first step is completing your company profile and uploading verification documents so you can receive matched business opportunities.',
        '',
        'Have a question about onboarding, verification, or proposals? Reply right here anytime and Blinkera Operations will help you directly.'
      ].join('\n')
    };
  }

  if (isAr) {
    return {
      subject: 'أهلاً بك في بلينكيرا — كيف تبدأ؟',
      body: [
        'مرحباً بك في بلينكيرا!',
        '',
        'يسعدنا انضمامك إلينا. يمكنك الآن البدء بوصف فكرتك أو احتياج مشروعك عبر مستشار الذكاء الاصطناعي (AI Discovery) أو نموذج المشروع المباشر، وسيساعدك فريقنا في هيكلة المتطلبات ومطابقتك مع أفضل المصانع والموردين المعتمدين.',
        '',
        'إذا كان لديك أي سؤال في أي وقت، اكتب لنا هنا مباشرة وسيرد عليك فريق عمليات بلينكيرا.'
      ].join('\n')
    };
  }
  return {
    subject: 'Welcome to Blinkera — Here’s how to get started',
    body: [
      'Welcome to Blinkera!',
      '',
      'We’re glad to have you here. Start by describing your business idea or sourcing need in AI Discovery (or via the direct project form) — we’ll help structure your requirements and match you with vetted manufacturers and service providers.',
      '',
      'Have a question at any point? Reply right here and the Blinkera Operations team will help you directly.'
    ].join('\n')
  };
}

const PERSONAL_BUYER_WELCOME_SUBJECTS = [
  'Welcome to Blinkera — Your getting started guide',
  'أهلاً بك في بلينكيرا — خطوات البداية'
];
const PERSONAL_PROVIDER_WELCOME_SUBJECTS = [
  'Welcome to Blinkera — Provider Onboarding',
  'أهلاً بك كشريك ومزود في بلينكيرا'
];

function isUntouchedPersonalWelcome(
  subject: string,
  messages: Array<typeof conversationMessages.$inferSelect>
): boolean {
  if (messages.length !== 1) return false;
  const m = messages[0]!;
  if (!m.isSystemEvent || m.editedAt || m.deletedAt) return false;
  if (subject === PERSONAL_BUYER_WELCOME_SUBJECTS[0]) {
    return m.body.startsWith('Welcome to Blinkera')
      && m.body.includes('2. Create your first project by describing your need in AI Discovery');
  }
  if (subject === PERSONAL_BUYER_WELCOME_SUBJECTS[1]) {
    return m.body.includes('في بلينكيرا!')
      && m.body.includes('2. ابدأ أول مشروع لك بوصف احتياجك عبر AI Discovery');
  }
  if (PERSONAL_PROVIDER_WELCOME_SUBJECTS.includes(subject)) {
    return m.body === buildWelcomeCopy('provider', 'en').body
      || m.body === buildWelcomeCopy('provider', 'ar').body;
  }
  return false;
}

/** Corrects unanswered automated buyer welcomes sent to users who are providers. */
export async function repairLegacyProviderWelcomes<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(db: Database<TQueryResult, TFullSchema, TSchema>, userId?: string) {
  const candidates = await db.selectDistinct({
    id: conversations.id,
    subject: conversations.subject,
    userId: conversationParticipants.userId
  }).from(conversations)
    .innerJoin(conversationParticipants, eq(conversationParticipants.conversationId, conversations.id))
    .innerJoin(member, eq(member.userId, conversationParticipants.userId))
    .innerJoin(organization, eq(organization.id, member.organizationId))
    .where(and(
      isNull(conversations.organizationId),
      isNull(conversations.counterpartyOrganizationId),
      eq(conversations.type, 'PROJECT_BUYER_OPERATIONS'),
      inArray(conversations.subject, PERSONAL_BUYER_WELCOME_SUBJECTS),
      eq(conversationParticipants.participantRole, 'buyer'),
      eq(organization.kind, 'provider'),
      userId ? eq(conversationParticipants.userId, userId) : undefined
    ));

  for (const candidate of candidates) {
    if (!candidate.userId) continue;
    const recipient = candidate.userId;
    await db.transaction(async (tx) => {
      const [locked] = await tx.select().from(conversations)
        .where(eq(conversations.id, candidate.id)).for('update');
      if (!locked || locked.organizationId || locked.type !== 'PROJECT_BUYER_OPERATIONS') return;
      const memberships = await tx.select({ kind: organization.kind }).from(member)
        .innerJoin(organization, eq(organization.id, member.organizationId))
        .where(eq(member.userId, recipient));
      if (!memberships.length || memberships.some((m) => m.kind !== 'provider')) return;
      const messages = await tx.select().from(conversationMessages)
        .where(eq(conversationMessages.conversationId, candidate.id));
      if (!isUntouchedPersonalWelcome(locked.subject, messages)) return;
      const copy = buildWelcomeCopy('provider', locked.subject === PERSONAL_BUYER_WELCOME_SUBJECTS[1] ? 'ar' : 'en');
      await tx.update(conversations).set({ type: 'PROJECT_PROVIDER_OPERATIONS', subject: copy.subject })
        .where(eq(conversations.id, candidate.id));
      await tx.update(conversationMessages).set({ body: copy.body })
        .where(eq(conversationMessages.id, messages[0]!.id));
      await tx.update(conversationParticipants).set({ participantRole: 'provider' })
        .where(and(
          eq(conversationParticipants.conversationId, candidate.id),
          eq(conversationParticipants.userId, recipient),
          eq(conversationParticipants.participantRole, 'buyer')
        ));
    });
  }
}

/**
 * Idempotently creates a Blinkera Welcome conversation for a Buyer or Provider organization
 * when they have no conversations yet (called on org creation and first inbox visit).
 */
export async function ensureWelcomeConversationForOrganization<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    organizationId: string;
    locale?: string;
  }
) {
  const [org] = await db
    .select({ id: organization.id, kind: organization.kind })
    .from(organization)
    .where(eq(organization.id, input.organizationId))
    .limit(1);
  if (!org || (org.kind !== 'customer' && org.kind !== 'provider')) {
    return { status: 'skipped' as const };
  }

  const [existing] = await db
    .select({ id: conversations.id })
    .from(conversations)
    .where(
      and(
        or(
          eq(conversations.organizationId, org.id),
          eq(conversations.counterpartyOrganizationId, org.id)
        ),
        sql`${conversations.type} <> 'INTERNAL_OPERATIONS'`
      )
    )
    .limit(1);
  if (org.kind === 'provider') {
    await repairLegacyProviderWelcomes(db, input.userId);
  }
  if (existing) {
    return { status: 'exists' as const, conversationId: existing.id };
  }

  // Carry an unanswered personal welcome into the user's first organization.
  const memberships = await db.select({ organizationId: member.organizationId, role: member.role })
    .from(member).where(eq(member.userId, input.userId));
  if (memberships.length === 1 && memberships[0]!.organizationId === org.id
      && memberships[0]!.role.split(',').includes('owner')) {
    const personal = await db.select({ conversation: conversations }).from(conversations)
      .innerJoin(conversationParticipants, eq(conversationParticipants.conversationId, conversations.id))
      .where(and(
        eq(conversationParticipants.userId, input.userId),
        inArray(conversationParticipants.participantRole, ['buyer', 'provider']),
        isNull(conversations.organizationId),
        isNull(conversations.counterpartyOrganizationId),
        inArray(conversations.type, ['PROJECT_BUYER_OPERATIONS', 'PROJECT_PROVIDER_OPERATIONS']),
        inArray(conversations.subject, [...PERSONAL_BUYER_WELCOME_SUBJECTS, ...PERSONAL_PROVIDER_WELCOME_SUBJECTS])
      ));
    for (const { conversation } of personal) {
      const role: ConversationParticipantRole = org.kind === 'provider' ? 'provider' : 'buyer';
      const adopted = await db.transaction(async (tx) => {
        const [locked] = await tx.select().from(conversations)
          .where(eq(conversations.id, conversation.id)).for('update');
        if (!locked || locked.organizationId) return false;
        const messages = await tx.select().from(conversationMessages)
          .where(eq(conversationMessages.conversationId, locked.id));
        if (!isUntouchedPersonalWelcome(locked.subject, messages)) return false;
        const locale = input.locale ?? (/[\u0600-\u06ff]/.test(locked.subject) ? 'ar' : 'en');
        const copy = buildWelcomeCopy(org.kind === 'provider' ? 'provider' : 'customer', locale);
        await tx.update(conversations).set({
          organizationId: org.id,
          type: org.kind === 'provider' ? 'PROJECT_PROVIDER_OPERATIONS' : 'PROJECT_BUYER_OPERATIONS',
          subject: copy.subject
        }).where(eq(conversations.id, locked.id));
        await tx.update(conversationMessages).set({ body: copy.body })
          .where(eq(conversationMessages.id, messages[0]!.id));
        await tx.update(conversationParticipants).set({ participantRole: role })
          .where(and(
            eq(conversationParticipants.conversationId, locked.id),
            eq(conversationParticipants.userId, input.userId),
            inArray(conversationParticipants.participantRole, ['buyer', 'provider'])
          ));
        await tx.insert(conversationParticipants).values({
          conversationId: locked.id,
          organizationId: org.id,
          participantRole: role
        });
        return true;
      });
      if (adopted) return { status: 'exists' as const, conversationId: conversation.id };
    }
  }

  const [platformStaff] = await db
    .select({ userId: member.userId })
    .from(member)
    .innerJoin(organization, eq(organization.id, member.organizationId))
    .innerJoin(user, eq(user.id, member.userId))
    .where(eq(organization.kind, 'platform'))
    .orderBy(sql`case when lower(${user.email}) like '%@example.com' or lower(${user.email}) like '%@%.example.com' then 1 else 0 end`, asc(member.createdAt))
    .limit(1);

  const authorUserId = platformStaff?.userId ?? input.userId;
  const copy = buildWelcomeCopy(org.kind, input.locale ?? 'en');
  const type: ConversationType =
    org.kind === 'provider' ? 'PROJECT_PROVIDER_OPERATIONS' : 'PROJECT_BUYER_OPERATIONS';
  const participantRole: ConversationParticipantRole =
    org.kind === 'provider' ? 'provider' : 'buyer';

  const created = await createConversation(db, {
    userId: authorUserId,
    type,
    subject: copy.subject,
    organizationId: org.id,
    status: 'open',
    participants: [
      { organizationId: org.id, participantRole },
      { userId: input.userId, participantRole },
      ...(platformStaff ? [{ userId: platformStaff.userId, participantRole: 'ops' as const }] : [])
    ]
  });

  if (created.conversation) {
    await db.insert(conversationMessages).values({
      conversationId: created.conversation.id,
      authorUserId,
      visibility: 'customer_visible',
      body: copy.body,
      isSystemEvent: true
    });
  }

  return { status: 'created' as const, conversationId: created.conversation?.id ?? null };
}

/**
 * Idempotently creates a personal Blinkera Welcome conversation tied directly to
 * the user (no organization required) so new buyers immediately have a welcome
 * thread in /messages addressed to them with step-by-step instructions.
 */
export async function ensureWelcomeConversationForUser<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    userName?: string | null;
    userEmail?: string | null;
    locale?: string;
    intent?: 'customer' | 'provider' | null;
  }
) {
  const memberships = await db
    .select({ id: organization.id, kind: organization.kind })
    .from(member)
    .innerJoin(organization, eq(organization.id, member.organizationId))
    .where(eq(member.userId, input.userId));
  if (memberships.length === 1) {
    const membership = memberships[0]!;
    if (membership.kind === 'platform') return { status: 'skipped' as const };
    if (membership.kind === 'customer' || membership.kind === 'provider') {
      return ensureWelcomeConversationForOrganization(db, {
        userId: input.userId,
        organizationId: membership.id,
        locale: input.locale
      });
    }
  }
  if (memberships.length > 1) return { status: 'skipped' as const };

  const [existing] = await db
    .select({ id: conversations.id })
    .from(conversations)
    .innerJoin(
      conversationParticipants,
      eq(conversationParticipants.conversationId, conversations.id)
    )
    .where(
      and(
        eq(conversationParticipants.userId, input.userId),
        isNull(conversations.organizationId),
        sql`${conversations.type} <> 'INTERNAL_OPERATIONS'`
      )
    )
    .limit(1);

  if (existing) {
    return { status: 'exists' as const, conversationId: existing.id };
  }

  const [platformStaff] = await db
    .select({ userId: member.userId })
    .from(member)
    .innerJoin(organization, eq(organization.id, member.organizationId))
    .innerJoin(user, eq(user.id, member.userId))
    .where(eq(organization.kind, 'platform'))
    .orderBy(sql`case when lower(${user.email}) like '%@example.com' or lower(${user.email}) like '%@%.example.com' then 1 else 0 end`, asc(member.createdAt))
    .limit(1);

  const authorUserId = platformStaff?.userId ?? input.userId;
  const isAr = (input.locale ?? 'en').toLowerCase().startsWith('ar');
  const displayName = input.userName?.trim() || input.userEmail?.trim() || '';
  const subject = isAr
    ? 'أهلاً بك في بلينكيرا — خطوات البداية'
    : 'Welcome to Blinkera — Your getting started guide';
  const body = isAr
    ? [
        displayName ? `أهلاً ${displayName} في بلينكيرا!` : 'أهلاً بك في بلينكيرا!',
        '',
        'يسعدنا انضمامك إلينا. إليك الخطوات البسيطة للبدء:',
        '1. كمّل بياناتك الشخصية من صفحة الملف الشخصي (/account/profile).',
        '2. ابدأ أول مشروع لك بوصف احتياجك عبر AI Discovery أو نموذج المشروع المباشر (/projects/new).',
        '3. فريق عمليات بلينكيرا سيراجع طلبك ويرشح لك أفضل الموردين والمصانع المعتمدة.',
        '',
        'لو عندك أي سؤال في أي وقت، اكتب لنا هنا مباشرة وسيرد عليك فريق بلينكيرا.'
      ].join('\n')
    : [
        displayName ? `Welcome to Blinkera, ${displayName}!` : 'Welcome to Blinkera!',
        '',
        'We are glad to have you here. Here is how to get started:',
        '1. Complete your personal details in your profile (/account/profile).',
        '2. Create your first project by describing your need in AI Discovery or the direct project form (/projects/new).',
        '3. Blinkera Operations will review your brief and match you with vetted providers.',
        '',
        'Have any questions along the way? Reply right here anytime and the Blinkera team will help you directly.'
      ].join('\n');

  const isProvider = input.intent === 'provider';
  const providerCopy = buildWelcomeCopy('provider', input.locale ?? 'en');
  const created = await createConversation(db, {
    userId: authorUserId,
    type: isProvider ? 'PROJECT_PROVIDER_OPERATIONS' : 'PROJECT_BUYER_OPERATIONS',
    subject: isProvider ? providerCopy.subject : subject,
    status: 'open',
    participants: [
      { userId: input.userId, participantRole: isProvider ? 'provider' : 'buyer' },
      ...(platformStaff ? [{ userId: platformStaff.userId, participantRole: 'ops' as const }] : [])
    ]
  });

  if (created.conversation) {
    await db.insert(conversationMessages).values({
      conversationId: created.conversation.id,
      authorUserId,
      visibility: 'customer_visible',
      body: isProvider ? providerCopy.body : body,
      isSystemEvent: true
    });
  }

  return { status: 'created' as const, conversationId: created.conversation?.id ?? null };
}

/**
 * Lists personal (organization-free) conversations where the user is a direct participant.
 */
export async function listUserDirectInbox<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string }
): Promise<{ status: 'ok'; rows: MessagingInboxItem[] }> {
  const convRows = await db
    .select({
      id: conversations.id,
      type: conversations.type,
      status: conversations.status,
      subject: conversations.subject,
      organizationId: conversations.organizationId,
      updatedAt: conversations.updatedAt
    })
    .from(conversations)
    .innerJoin(
      conversationParticipants,
      eq(conversationParticipants.conversationId, conversations.id)
    )
    .where(
      and(
        eq(conversationParticipants.userId, input.userId),
        isNull(conversations.organizationId),
        isNull(conversations.counterpartyOrganizationId),
        sql`${conversations.type} not in ('INTERNAL_OPERATIONS', 'BUYER_PROVIDER_TRANSACTION')`
      )
    )
    .orderBy(desc(conversations.updatedAt))
    .limit(50);

  if (convRows.length === 0) {
    return { status: 'ok', rows: [] };
  }

  const ids = convRows.map((c) => c.id);
  const msgRows = await db
    .select({
      conversationId: conversationMessages.conversationId,
      body: conversationMessages.body,
      createdAt: conversationMessages.createdAt,
      isSystemEvent: conversationMessages.isSystemEvent,
      deletedAt: conversationMessages.deletedAt
    })
    .from(conversationMessages)
    .where(and(
      inArray(conversationMessages.conversationId, ids),
      eq(conversationMessages.visibility, 'customer_visible')
    ))
    .orderBy(desc(conversationMessages.createdAt));

  const lastByConv = new Map<string, (typeof msgRows)[number]>();
  for (const m of msgRows) {
    if (!lastByConv.has(m.conversationId)) {
      lastByConv.set(m.conversationId, m);
    }
  }

  const rows: MessagingInboxItem[] = convRows.map((c) => {
    const last = lastByConv.get(c.id) ?? null;
    return {
      id: c.id,
      type: c.type,
      status: c.status,
      subject: c.subject,
      organizationId: null,
      organizationName: 'Blinkera Team',
      contactUserId: null,
      contactName: 'Blinkera Operations',
      contactAvatarUrl: null,
      contactOnline: true,
      contactLastSeenAt: null,
      typingNames: [],
      isBlinkeraThread: true,
      updatedAt: c.updatedAt.toISOString(),
      lastMessageBody: last ? last.body : null,
      lastMessageAt: last ? last.createdAt.toISOString() : null,
      lastMessageIsSystem: last ? Boolean(last.isSystemEvent) : false,
      lastMessageDeleted: last ? Boolean(last.deletedAt) : false,
      unreadCount: 0,
      pinnedAt: null,
      mutedUntil: null,
      archivedAt: null,
      markedUnread: false
    };
  });

  const roles = await loadConversationRoles(db, ids);
  return { status: 'ok', rows: rows.map((row) => ({ ...row, audience: roles.get(row.id)?.audience ?? 'unknown' })) };
}

/**
 * Loads a personal (organization-free) conversation thread for a direct participant.
 */
export async function getUserDirectThread<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; conversationId: string }
) {
  const [participant] = await db
    .select({ id: conversationParticipants.id })
    .from(conversationParticipants)
    .where(
      and(
        eq(conversationParticipants.conversationId, input.conversationId),
        eq(conversationParticipants.userId, input.userId)
      )
    )
    .limit(1);

  if (!participant) {
    return { status: 'not_found' as const };
  }

  const [conv] = await db
    .select()
    .from(conversations)
    .where(eq(conversations.id, input.conversationId))
    .limit(1);

  if (!conv) {
    return { status: 'not_found' as const };
  }

  const msgs = await db
    .select({
      id: conversationMessages.id,
      body: conversationMessages.body,
      authorUserId: conversationMessages.authorUserId,
      authorName: user.name,
      visibility: conversationMessages.visibility,
      isSystemEvent: conversationMessages.isSystemEvent,
      createdAt: conversationMessages.createdAt,
      editedAt: conversationMessages.editedAt,
      deletedAt: conversationMessages.deletedAt
    })
    .from(conversationMessages)
    .leftJoin(user, eq(user.id, conversationMessages.authorUserId))
    .where(eq(conversationMessages.conversationId, conv.id))
    .orderBy(asc(conversationMessages.createdAt));

  const roles = (await loadConversationRoles(
    db,
    [conv.id],
    Array.from(new Set(msgs.map((m) => m.authorUserId)))
  )).get(conv.id);

  return {
    status: 'ok' as const,
    thread: {
      conversation: {
        id: conv.id,
        type: conv.type,
        audience: roles?.audience ?? 'unknown',
        status: conv.status,
        subject: conv.subject,
        organizationId: null,
        organizationName: 'Blinkera Team',
        contactUserId: null,
        contactName: 'Blinkera Operations',
        contactAvatarUrl: null,
        contactOnline: true,
        contactLastSeenAt: null,
        typingNames: [] as string[],
        typingUsers: [] as string[],
        unlockStage: null,
        unlockReason: null,
        isBlinkeraThread: true,
        updatedAt: conv.updatedAt.toISOString(),
        lastMessageBody: msgs.length > 0 ? msgs[msgs.length - 1]!.body : null,
        lastMessageAt: msgs.length > 0 ? msgs[msgs.length - 1]!.createdAt.toISOString() : null,
        lastMessageIsSystem: msgs.length > 0 ? Boolean(msgs[msgs.length - 1]!.isSystemEvent) : false,
        lastMessageDeleted: msgs.length > 0 ? Boolean(msgs[msgs.length - 1]!.deletedAt) : false,
        unreadCount: 0,
        pinnedAt: null,
        mutedUntil: null,
        archivedAt: null,
        markedUnread: false
      },
      contact: {
        userId: null,
        name: 'Blinkera Operations',
        avatarUrl: null,
        online: true,
        lastSeenAt: null
      },
      typingNames: [] as string[],
      otherReadUpTo: null,
      dealContext: { project: null, proposal: null, agreement: null },
      pinnedMessages: [],
      canPost: true,
      canSeeInternal: false,
      messages: msgs.map((m) => ({
        id: m.id,
        body: m.body,
        authorUserId: m.authorUserId,
        authorName: m.isSystemEvent ? 'Blinkera' : m.authorName ?? 'Blinkera Operations',
        authorAvatarUrl: null,
        authorRole: (m.isSystemEvent || roles?.senderRole(m.authorUserId) === 'ops' ? 'blinkera' : 'user') as 'blinkera' | 'user',
        senderRole: roles?.senderRole(m.authorUserId, m.isSystemEvent) ?? null,
        visibility: m.visibility,
        isSystemEvent: Boolean(m.isSystemEvent),
        createdAt: m.createdAt.toISOString(),
        editedAt: m.editedAt ? m.editedAt.toISOString() : null,
        deletedAt: m.deletedAt ? m.deletedAt.toISOString() : null,
        pinnedAt: null,
        durationMs: null,
        forwardedFromMessageId: null,
        replyTo: null,
        attachments: [],
        reactions: [],
        isStarred: false,
        readCount: 1,
        deliveryStatus: 'read' as const
      }))
    }
  };
}

export type ConversationAudience = 'buyer' | 'provider' | 'both' | 'internal' | 'unknown';
export type MessageSenderRole = 'buyer' | 'provider' | 'ops' | 'system';

function organizationSide(kind: string | null | undefined): 'buyer' | 'provider' | null {
  if (kind === 'customer') return 'buyer';
  if (kind === 'provider') return 'provider';
  return null;
}

async function loadConversationRoles<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(db: Database<TQueryResult, TFullSchema, TSchema>, conversationIds: string[], extraAuthorIds: string[] = []) {
  const result = new Map<string, {
    audience: ConversationAudience;
    senderRole: (userId: string, isSystem?: boolean) => MessageSenderRole | null;
  }>();
  if (!conversationIds.length) return result;

  const convs = await db.select().from(conversations).where(inArray(conversations.id, conversationIds));
  const participants = await db.select().from(conversationParticipants)
    .where(inArray(conversationParticipants.conversationId, conversationIds));
  const userIds = Array.from(new Set([
    ...participants.map((p) => p.userId).filter((id): id is string => Boolean(id)),
    ...extraAuthorIds
  ]));
  const memberships = userIds.length
    ? await db.select({ userId: member.userId, organizationId: member.organizationId, kind: organization.kind })
      .from(member).innerJoin(organization, eq(organization.id, member.organizationId))
      .where(inArray(member.userId, userIds))
    : [];
  const orgIds = Array.from(new Set(convs.flatMap((c) => [c.organizationId, c.counterpartyOrganizationId])
    .filter((id): id is string => Boolean(id))));
  const orgs = orgIds.length
    ? await db.select({ id: organization.id, kind: organization.kind }).from(organization).where(inArray(organization.id, orgIds))
    : [];
  const orgKinds = new Map(orgs.map((o) => [o.id, o.kind]));

  for (const c of convs) {
    const parts = participants.filter((p) => p.conversationId === c.id);
    const ownSide = organizationSide(c.organizationId ? orgKinds.get(c.organizationId) : null);
    const otherSide = organizationSide(c.counterpartyOrganizationId ? orgKinds.get(c.counterpartyOrganizationId) : null);

    const personalSide = (userId: string): 'buyer' | 'provider' | null => {
      const sides = new Set(memberships.filter((m) => m.userId === userId)
        .map((m) => organizationSide(m.kind)).filter((s): s is 'buyer' | 'provider' => Boolean(s)));
      return sides.size === 1 ? [...sides][0]! : null;
    };

    let audience: ConversationAudience = 'unknown';
    if (c.type === 'BUYER_PROVIDER_TRANSACTION') audience = 'both';
    else if (c.type === 'INTERNAL_OPERATIONS') audience = 'internal';
    else if (ownSide) audience = ownSide;
    else if (c.type === 'PROJECT_PROVIDER_OPERATIONS') audience = 'provider';
    else {
      const sides = new Set<'buyer' | 'provider'>();
      for (const p of parts) {
        if (p.participantRole === 'ops' || p.participantRole === 'support' || p.participantRole === 'finance') continue;
        const side = p.userId ? personalSide(p.userId) : null;
        if (side) sides.add(side);
        else if (p.participantRole === 'buyer' || p.participantRole === 'provider') sides.add(p.participantRole);
      }
      if (sides.size > 1) audience = 'both';
      else if (sides.size === 1) audience = [...sides][0]!;
      else if (c.type === 'PROJECT_BUYER_OPERATIONS') audience = 'buyer';
    }

    result.set(c.id, {
      audience,
      senderRole(userId, isSystem = false) {
        if (isSystem) return 'system';
        const userMemberships = memberships.filter((m) => m.userId === userId);
        const explicit = parts.filter((p) => p.userId === userId);
        const inOwn = Boolean(c.organizationId && userMemberships.some((m) => m.organizationId === c.organizationId));
        const inOther = Boolean(c.counterpartyOrganizationId && userMemberships.some((m) => m.organizationId === c.counterpartyOrganizationId));
        if (inOwn && ownSide) return ownSide;
        if (inOther && otherSide) return otherSide;
        if (explicit.some((p) => ['ops', 'support', 'finance'].includes(p.participantRole))) return 'ops';
        if (!c.organizationId && explicit.length) {
          const side = personalSide(userId);
          if (side) return side;
          const role = explicit.find((p) => p.participantRole === 'buyer' || p.participantRole === 'provider')?.participantRole;
          if (role === 'buyer' || role === 'provider') return role;
        }
        if (userMemberships.some((m) => m.kind === 'platform')) return 'ops';
        return personalSide(userId);
      }
    });
  }
  return result;
}

export type MessagingInboxItem = {
  audience?: ConversationAudience;
  id: string;
  type: string;
  status: string;
  subject: string;
  organizationId: string | null;
  organizationName: string | null;
  contactUserId: string | null;
  contactName: string | null;
  contactAvatarUrl: string | null;
  contactOnline: boolean;
  contactLastSeenAt: string | null;
  typingNames: string[];
  isBlinkeraThread: boolean;
  updatedAt: string;
  lastMessageBody: string | null;
  lastMessageAt: string | null;
  lastMessageIsSystem: boolean;
  lastMessageDeleted: boolean;
  unreadCount: number;
  pinnedAt: string | null;
  mutedUntil: string | null;
  archivedAt: string | null;
  markedUnread: boolean;
};

function buildAvatarUrl(userId: string, storageKey: string | null | undefined): string | null {
  if (!storageKey) return null;
  const stamp = encodeURIComponent(storageKey.slice(-24));
  return `/api/account/avatar?userId=${encodeURIComponent(userId)}&v=${stamp}`;
}

const ONLINE_WINDOW_MS = 60_000;

async function loadUnreadCountsByConversation<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; isStaff: boolean },
  conversationIds: string[]
): Promise<Map<string, number>> {
  if (conversationIds.length === 0) return new Map();
  const rows = await db
    .select({
      conversationId: conversationMessages.conversationId,
      unreadCount: count()
    })
    .from(conversationMessages)
    .leftJoin(messageReads, and(
      eq(messageReads.messageId, conversationMessages.id),
      eq(messageReads.userId, input.userId)
    ))
    .where(and(
      inArray(conversationMessages.conversationId, conversationIds),
      input.isStaff ? undefined : eq(conversationMessages.visibility, 'customer_visible'),
      ne(conversationMessages.authorUserId, input.userId),
      isNull(conversationMessages.deletedAt),
      isNull(messageReads.id)
    ))
    .groupBy(conversationMessages.conversationId);
  return new Map(rows.map((row) => [row.conversationId, Number(row.unreadCount)]));
}

export async function listMessagingInbox<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    organizationId: string;
    isStaff: boolean;
    limit?: number | null;
  }
): Promise<{ status: 'ok'; rows: MessagingInboxItem[] } | { status: 'forbidden'; rows: [] }> {
  const base = input.isStaff
    ? await listConversationsForOps(db, { userId: input.userId, limit: input.limit === undefined ? 80 : input.limit })
    : await listConversationsForOrganization(db, {
        userId: input.userId,
        organizationId: input.organizationId,
        limit: input.limit === undefined ? 80 : input.limit
      });

  if (base.status !== 'ok') {
    return { status: 'forbidden', rows: [] };
  }
  if (base.rows.length === 0) {
    return { status: 'ok', rows: [] };
  }

  const convIds = base.rows.map((r) => r.id);
  const orgIds = Array.from(
    new Set(base.rows.map((r) => r.organizationId).filter((id): id is string => Boolean(id)))
  );
  const now = new Date();

  const latestMessage = db
    .select({
      id: conversationMessages.id,
      conversationId: conversationMessages.conversationId,
      authorUserId: conversationMessages.authorUserId,
      visibility: conversationMessages.visibility,
      body: conversationMessages.body,
      isSystemEvent: conversationMessages.isSystemEvent,
      deletedAt: conversationMessages.deletedAt,
      createdAt: conversationMessages.createdAt
    })
    .from(conversationMessages)
    .where(and(
      eq(conversationMessages.conversationId, conversations.id),
      input.isStaff ? undefined : eq(conversationMessages.visibility, 'customer_visible')
    ))
    .orderBy(desc(conversationMessages.createdAt))
    .limit(1)
    .as('latest_message');

  const [orgRows, orgMembers, msgRows, userStates, typingRows, unreadByConv] = await Promise.all([
    orgIds.length
      ? db
          .select({ id: organization.id, name: organization.name, kind: organization.kind })
          .from(organization)
          .where(inArray(organization.id, orgIds))
      : Promise.resolve([] as Array<{ id: string; name: string; kind: string }>),
    orgIds.length
      ? db
          .select({
            organizationId: member.organizationId,
            userId: user.id,
            userName: user.name,
            avatarStorageKey: userProfiles.avatarStorageKey
          })
          .from(member)
          .innerJoin(user, eq(user.id, member.userId))
          .leftJoin(userProfiles, eq(userProfiles.userId, user.id))
          .where(inArray(member.organizationId, orgIds))
      : Promise.resolve(
          [] as Array<{
            organizationId: string;
            userId: string;
            userName: string;
            avatarStorageKey: string | null;
          }>
        ),
    db
      .select({
        id: latestMessage.id,
        conversationId: latestMessage.conversationId,
        authorUserId: latestMessage.authorUserId,
        visibility: latestMessage.visibility,
        body: latestMessage.body,
        isSystemEvent: latestMessage.isSystemEvent,
        deletedAt: latestMessage.deletedAt,
        createdAt: latestMessage.createdAt
      })
      .from(conversations)
      .innerJoinLateral(latestMessage, sql`true`)
      .where(inArray(conversations.id, convIds)),
    db
      .select()
      .from(conversationUserStates)
      .where(
        and(
          eq(conversationUserStates.userId, input.userId),
          inArray(conversationUserStates.conversationId, convIds)
        )
      ),
    db
      .select({
        userId: userPresence.userId,
        typingConversationId: userPresence.typingConversationId,
        userName: user.name
      })
      .from(userPresence)
      .innerJoin(user, eq(user.id, userPresence.userId))
      .where(
        and(
          inArray(userPresence.typingConversationId, convIds),
          gt(userPresence.typingUntil, now)
        )
      ),
    loadUnreadCountsByConversation(db, input, convIds)
  ]);

  const orglessConvIds = base.rows.filter((r) => !r.organizationId).map((r) => r.id);
  const directParticipantByConv = new Map<
    string,
    { userId: string; userName: string; avatarStorageKey: string | null }
  >();
  if (orglessConvIds.length > 0) {
    const directRows = await db
      .select({
        conversationId: conversationParticipants.conversationId,
        userId: user.id,
        userName: user.name,
        avatarStorageKey: userProfiles.avatarStorageKey,
        participantRole: conversationParticipants.participantRole
      })
      .from(conversationParticipants)
      .innerJoin(user, eq(user.id, conversationParticipants.userId))
      .leftJoin(userProfiles, eq(userProfiles.userId, user.id))
      .where(inArray(conversationParticipants.conversationId, orglessConvIds));
    for (const d of directRows) {
      if (d.participantRole !== 'ops' && !directParticipantByConv.has(d.conversationId)) {
        directParticipantByConv.set(d.conversationId, {
          userId: d.userId,
          userName: d.userName,
          avatarStorageKey: d.avatarStorageKey ?? null
        });
      }
    }
  }

  const contactUserIds = Array.from(
    new Set([
      ...orgMembers.map((m) => m.userId),
      ...Array.from(directParticipantByConv.values()).map((d) => d.userId)
    ])
  );
  const presenceRows = contactUserIds.length
    ? await db
        .select({
          userId: userPresence.userId,
          lastSeenAt: userPresence.lastSeenAt
        })
        .from(userPresence)
        .where(inArray(userPresence.userId, contactUserIds))
    : [];
  const presenceByUser = new Map(presenceRows.map((p) => [p.userId, p.lastSeenAt]));
  const stateByConv = new Map(userStates.map((s) => [s.conversationId, s]));

  const typingByConv = new Map<string, string[]>();
  for (const t of typingRows) {
    if (t.userId === input.userId || !t.typingConversationId) continue;
    const list = typingByConv.get(t.typingConversationId) ?? [];
    list.push(t.userName);
    typingByConv.set(t.typingConversationId, list);
  }

  const orgById = new Map(orgRows.map((o) => [o.id, o]));
  const primaryMemberByOrg = new Map<
    string,
    { userId: string; userName: string; avatarStorageKey: string | null }
  >();
  for (const m of orgMembers) {
    if (!primaryMemberByOrg.has(m.organizationId)) {
      primaryMemberByOrg.set(m.organizationId, {
        userId: m.userId,
        userName: m.userName,
        avatarStorageKey: m.avatarStorageKey
      });
    }
  }

  const visibleMsgs = msgRows.filter((m) =>
    canExternalParticipantSeeMessage(m.visibility as MessageVisibility, !input.isStaff)
  );
  const lastByConv = new Map<string, (typeof visibleMsgs)[number]>();
  for (const m of visibleMsgs) {
    if (!lastByConv.has(m.conversationId)) {
      lastByConv.set(m.conversationId, m);
    }
  }

  const conversationRoles = await loadConversationRoles(db, convIds);
  const nowMs = Date.now();
  const enriched: MessagingInboxItem[] = base.rows.map((row) => {
    const last = lastByConv.get(row.id);
    const ts = last?.createdAt ?? row.updatedAt;
    const orgInfo = row.organizationId ? orgById.get(row.organizationId) ?? null : null;
    const primaryContact = row.organizationId
      ? primaryMemberByOrg.get(row.organizationId) ?? null
      : directParticipantByConv.get(row.id) ?? null;
    const state = stateByConv.get(row.id);
    const isBlinkeraThread =
      !input.isStaff
      && (row.type === 'PROJECT_BUYER_OPERATIONS'
        || row.type === 'PROJECT_PROVIDER_OPERATIONS'
        || row.type === 'SUPPORT_TICKET'
        || row.type === 'DISPUTE_CASE');

    const lastSeen = !isBlinkeraThread && primaryContact ? presenceByUser.get(primaryContact.userId) ?? null : null;
    const contactOnline = isBlinkeraThread
      ? true
      : Boolean(lastSeen && nowMs - lastSeen.getTime() <= ONLINE_WINDOW_MS);

    const rawUnread = unreadByConv.get(row.id) ?? 0;
    const markedUnread = Boolean(state?.markedUnread);

    return {
      id: row.id,
      type: row.type,
      audience: conversationRoles.get(row.id)?.audience ?? 'unknown',
      status: row.status,
      subject: row.subject,
      organizationId: row.organizationId,
      organizationName: orgInfo?.name ?? null,
      contactUserId: isBlinkeraThread ? null : primaryContact?.userId ?? null,
      contactName: isBlinkeraThread ? 'Blinkera' : primaryContact?.userName ?? orgInfo?.name ?? null,
      contactAvatarUrl: isBlinkeraThread
        ? null
        : primaryContact
          ? buildAvatarUrl(primaryContact.userId, primaryContact.avatarStorageKey)
          : null,
      contactOnline,
      contactLastSeenAt: lastSeen ? lastSeen.toISOString() : null,
      typingNames: typingByConv.get(row.id) ?? [],
      isBlinkeraThread,
      updatedAt: ts.toISOString(),
      lastMessageBody: last ? (last.deletedAt ? null : last.body) : null,
      lastMessageAt: last ? last.createdAt.toISOString() : null,
      lastMessageIsSystem: Boolean(last?.isSystemEvent),
      lastMessageDeleted: Boolean(last?.deletedAt),
      unreadCount: rawUnread > 0 ? rawUnread : markedUnread ? 1 : 0,
      pinnedAt: state?.pinnedAt ? state.pinnedAt.toISOString() : null,
      mutedUntil: state?.mutedUntil ? state.mutedUntil.toISOString() : null,
      archivedAt: state?.archivedAt ? state.archivedAt.toISOString() : null,
      markedUnread
    };
  });

  enriched.sort((a, b) => {
    const aPinned = a.pinnedAt ? 1 : 0;
    const bPinned = b.pinnedAt ? 1 : 0;
    if (aPinned !== bPinned) return bPinned - aPinned;
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });
  return { status: 'ok', rows: enriched };
}

export async function countUnreadMessagesForUser<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    organizationId: string;
    isStaff: boolean;
  }
): Promise<number> {
  const base = input.isStaff
    ? await listConversationsForOps(db, { userId: input.userId, limit: 60 })
    : await listConversationsForOrganization(db, {
        userId: input.userId,
        organizationId: input.organizationId,
        limit: 60
      });
  if (base.status !== 'ok' || base.rows.length === 0) {
    return 0;
  }

  const conversationIds = base.rows.map((row) => row.id);
  const userStates = await db
    .select({
      conversationId: conversationUserStates.conversationId,
      archivedAt: conversationUserStates.archivedAt,
      markedUnread: conversationUserStates.markedUnread
    })
    .from(conversationUserStates)
    .where(and(
      eq(conversationUserStates.userId, input.userId),
      inArray(conversationUserStates.conversationId, conversationIds)
    ));
  const stateByConv = new Map(userStates.map((state) => [state.conversationId, state]));
  const activeIds = conversationIds.filter((id) => !stateByConv.get(id)?.archivedAt);
  const unreadByConv = await loadUnreadCountsByConversation(db, input, activeIds);

  return activeIds.reduce((sum, id) => {
    const unread = unreadByConv.get(id) ?? 0;
    return sum + (unread > 0 ? unread : stateByConv.get(id)?.markedUnread ? 1 : 0);
  }, 0);
}

export type MessagingThreadMessage = {
  id: string;
  authorUserId: string;
  authorName: string;
  authorAvatarUrl: string | null;
  authorRole: 'blinkera' | 'user';
  senderRole?: MessageSenderRole | null;
  visibility: string;
  body: string;
  isSystemEvent: boolean;
  createdAt: string;
  editedAt: string | null;
  deletedAt: string | null;
  pinnedAt: string | null;
  durationMs: number | null;
  forwardedFromMessageId: string | null;
  replyTo: {
    id: string;
    authorName: string;
    body: string;
    isDeleted: boolean;
  } | null;
  reactions: Array<{
    emoji: string;
    count: number;
    reactedByMe: boolean;
  }>;
  isStarred: boolean;
  readCount: number;
  attachments: Array<{
    id: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
  }>;
};

export type MessagingDealContext = {
  project: {
    id: string;
    title: string;
    status: string;
    budget: string | null;
    buyerServiceFeeStatus: string | null;
  } | null;
  proposal: {
    id: string;
    status: string;
    currentVersion: number;
  } | null;
  agreement: {
    id: string;
    status: string;
  } | null;
};

export type MessagingThreadPayload = {
  conversation: {
    id: string;
    type: string;
    audience?: ConversationAudience;
    status: string;
    subject: string;
    organizationId: string | null;
    organizationName: string | null;
    contactUserId: string | null;
    contactName: string | null;
    contactAvatarUrl: string | null;
    contactOnline: boolean;
    contactLastSeenAt: string | null;
    typingUsers: string[];
    isBlinkeraThread: boolean;
    unlockStage: string | null;
    unlockReason: string | null;
    pinnedAt: string | null;
    mutedUntil: string | null;
    archivedAt: string | null;
    markedUnread: boolean;
  };
  dealContext: MessagingDealContext;
  pinnedMessages: Array<{
    id: string;
    authorName: string;
    body: string;
    createdAt: string;
  }>;
  canPost: boolean;
  canSeeInternal: boolean;
  messages: MessagingThreadMessage[];
};

export async function getMessagingThread<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    conversationId: string;
    organizationId?: string | null;
  }
): Promise<
  | { status: 'ok'; thread: MessagingThreadPayload }
  | { status: 'locked'; reason: string | null }
  | { status: 'not_found' | 'forbidden' }
> {
  const detail = await getConversationDetail(db, input);
  if (detail.status === 'locked') {
    return { status: 'locked', reason: detail.conversation.unlockReason ?? null };
  }
  if (detail.status !== 'ok') {
    return { status: detail.status };
  }

  await markConversationRead(db, input);

  // Clear markedUnread flag when user opens thread
  await db
    .update(conversationUserStates)
    .set({ markedUnread: false, updatedAt: new Date() })
    .where(
      and(
        eq(conversationUserStates.conversationId, detail.conversation.id),
        eq(conversationUserStates.userId, input.userId),
        eq(conversationUserStates.markedUnread, true)
      )
    );

  const msgIds = detail.messages.map((m) => m.id);
  const authorIds = Array.from(new Set(detail.messages.map((m) => m.authorUserId)));
  const now = new Date();

  const [
    authorRows,
    orgRows,
    orgMembers,
    reactionRows,
    starRows,
    userStateRows,
    typingRows,
    projectRows,
    proposalRows,
    agreementRows
  ] = await Promise.all([
    authorIds.length
      ? db
          .select({
            id: user.id,
            name: user.name,
            avatarStorageKey: userProfiles.avatarStorageKey
          })
          .from(user)
          .leftJoin(userProfiles, eq(userProfiles.userId, user.id))
          .where(inArray(user.id, authorIds))
      : Promise.resolve([] as Array<{ id: string; name: string; avatarStorageKey: string | null }>),
    detail.conversation.organizationId
      ? db
          .select({ name: organization.name })
          .from(organization)
          .where(eq(organization.id, detail.conversation.organizationId))
          .limit(1)
      : Promise.resolve([] as Array<{ name: string }>),
    detail.conversation.organizationId
      ? db
          .select({
            userId: user.id,
            userName: user.name,
            avatarStorageKey: userProfiles.avatarStorageKey
          })
          .from(member)
          .innerJoin(user, eq(user.id, member.userId))
          .leftJoin(userProfiles, eq(userProfiles.userId, user.id))
          .where(eq(member.organizationId, detail.conversation.organizationId))
          .limit(1)
      : Promise.resolve([] as Array<{ userId: string; userName: string; avatarStorageKey: string | null }>),
    msgIds.length
      ? db
          .select({
            messageId: messageReactions.messageId,
            userId: messageReactions.userId,
            emoji: messageReactions.emoji
          })
          .from(messageReactions)
          .where(inArray(messageReactions.messageId, msgIds))
      : Promise.resolve([] as Array<{ messageId: string; userId: string; emoji: string }>),
    msgIds.length
      ? db
          .select({ messageId: messageStars.messageId })
          .from(messageStars)
          .where(and(eq(messageStars.userId, input.userId), inArray(messageStars.messageId, msgIds)))
      : Promise.resolve([] as Array<{ messageId: string }>),
    db
      .select()
      .from(conversationUserStates)
      .where(
        and(
          eq(conversationUserStates.conversationId, detail.conversation.id),
          eq(conversationUserStates.userId, input.userId)
        )
      )
      .limit(1),
    db
      .select({
        userId: userPresence.userId,
        userName: user.name
      })
      .from(userPresence)
      .innerJoin(user, eq(user.id, userPresence.userId))
      .where(
        and(
          eq(userPresence.typingConversationId, detail.conversation.id),
          gt(userPresence.typingUntil, now)
        )
      ),
    detail.conversation.projectId
      ? db
          .select({
            id: projects.id,
            title: projects.name,
            status: projects.status,
            budget: projects.budget,
            buyerServiceFeeStatus: projects.buyerServiceFeeStatus
          })
          .from(projects)
          .where(eq(projects.id, detail.conversation.projectId))
          .limit(1)
      : detail.conversation.proposalId
        ? db
            .select({
              id: projects.id,
              title: projects.name,
              status: projects.status,
              budget: projects.budget,
              buyerServiceFeeStatus: projects.buyerServiceFeeStatus
            })
            .from(proposals)
            .innerJoin(opportunities, eq(opportunities.id, proposals.opportunityId))
            .innerJoin(projects, eq(projects.id, opportunities.projectId))
            .where(eq(proposals.id, detail.conversation.proposalId))
            .limit(1)
        : detail.conversation.opportunityId
          ? db
              .select({
                id: projects.id,
                title: projects.name,
                status: projects.status,
                budget: projects.budget,
                buyerServiceFeeStatus: projects.buyerServiceFeeStatus
              })
              .from(opportunities)
              .innerJoin(projects, eq(projects.id, opportunities.projectId))
              .where(eq(opportunities.id, detail.conversation.opportunityId))
              .limit(1)
          : detail.conversation.agreementId
            ? db
                .select({
                  id: projects.id,
                  title: projects.name,
                  status: projects.status,
                  budget: projects.budget,
                  buyerServiceFeeStatus: projects.buyerServiceFeeStatus
                })
                .from(agreements)
                .innerJoin(proposals, eq(proposals.id, agreements.proposalId))
                .innerJoin(opportunities, eq(opportunities.id, proposals.opportunityId))
                .innerJoin(projects, eq(projects.id, opportunities.projectId))
                .where(eq(agreements.id, detail.conversation.agreementId))
                .limit(1)
        : Promise.resolve(
            [] as Array<{
              id: string;
              title: string;
              status: string;
              budget: string | null;
              buyerServiceFeeStatus: string | null;
            }>
          ),
    detail.conversation.proposalId
      ? db
          .select({
            id: proposals.id,
            status: proposals.status,
            currentVersion: proposals.currentVersion
          })
          .from(proposals)
          .where(eq(proposals.id, detail.conversation.proposalId))
          .limit(1)
      : Promise.resolve([] as Array<{ id: string; status: string; currentVersion: number }>),
    detail.conversation.agreementId
      ? db
          .select({
            id: agreements.id,
            status: agreements.status
          })
          .from(agreements)
          .where(eq(agreements.id, detail.conversation.agreementId))
          .limit(1)
      : Promise.resolve([] as Array<{ id: string; status: string }>)
  ]);

  let primaryContact: { userId: string; userName: string; avatarStorageKey: string | null } | null =
    orgMembers[0] ?? null;
  if (!primaryContact && !detail.conversation.organizationId) {
    const directRows = await db
      .select({
        userId: user.id,
        userName: user.name,
        avatarStorageKey: userProfiles.avatarStorageKey,
        participantRole: conversationParticipants.participantRole
      })
      .from(conversationParticipants)
      .innerJoin(user, eq(user.id, conversationParticipants.userId))
      .leftJoin(userProfiles, eq(userProfiles.userId, user.id))
      .where(eq(conversationParticipants.conversationId, detail.conversation.id));
    const buyerRow = directRows.find((d) => d.participantRole !== 'ops') ?? directRows[0] ?? null;
    if (buyerRow) {
      primaryContact = {
        userId: buyerRow.userId,
        userName: buyerRow.userName,
        avatarStorageKey: buyerRow.avatarStorageKey ?? null
      };
    }
  }
  let contactLastSeen: Date | null = null;
  if (primaryContact) {
    const [pres] = await db
      .select({ lastSeenAt: userPresence.lastSeenAt })
      .from(userPresence)
      .where(eq(userPresence.userId, primaryContact.userId))
      .limit(1);
    contactLastSeen = pres?.lastSeenAt ?? null;
  }

  const authorById = new Map(authorRows.map((a) => [a.id, a]));
  const attachmentsByMsg = new Map<
    string,
    Array<{ id: string; fileName: string; mimeType: string; sizeBytes: number }>
  >();
  for (const att of detail.attachments) {
    const list = attachmentsByMsg.get(att.messageId) ?? [];
    list.push({
      id: att.id,
      fileName: att.fileName,
      mimeType: att.mimeType,
      sizeBytes: att.sizeBytes
    });
    attachmentsByMsg.set(att.messageId, list);
  }
  const readsByMsg = new Map<string, number>();
  for (const rd of detail.reads) {
    readsByMsg.set(rd.messageId, (readsByMsg.get(rd.messageId) ?? 0) + 1);
  }

  const starredSet = new Set(starRows.map((s) => s.messageId));
  const reactionsByMsg = new Map<string, Map<string, { count: number; reactedByMe: boolean }>>();
  for (const r of reactionRows) {
    const emojiMap = reactionsByMsg.get(r.messageId) ?? new Map();
    const cur = emojiMap.get(r.emoji) ?? { count: 0, reactedByMe: false };
    cur.count += 1;
    if (r.userId === input.userId) cur.reactedByMe = true;
    emojiMap.set(r.emoji, cur);
    reactionsByMsg.set(r.messageId, emojiMap);
  }

  const msgById = new Map(detail.messages.map((m) => [m.id, m]));
  const userState = userStateRows[0] ?? null;

  const isBlinkeraThread =
    !detail.canSeeInternal
    && (detail.conversation.type === 'PROJECT_BUYER_OPERATIONS'
      || detail.conversation.type === 'PROJECT_PROVIDER_OPERATIONS'
      || detail.conversation.type === 'SUPPORT_TICKET'
      || detail.conversation.type === 'DISPUTE_CASE');

  const contactOnline = isBlinkeraThread
    ? true
    : Boolean(contactLastSeen && Date.now() - contactLastSeen.getTime() <= ONLINE_WINDOW_MS);

  const roles = (await loadConversationRoles(db, [detail.conversation.id], authorIds)).get(detail.conversation.id);
  const mappedMessages: MessagingThreadMessage[] = detail.messages.map((m) => {
    const author = authorById.get(m.authorUserId);
    const senderRole = roles?.senderRole(m.authorUserId, m.isSystemEvent) ?? null;
    const isBlinkeraAuthor = senderRole === 'system' || senderRole === 'ops';
    const parent = m.replyToMessageId ? msgById.get(m.replyToMessageId) : undefined;
    const parentAuthor = parent ? authorById.get(parent.authorUserId) : undefined;
    const emojiMap = reactionsByMsg.get(m.id);
    const reactions = emojiMap
      ? Array.from(emojiMap.entries()).map(([emoji, meta]) => ({
          emoji,
          count: meta.count,
          reactedByMe: meta.reactedByMe
        }))
      : [];

    return {
      id: m.id,
      authorUserId: m.authorUserId,
      authorName: m.isSystemEvent ? 'Blinkera' : author?.name ?? 'User',
      authorAvatarUrl: m.isSystemEvent
        ? null
        : buildAvatarUrl(m.authorUserId, author?.avatarStorageKey),
      authorRole: isBlinkeraAuthor ? 'blinkera' : 'user',
      senderRole,
      visibility: m.visibility,
      body: m.deletedAt ? '' : m.body,
      isSystemEvent: m.isSystemEvent,
      createdAt: m.createdAt.toISOString(),
      editedAt: m.editedAt ? m.editedAt.toISOString() : null,
      deletedAt: m.deletedAt ? m.deletedAt.toISOString() : null,
      pinnedAt: m.pinnedAt ? m.pinnedAt.toISOString() : null,
      durationMs: m.durationMs ?? null,
      forwardedFromMessageId: m.forwardedFromMessageId ?? null,
      replyTo: parent
        ? {
            id: parent.id,
            authorName: parent.isSystemEvent ? 'Blinkera' : parentAuthor?.name ?? 'User',
            body: parent.deletedAt ? '' : parent.body.slice(0, 140),
            isDeleted: Boolean(parent.deletedAt)
          }
        : null,
      reactions,
      isStarred: starredSet.has(m.id),
      readCount: readsByMsg.get(m.id) ?? 0,
      attachments: m.deletedAt ? [] : attachmentsByMsg.get(m.id) ?? []
    };
  });

  let contextProject: MessagingDealContext['project'] = null;
  const contextRow = projectRows[0];
  if (contextRow) {
    const [owner] = await db
      .select({ organizationId: projects.organizationId })
      .from(projects)
      .where(eq(projects.id, contextRow.id))
      .limit(1);
    const buyerAccess = owner && input.organizationId === owner.organizationId
      ? await authorizeOrganizationAction(db, {
          userId: input.userId,
          organizationId: owner.organizationId,
          permission: 'project:read'
        })
      : null;
    const staffAccess = detail.canSeeInternal
      ? await authorizePlatformAction(db, { userId: input.userId, permission: 'project:review' })
      : null;
    if (buyerAccess || staffAccess) {
      contextProject = contextRow;
    } else {
      let opportunityId = detail.conversation.opportunityId;
      if (detail.conversation.proposalId) {
        const [proposal] = await db
          .select({ opportunityId: proposals.opportunityId })
          .from(proposals)
          .where(eq(proposals.id, detail.conversation.proposalId))
          .limit(1);
        opportunityId = proposal?.opportunityId ?? opportunityId;
      } else if (!opportunityId && detail.conversation.agreementId) {
        const [agreement] = await db
          .select({ opportunityId: proposals.opportunityId })
          .from(agreements)
          .innerJoin(proposals, eq(proposals.id, agreements.proposalId))
          .where(eq(agreements.id, detail.conversation.agreementId))
          .limit(1);
        opportunityId = agreement?.opportunityId ?? null;
      }
      let disclosedBudget: string | null = null;
      let title = '';
      if (opportunityId) {
        const [opportunity] = await db
          .select({
            title: opportunities.title,
            projectId: opportunities.projectId,
            budgetVisible: providerOpportunityRequirements.budgetVisible,
            budgetMin: providerOpportunityRequirements.budgetMin,
            budgetMax: providerOpportunityRequirements.budgetMax,
            currency: providerOpportunityRequirements.currency
          })
          .from(opportunities)
          .leftJoin(
            providerOpportunityRequirements,
            eq(providerOpportunityRequirements.opportunityId, opportunities.id)
          )
          .where(eq(opportunities.id, opportunityId))
          .limit(1);
        if (opportunity && opportunity.projectId === contextRow.id) {
          title = sanitizeOpportunityText(opportunity.title);
          if (opportunity.budgetVisible) {
            const range = [opportunity.budgetMin, opportunity.budgetMax]
              .filter((value): value is string => value !== null)
              .filter((value, index, all) => all.indexOf(value) === index);
            if (range.length) disclosedBudget = `${range.join(' – ')} ${opportunity.currency}`.trim();
          }
        }
      }
      if (title) {
        contextProject = {
          id: contextRow.id,
          title,
          status: contextRow.status,
          budget: disclosedBudget,
          buyerServiceFeeStatus: null
        };
      }
    }
  }

  const pinnedMessages = mappedMessages
    .filter((m) => Boolean(m.pinnedAt) && !m.deletedAt)
    .map((m) => ({
      id: m.id,
      authorName: m.authorName,
      body: m.body.slice(0, 160),
      createdAt: m.createdAt
    }));

  return {
    status: 'ok',
    thread: {
      conversation: {
        id: detail.conversation.id,
        type: detail.conversation.type,
        audience: roles?.audience ?? 'unknown',
        status: detail.conversation.status,
        subject: detail.conversation.subject,
        organizationId: detail.conversation.organizationId,
        organizationName: orgRows[0]?.name ?? null,
        contactUserId: isBlinkeraThread ? null : primaryContact?.userId ?? null,
        contactName: isBlinkeraThread ? 'Blinkera' : primaryContact?.userName ?? orgRows[0]?.name ?? null,
        contactAvatarUrl: isBlinkeraThread
          ? null
          : primaryContact
            ? buildAvatarUrl(primaryContact.userId, primaryContact.avatarStorageKey)
            : null,
        contactOnline,
        contactLastSeenAt: contactLastSeen ? contactLastSeen.toISOString() : null,
        typingUsers: typingRows.filter((t) => t.userId !== input.userId).map((t) => t.userName),
        isBlinkeraThread,
        unlockStage: detail.conversation.unlockStage ?? null,
        unlockReason: detail.conversation.unlockReason ?? null,
        pinnedAt: userState?.pinnedAt ? userState.pinnedAt.toISOString() : null,
        mutedUntil: userState?.mutedUntil ? userState.mutedUntil.toISOString() : null,
        archivedAt: userState?.archivedAt ? userState.archivedAt.toISOString() : null,
        markedUnread: false
      },
      dealContext: {
        project: contextProject,
        proposal: proposalRows[0] ?? null,
        agreement: agreementRows[0] ?? null
      },
      pinnedMessages,
      canPost: detail.canPost,
      canSeeInternal: detail.canSeeInternal,
      messages: mappedMessages
    }
  };
}

export async function editConversationMessage<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    conversationId: string;
    messageId: string;
    body: string;
    organizationId?: string | null;
  }
) {
  const body = input.body.trim();
  if (!body || body.length > 4000) {
    return { status: 'invalid' as const };
  }
  const access = await loadConversationAccess(db, input);
  if (access.status !== 'ok') return access;

  const [existing] = await db
    .select()
    .from(conversationMessages)
    .where(
      and(
        eq(conversationMessages.id, input.messageId),
        eq(conversationMessages.conversationId, access.conversation.id)
      )
    )
    .limit(1);
  if (!existing || existing.deletedAt) return { status: 'not_found' as const };
  if (existing.authorUserId !== input.userId || !access.canPost) return { status: 'forbidden' as const };

  const [updated] = await db
    .update(conversationMessages)
    .set({ body, editedAt: new Date() })
    .where(eq(conversationMessages.id, existing.id))
    .returning();

  const notifyOrgIds = [
    access.conversation.organizationId,
    access.conversation.counterpartyOrganizationId
  ].filter((v): v is string => Boolean(v));

  return { status: 'ok' as const, message: updated, notifyOrgIds };
}

export async function deleteConversationMessage<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    conversationId: string;
    messageId: string;
    organizationId?: string | null;
  }
) {
  const access = await loadConversationAccess(db, input);
  if (access.status !== 'ok') return access;

  const [existing] = await db
    .select()
    .from(conversationMessages)
    .where(
      and(
        eq(conversationMessages.id, input.messageId),
        eq(conversationMessages.conversationId, access.conversation.id)
      )
    )
    .limit(1);
  if (!existing) return { status: 'not_found' as const };
  if (
    !access.canSeeInternal &&
    (existing.authorUserId !== input.userId || !access.canPost)
  ) {
    return { status: 'forbidden' as const };
  }

  await db
    .update(conversationMessages)
    .set({ deletedAt: new Date(), pinnedAt: null })
    .where(eq(conversationMessages.id, existing.id));

  const notifyOrgIds = [
    access.conversation.organizationId,
    access.conversation.counterpartyOrganizationId
  ].filter((v): v is string => Boolean(v));

  return { status: 'ok' as const, notifyOrgIds };
}

export async function toggleMessageReaction<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    conversationId: string;
    messageId: string;
    emoji: string;
    organizationId?: string | null;
  }
) {
  const emoji = input.emoji.trim().slice(0, 16);
  if (!emoji) return { status: 'invalid' as const };

  const access = await loadConversationAccess(db, input);
  if (access.status !== 'ok') return access;

  const [existing] = await db
    .select({ id: messageReactions.id })
    .from(messageReactions)
    .where(
      and(
        eq(messageReactions.messageId, input.messageId),
        eq(messageReactions.userId, input.userId),
        eq(messageReactions.emoji, emoji)
      )
    )
    .limit(1);

  let added = false;
  if (existing) {
    await db.delete(messageReactions).where(eq(messageReactions.id, existing.id));
  } else {
    await db.insert(messageReactions).values({
      messageId: input.messageId,
      userId: input.userId,
      emoji
    });
    added = true;
  }

  const notifyOrgIds = [
    access.conversation.organizationId,
    access.conversation.counterpartyOrganizationId
  ].filter((v): v is string => Boolean(v));

  return { status: 'ok' as const, added, notifyOrgIds };
}

export async function toggleMessagePin<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    conversationId: string;
    messageId: string;
    organizationId?: string | null;
  }
) {
  const access = await loadConversationAccess(db, input);
  if (access.status !== 'ok') return access;

  const [existing] = await db
    .select({ id: conversationMessages.id, pinnedAt: conversationMessages.pinnedAt })
    .from(conversationMessages)
    .where(
      and(
        eq(conversationMessages.id, input.messageId),
        eq(conversationMessages.conversationId, access.conversation.id)
      )
    )
    .limit(1);
  if (!existing) return { status: 'not_found' as const };

  const nextPinned = existing.pinnedAt ? null : new Date();
  await db
    .update(conversationMessages)
    .set({ pinnedAt: nextPinned, pinnedByUserId: nextPinned ? input.userId : null })
    .where(eq(conversationMessages.id, existing.id));

  const notifyOrgIds = [
    access.conversation.organizationId,
    access.conversation.counterpartyOrganizationId
  ].filter((v): v is string => Boolean(v));

  return { status: 'ok' as const, pinned: Boolean(nextPinned), notifyOrgIds };
}

export async function toggleMessageStar<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    conversationId: string;
    messageId: string;
    organizationId?: string | null;
  }
) {
  const access = await loadConversationAccess(db, input);
  if (access.status !== 'ok') return access;

  const [existing] = await db
    .select({ id: messageStars.id })
    .from(messageStars)
    .where(and(eq(messageStars.messageId, input.messageId), eq(messageStars.userId, input.userId)))
    .limit(1);

  if (existing) {
    await db.delete(messageStars).where(eq(messageStars.id, existing.id));
    return { status: 'ok' as const, starred: false };
  }
  await db.insert(messageStars).values({ messageId: input.messageId, userId: input.userId });
  return { status: 'ok' as const, starred: true };
}

export async function forwardConversationMessage<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    sourceConversationId: string;
    messageId: string;
    targetConversationId: string;
    organizationId?: string | null;
  }
) {
  const sourceAccess = await loadConversationAccess(db, {
    userId: input.userId,
    conversationId: input.sourceConversationId,
    organizationId: input.organizationId
  });
  if (sourceAccess.status !== 'ok') return sourceAccess;

  const [sourceMsg] = await db
    .select()
    .from(conversationMessages)
    .where(
      and(
        eq(conversationMessages.id, input.messageId),
        eq(conversationMessages.conversationId, sourceAccess.conversation.id)
      )
    )
    .limit(1);
  if (!sourceMsg || sourceMsg.deletedAt) return { status: 'not_found' as const };
  if (!canExternalParticipantSeeMessage(sourceMsg.visibility as MessageVisibility, sourceAccess.isExternal)) {
    return { status: 'not_found' as const };
  }
  if (
    sourceMsg.visibility !== 'customer_visible' ||
    sourceAccess.conversation.type === 'INTERNAL_OPERATIONS'
  ) {
    const targetAccess = await loadConversationAccess(db, {
      userId: input.userId,
      conversationId: input.targetConversationId,
      organizationId: input.organizationId
    });
    if (targetAccess.status !== 'ok') return targetAccess;
    if (!targetAccess.canSeeInternal) return { status: 'forbidden' as const };
    return postConversationMessage(db, {
      userId: input.userId,
      conversationId: input.targetConversationId,
      organizationId: input.organizationId,
      body: sourceMsg.body,
      visibility: 'internal',
      forwardedFromMessageId: sourceMsg.id
    });
  }

  return postConversationMessage(db, {
    userId: input.userId,
    conversationId: input.targetConversationId,
    organizationId: input.organizationId,
    body: sourceMsg.body,
    forwardedFromMessageId: sourceMsg.id
  });
}

export async function updateConversationUserState<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    conversationId: string;
    organizationId?: string | null;
    pinned?: boolean;
    muted?: boolean;
    archived?: boolean;
    markedUnread?: boolean;
  }
) {
  const access = await loadConversationAccess(db, input);
  if (access.status !== 'ok') return access;

  const [existing] = await db
    .select()
    .from(conversationUserStates)
    .where(
      and(
        eq(conversationUserStates.conversationId, access.conversation.id),
        eq(conversationUserStates.userId, input.userId)
      )
    )
    .limit(1);

  const now = new Date();
  const nextPinnedAt =
    input.pinned === undefined ? existing?.pinnedAt ?? null : input.pinned ? now : null;
  const nextMutedUntil =
    input.muted === undefined
      ? existing?.mutedUntil ?? null
      : input.muted
        ? new Date(now.getTime() + 100 * 365 * 86_400_000)
        : null;
  const nextArchivedAt =
    input.archived === undefined ? existing?.archivedAt ?? null : input.archived ? now : null;
  const nextMarkedUnread =
    input.markedUnread === undefined ? existing?.markedUnread ?? false : input.markedUnread;

  await db
    .insert(conversationUserStates)
    .values({
      conversationId: access.conversation.id,
      userId: input.userId,
      pinnedAt: nextPinnedAt,
      mutedUntil: nextMutedUntil,
      archivedAt: nextArchivedAt,
      markedUnread: nextMarkedUnread,
      updatedAt: now
    })
    .onConflictDoUpdate({
      target: [conversationUserStates.conversationId, conversationUserStates.userId],
      set: {
        pinnedAt: nextPinnedAt,
        mutedUntil: nextMutedUntil,
        archivedAt: nextArchivedAt,
        markedUnread: nextMarkedUnread,
        updatedAt: now
      }
    });

  return { status: 'ok' as const };
}

export async function updateConversationStatus<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    conversationId: string;
    status: ConversationStatus;
  }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'conversation:moderate'
  });
  if (!staff) return { status: 'forbidden' as const };

  const [updated] = await db
    .update(conversations)
    .set({ status: input.status, updatedAt: new Date() })
    .where(eq(conversations.id, input.conversationId))
    .returning();
  if (!updated) return { status: 'not_found' as const };

  const notifyOrgIds = [updated.organizationId, updated.counterpartyOrganizationId].filter(
    (v): v is string => Boolean(v)
  );
  return { status: 'ok' as const, conversation: updated, notifyOrgIds };
}

export async function touchUserPresence<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    typingConversationId?: string | null;
    isTyping?: boolean;
  }
) {
  const now = new Date();
  const typingConv = input.isTyping && input.typingConversationId ? input.typingConversationId : null;
  const typingUntil = typingConv ? new Date(now.getTime() + 6000) : null;

  await db
    .insert(userPresence)
    .values({
      userId: input.userId,
      lastSeenAt: now,
      typingConversationId: typingConv,
      typingUntil
    })
    .onConflictDoUpdate({
      target: userPresence.userId,
      set: {
        lastSeenAt: now,
        typingConversationId: typingConv,
        typingUntil
      }
    });

  return { status: 'ok' as const };
}

export async function listConversationOrgIds<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  conversationId: string
): Promise<string[]> {
  const [row] = await db
    .select({
      organizationId: conversations.organizationId,
      counterpartyOrganizationId: conversations.counterpartyOrganizationId
    })
    .from(conversations)
    .where(eq(conversations.id, conversationId))
    .limit(1);
  if (!row) return [];
  return [row.organizationId, row.counterpartyOrganizationId].filter((v): v is string => Boolean(v));
}

export async function listStarredMessagesForUser<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string }
) {
  const rows = await db
    .select({
      messageId: messageStars.messageId,
      conversationId: conversationMessages.conversationId,
      body: conversationMessages.body,
      createdAt: conversationMessages.createdAt,
      subject: conversations.subject,
      authorName: user.name
    })
    .from(messageStars)
    .innerJoin(conversationMessages, eq(conversationMessages.id, messageStars.messageId))
    .innerJoin(conversations, eq(conversations.id, conversationMessages.conversationId))
    .innerJoin(user, eq(user.id, conversationMessages.authorUserId))
    .where(and(eq(messageStars.userId, input.userId), isNotNull(conversationMessages.id)))
    .orderBy(desc(messageStars.createdAt))
    .limit(50);

  return rows.map((r) => ({
    messageId: r.messageId,
    conversationId: r.conversationId,
    subject: r.subject,
    authorName: r.authorName,
    body: r.body,
    createdAt: r.createdAt.toISOString()
  }));
}
