import { and, asc, desc, eq, inArray, or, sql } from 'drizzle-orm';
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
import { authorizeOrganizationAction, authorizePlatformAction } from './access';
import { createOrganizationNotifications } from './notifications';
import {
  chatUnlockPolicies,
  commerceTransactions,
  conversationMessages,
  conversationParticipants,
  conversations,
  messageAttachments,
  messageReads,
  messageReports,
  negotiationThreads,
  paymentIntents,
  proposals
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
    return { status: 'forbidden' as const };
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
  input: { userId: string; organizationId: string; limit?: number; query?: string | null }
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
  const rows = await db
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
    .orderBy(desc(conversations.updatedAt))
    .limit(input.limit ?? 50);

  return { status: 'ok' as const, rows };
}

export async function listConversationsForOps<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: { userId: string; limit?: number }
) {
  const staff = await authorizePlatformAction(db, {
    userId: input.userId,
    permission: 'conversation:moderate'
  });
  if (!staff) {
    return { status: 'forbidden' as const };
  }

  const rows = await db
    .select()
    .from(conversations)
    .orderBy(desc(conversations.updatedAt))
    .limit(input.limit ?? 100);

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
      isSystemEvent: input.isSystemEvent ?? false
    })
    .returning();

  await db
    .update(conversations)
    .set({ updatedAt: new Date() })
    .where(eq(conversations.id, access.conversation.id));

  const notifyOrgIds = [
    access.conversation.organizationId,
    access.conversation.counterpartyOrganizationId
  ].filter((value): value is string => Boolean(value));

  for (const organizationId of notifyOrgIds) {
    await createOrganizationNotifications(db, {
      organizationId,
      kind: 'conversation_message',
      title: 'New conversation message',
      body: body.slice(0, 160),
      href: `/messages/${access.conversation.id}`
    });
  }

  return { status: 'ok' as const, message };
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

  const messages = await db
    .select({ id: conversationMessages.id })
    .from(conversationMessages)
    .where(eq(conversationMessages.conversationId, access.conversation.id));

  for (const message of messages) {
    const [existing] = await db
      .select({ id: messageReads.id })
      .from(messageReads)
      .where(and(
        eq(messageReads.messageId, message.id),
        eq(messageReads.userId, input.userId)
      ))
      .limit(1);
    if (!existing) {
      await db.insert(messageReads).values({
        messageId: message.id,
        userId: input.userId
      });
    }
  }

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
  'text/plain'
]);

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
  if (!ALLOWED_ATTACHMENT_MIME.has(input.mimeType) || input.sizeBytes <= 0 || input.sizeBytes > 10_485_760) {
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
      mimeType: input.mimeType,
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

export async function createScopedOpsConversation<
  TQueryResult extends PgQueryResultHKT,
  TFullSchema extends Record<string, unknown>,
  TSchema extends TablesRelationalConfig
>(
  db: Database<TQueryResult, TFullSchema, TSchema>,
  input: {
    userId: string;
    type: 'PROJECT_BUYER_OPERATIONS' | 'PROJECT_PROVIDER_OPERATIONS' | 'INTERNAL_OPERATIONS';
    organizationId: string;
    subject: string;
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

  return createConversation(db, {
    userId: input.userId,
    type: input.type,
    subject: input.subject,
    organizationId: input.organizationId,
    projectId: input.projectId,
    opportunityId: input.opportunityId,
    proposalId: input.proposalId,
    status: 'open',
    participants: [
      {
        organizationId: input.organizationId,
        participantRole: input.type === 'PROJECT_PROVIDER_OPERATIONS' ? 'provider' : 'buyer'
      },
      { userId: input.userId, participantRole: 'ops' }
    ]
  });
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
