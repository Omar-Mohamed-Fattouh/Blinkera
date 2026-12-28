'use server';

import { and, eq } from 'drizzle-orm';
import { attachmentContentMatches, buildLocalAttachmentStorageKey, verifyMessageAttachment } from '@blinkera/domain/attachment-storage';
import { parseDatabaseEnvironment, sandboxPaymentConfirmEnabled } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import { member, messageAttachments, organization } from '@blinkera/database/schema';
import { logServerError } from '@/lib/server/logger';
import {
  addMessageAttachment,
  approveBuyerProviderChatUnlock,
  archiveConversation,
  createScopedOpsConversation,
  getConversationDetail,
  markConversationRead,
  postConversationMessage,
  reportConversationMessage,
  setShortlistClarification,
  startOrganizationOpsConversation,
  syncBuyerProviderUnlockFromState,
  upsertActiveChatUnlockPolicy
} from '@blinkera/database/conversations';
import { recordCommercialAuditEvent } from '@blinkera/database/commercial-audit';
import { upsertBuyerProfile } from '@blinkera/database/buyer-profiles';
import { upsertUserProfile } from '@blinkera/database/user-profiles';
import {
  createCommerceTransactionFromAgreement,
  transitionCommerceTransaction,
  transitionMilestone
} from '@blinkera/database/commerce-transactions';
import {
  createCommissionOverrideForFinance,
  createCommissionPolicyForOps,
  createCommissionPolicyVersionForOps,
  decideCommissionOverrideForFinance,
  ensureDemoProgressiveCommissionPolicy,
  snapshotCommissionCalculation
} from '@blinkera/database/commerce';
import { openDispute, transitionDispute } from '@blinkera/database/disputes';
import { acceptFeeTermsForAgreement } from '@blinkera/database/fee-terms';
import { upsertNotificationPreferences } from '@blinkera/database/notification-preferences';
import { createPaymentMethodForOrganization } from '@blinkera/database/payment-methods';
import {
  approveRefundSandbox,
  createPaymentIntent,
  processSandboxWebhook,
  requestRefund
} from '@blinkera/database/payments';
import { createPayoutDraft, transitionPayout } from '@blinkera/database/payouts';
import {
  createReconciliationException,
  resolveReconciliationRecord
} from '@blinkera/database/reconciliation';
import {
  createSupportTicket,
  transitionSupportTicket,
  upsertSlaTarget
} from '@blinkera/database/support-tickets';
import {
  DEMO_PROGRESSIVE_EGP_TIERS,
  parseCommissionTiersInput
} from '@blinkera/domain/commerce';
import type { CommerceTransactionStatus, MilestoneStatus } from '@blinkera/domain/commerce-transactions';
import type { DisputeCategory, DisputeStatus } from '@blinkera/domain/disputes';
import type { PayoutStatus } from '@blinkera/domain/payouts';
import type { SupportTicketPriority, SupportTicketStatus, SupportTeam } from '@blinkera/domain/support-tickets';
import { redirectWithMessage } from './locale-redirect';
import { readActiveOrganization, readVerifiedAccount } from './organization-session';
import {
  requirePlatformFinanceWorkspace,
  requirePlatformOpsWorkspace,
  requirePlatformSupportWorkspace
} from './workspace-guard';

function db() {
  return getDatabase(parseDatabaseEnvironment(process.env).DATABASE_URL);
}

async function requireUser() {
  const access = await readVerifiedAccount();
  if (access.status !== 'ready') {
    await redirectWithMessage('/login', 'error', 'flash.signInRequired');
    throw new Error('Unauthenticated');
  }
  return access;
}

export async function createSupportTicketAction(formData: FormData) {
  const access = await requireUser();
  const active = await readActiveOrganization();
  if (active.status !== 'ready') {
    await redirectWithMessage('/account', 'error', 'flash.organizationRequired');
    return;
  }

  const result = await createSupportTicket(db(), {
    userId: access.userId,
    organizationId: active.organizationId,
    title: String(formData.get('title') ?? ''),
    categorySlug: String(formData.get('categorySlug') ?? 'general_inquiry'),
    description: String(formData.get('description') ?? ''),
    priority: (String(formData.get('priority') ?? 'NORMAL') as SupportTicketPriority) || 'NORMAL',
    projectId: String(formData.get('projectId') ?? '') || null,
    opportunityId: String(formData.get('opportunityId') ?? '') || null,
    proposalId: String(formData.get('proposalId') ?? '') || null,
    agreementId: String(formData.get('agreementId') ?? '') || null,
    commerceTransactionId: String(formData.get('commerceTransactionId') ?? '') || null
  });

  if (result.status !== 'ok') {
    await redirectWithMessage('/support/new', 'error', 'flash.actionFailed');
    return;
  }
  await redirectWithMessage(`/support/${result.ticket.id}`, 'notice', 'flash.ticketCreated');
}

export async function transitionSupportTicketAction(formData: FormData) {
  const access = await requirePlatformSupportWorkspace('/ops/inbox');
  const ticketId = String(formData.get('ticketId') ?? '');
  const result = await transitionSupportTicket(db(), {
    userId: access.userId,
    ticketId,
    newStatus: String(formData.get('newStatus') ?? '') as SupportTicketStatus,
    reason: String(formData.get('reason') ?? '') || undefined,
    visibility: formData.get('visibility') === 'internal' ? 'internal' : 'customer_visible',
    assigneeUserId: String(formData.get('assigneeUserId') ?? '') || undefined,
    team: (String(formData.get('team') ?? '') as SupportTeam) || undefined,
    priority: (String(formData.get('priority') ?? '') as SupportTicketPriority) || undefined
  });
  if (result.status !== 'ok') {
    await redirectWithMessage(`/ops/inbox`, 'error', 'flash.actionFailed');
    return;
  }
  await redirectWithMessage(`/support/${ticketId}`, 'notice', 'flash.ticketUpdated');
}

export async function postConversationMessageAction(formData: FormData) {
  const access = await requireUser();
  const active = await readActiveOrganization();
  const conversationId = String(formData.get('conversationId') ?? '');
  const result = await postConversationMessage(db(), {
    userId: access.userId,
    conversationId,
    organizationId: active.status === 'ready' ? active.organizationId : null,
    body: String(formData.get('body') ?? ''),
    visibility: formData.get('visibility') === 'internal' ? 'internal' : 'customer_visible'
  });
  if (result.status !== 'ok') {
    await redirectWithMessage(`/messages/${conversationId}`, 'error', 'flash.actionFailed');
    return;
  }
  await redirectWithMessage(`/messages/${conversationId}`, 'notice', 'flash.messageSent');
}

export async function markConversationReadAction(conversationId: string) {
  const access = await requireUser();
  const active = await readActiveOrganization();
  await markConversationRead(db(), {
    userId: access.userId,
    conversationId,
    organizationId: active.status === 'ready' ? active.organizationId : null
  });
}

export async function unlockBuyerProviderChatAction(formData: FormData) {
  const access = await requirePlatformOpsWorkspace(`/messages/${String(formData.get('conversationId') ?? '')}`);
  const conversationId = String(formData.get('conversationId') ?? '');
  const approved = await approveBuyerProviderChatUnlock(db(), {
    userId: access.userId,
    conversationId,
    agreementRecorded: formData.get('agreementRecorded') === '1',
    initialPaymentConfirmed: formData.get('initialPaymentConfirmed') === '1',
    transactionActive: formData.get('transactionActive') === '1'
  });
  if (approved.status !== 'ok') {
    await redirectWithMessage(`/messages/${conversationId}`, 'error', 'flash.actionFailed');
    return;
  }
  await syncBuyerProviderUnlockFromState(db(), {
    userId: access.userId,
    conversationId,
    opsApprovedUnlock: true
  });
  await recordCommercialAuditEvent(db(), {
    actorUserId: access.userId,
    eventKind: 'chat_unlocked',
    summary: 'Buyer–provider chat unlock approved',
    conversationId,
    payload: { decision: approved.decision }
  });
  await redirectWithMessage(`/messages/${conversationId}`, 'notice', 'flash.chatUnlocked');
}

export async function syncChatUnlockAction(formData: FormData) {
  const access = await requirePlatformOpsWorkspace(`/messages/${String(formData.get('conversationId') ?? '')}`);
  const conversationId = String(formData.get('conversationId') ?? '');
  const result = await syncBuyerProviderUnlockFromState(db(), {
    userId: access.userId,
    conversationId,
    opsApprovedUnlock: formData.get('opsApproved') === '1'
  });
  if (result.status !== 'ok') {
    await redirectWithMessage(`/messages/${conversationId}`, 'error', 'flash.actionFailed');
    return;
  }
  await redirectWithMessage(`/messages/${conversationId}`, 'notice', 'flash.chatUnlocked');
}

export async function reportMessageAction(formData: FormData) {
  const access = await requireUser();
  const active = await readActiveOrganization();
  const conversationId = String(formData.get('conversationId') ?? '');
  const result = await reportConversationMessage(db(), {
    userId: access.userId,
    organizationId: active.status === 'ready' ? active.organizationId : null,
    messageId: String(formData.get('messageId') ?? ''),
    reason: String(formData.get('reason') ?? '')
  });
  if (result.status !== 'ok') {
    await redirectWithMessage(`/messages/${conversationId}`, 'error', 'flash.actionFailed');
    return;
  }
  await redirectWithMessage(`/messages/${conversationId}`, 'notice', 'flash.messageReported');
}

export async function addAttachmentAction(formData: FormData) {
  const access = await requireUser();
  const active = await readActiveOrganization();
  const conversationId = String(formData.get('conversationId') ?? '');
  const messageId = String(formData.get('messageId') ?? '');
  const uploaded = formData.get('file');
  const file = uploaded instanceof File && uploaded.size > 0 ? uploaded : null;
  const organizationId = active.status === 'ready' ? active.organizationId : null;
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  if (!uuid.test(conversationId)) {
    await redirectWithMessage('/messages', 'error', 'flash.actionFailed');
    return;
  }
  const path = `/messages/${conversationId}`;
  if (!file || !uuid.test(messageId)) {
    await redirectWithMessage(path, 'error', 'flash.actionFailed');
    return;
  }

  const conversation = await getConversationDetail(db(), {
    userId: access.userId,
    conversationId,
    organizationId
  });
  if (conversation.status !== 'ok' || !conversation.canPost) {
    await redirectWithMessage(path, 'error', 'flash.actionFailed');
    return;
  }
  const message = conversation.messages.find((row) => row.id === messageId);
  if (
    !message
    || message.deletedAt
    || (message.authorUserId !== access.userId && !conversation.canSeeInternal)
  ) {
    await redirectWithMessage(path, 'error', 'flash.actionFailed');
    return;
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const verified = verifyMessageAttachment(bytes, file.type || 'application/octet-stream');
  if (!verified.ok) {
    await redirectWithMessage(path, 'error', 'flash.actionFailed');
    return;
  }

  const fileName = file.name || 'attachment';
  const storageKey = buildLocalAttachmentStorageKey({
    userId: access.userId,
    fileName
  });
  const { createLocalAttachmentStore } = await import('@/lib/server/local-attachment-store');
  const { removeStoredAttachment } = await import('@/lib/server/upload-request');
  const store = createLocalAttachmentStore();
  let stored = false;
  try {
    const put = await store.put({
      storageKey,
      bytes,
      mimeType: verified.mimeType,
      fileName
    });
    stored = put.status === 'ok';
  } catch (error) {
    logServerError('message.attachment_store_failed', 'messages', error);
  }
  if (!stored) {
    await redirectWithMessage(path, 'error', 'flash.attachmentStoreUnavailable');
    return;
  }

  let attached = false;
  try {
    const result = await addMessageAttachment(db(), {
      userId: access.userId,
      organizationId,
      messageId,
      fileName,
      mimeType: verified.mimeType,
      sizeBytes: bytes.byteLength,
      storageKey
    });
    attached = result.status === 'ok';
    if (!attached) {
      await removeStoredAttachment(store, storageKey);
    }
  } catch (error) {
    logServerError('message.attachment_record_failed', 'messages', error);
    try {
      const [existing] = await db()
        .select({ id: messageAttachments.id })
        .from(messageAttachments)
        .where(eq(messageAttachments.storageKey, storageKey))
        .limit(1);
      attached = Boolean(existing);
      if (!attached) await removeStoredAttachment(store, storageKey);
    } catch (checkError) {
      logServerError('message.attachment_check_failed', 'messages', checkError);
    }
  }
  if (!attached) {
    await redirectWithMessage(path, 'error', 'flash.actionFailed');
    return;
  }
  await redirectWithMessage(path, 'notice', 'flash.attachmentAdded');
}

export async function archiveConversationAction(formData: FormData) {
  const access = await requirePlatformSupportWorkspace('/ops/inbox');
  const conversationId = String(formData.get('conversationId') ?? '');
  const result = await archiveConversation(db(), {
    userId: access.userId,
    conversationId
  });
  if (result.status !== 'ok') {
    await redirectWithMessage(`/ops/inbox`, 'error', 'flash.actionFailed');
    return;
  }
  await redirectWithMessage(`/ops/inbox`, 'notice', 'flash.conversationArchived');
}

export async function startDirectOpsConversationAction(formData: FormData) {
  const access = await requireUser();
  const active = await readActiveOrganization();
  if (active.status !== 'ready') {
    await redirectWithMessage('/messages', 'error', 'flash.organizationRequired');
    return;
  }
  const result = await startOrganizationOpsConversation(db(), {
    userId: access.userId,
    organizationId: active.organizationId,
    subject: String(formData.get('subject') ?? ''),
    initialMessage: String(formData.get('body') ?? ''),
    projectId: String(formData.get('projectId') ?? '') || null
  });
  if (result.status !== 'ok') {
    await redirectWithMessage('/messages', 'error', 'flash.actionFailed');
    return;
  }
  await redirectWithMessage(`/messages/${result.conversation.id}`, 'notice', 'flash.messageSent');
}

export async function createOpsConversationAction(formData: FormData) {
  const access = await requirePlatformSupportWorkspace('/ops/inbox');
  const rawType = String(formData.get('type') ?? '').trim();
  const type =
    rawType === 'PROJECT_BUYER_OPERATIONS'
    || rawType === 'PROJECT_PROVIDER_OPERATIONS'
    || rawType === 'INTERNAL_OPERATIONS'
      ? rawType
      : undefined;
  const returnPath = String(formData.get('returnPath') ?? '/ops/inbox') === '/messages'
    ? '/messages'
    : '/ops/inbox';
  const result = await createScopedOpsConversation(db(), {
    userId: access.userId,
    type,
    organizationId: String(formData.get('organizationId') ?? ''),
    subject: String(formData.get('subject') ?? 'Operations conversation'),
    initialMessage: String(formData.get('body') ?? '') || null,
    projectId: String(formData.get('projectId') ?? '') || null,
    opportunityId: String(formData.get('opportunityId') ?? '') || null,
    proposalId: String(formData.get('proposalId') ?? '') || null
  });
  if (result.status !== 'ok') {
    await redirectWithMessage(returnPath, 'error', 'flash.actionFailed');
    return;
  }
  await redirectWithMessage(`/messages/${result.conversation.id}`, 'notice', 'flash.messageSent');
}

async function renameActiveOrganizationIfAllowed(input: {
  userId: string;
  organizationId: string;
  rawName: string;
}): Promise<void> {
  const nextName = input.rawName.trim();
  if (nextName.length < 2 || nextName.length > 120) {
    return;
  }
  const database = db();
  const [membership] = await database
    .select({ role: member.role })
    .from(member)
    .where(
      and(
        eq(member.organizationId, input.organizationId),
        eq(member.userId, input.userId)
      )
    )
    .limit(1);
  if (!membership || (membership.role !== 'owner' && membership.role !== 'admin')) {
    return;
  }
  await database
    .update(organization)
    .set({ name: nextName })
    .where(eq(organization.id, input.organizationId));
}

export async function saveBuyerProfileAction(formData: FormData) {
  const access = await requireUser();
  const active = await readActiveOrganization();
  if (active.status !== 'ready') {
    await redirectWithMessage('/account', 'error', 'flash.organizationRequired');
    return;
  }
  const [orgRow] = await db()
    .select({ kind: organization.kind })
    .from(organization)
    .where(eq(organization.id, active.organizationId))
    .limit(1);
  if (orgRow?.kind !== 'customer') {
    await redirectWithMessage('/account', 'error', 'flash.customerWorkspaceRequired');
    return;
  }
  const displayName = String(formData.get('displayName') ?? '');
  const result = await upsertBuyerProfile(db(), {
    userId: access.userId,
    organizationId: active.organizationId,
    displayName,
    industry: String(formData.get('industry') ?? ''),
    location: String(formData.get('location') ?? ''),
    businessDescription: String(formData.get('businessDescription') ?? '')
  });
  if (result.status !== 'ok') {
    await redirectWithMessage('/account/company-profile', 'error', 'flash.actionFailed');
    return;
  }
  await renameActiveOrganizationIfAllowed({
    userId: access.userId,
    organizationId: active.organizationId,
    rawName: displayName
  });
  await redirectWithMessage('/account/company-profile', 'notice', 'flash.profileSaved');
}

const AVATAR_MIME = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const AVATAR_MAX_BYTES = 2_097_152;

function resolveAvatarMime(file: File): { mime: string; ext: 'jpg' | 'png' | 'webp' } | null {
  const named = file.name.trim().toLowerCase();
  const fromName = named.endsWith('.png')
    ? { mime: 'image/png', ext: 'png' as const }
    : named.endsWith('.webp')
      ? { mime: 'image/webp', ext: 'webp' as const }
      : named.endsWith('.jpg') || named.endsWith('.jpeg')
        ? { mime: 'image/jpeg', ext: 'jpg' as const }
        : null;
  const rawType = file.type.trim().toLowerCase();
  if (rawType === 'image/jpg' || rawType === 'image/jpeg') {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }
  if (rawType === 'image/png') {
    return { mime: 'image/png', ext: 'png' };
  }
  if (rawType === 'image/webp') {
    return { mime: 'image/webp', ext: 'webp' };
  }
  // Windows / some browsers leave type empty — fall back to extension.
  if (!rawType && fromName && AVATAR_MIME.has(fromName.mime)) {
    return fromName;
  }
  return null;
}

export async function saveUserProfileAction(formData: FormData) {
  const access = await requireUser();
  const name = String(formData.get('name') ?? '');
  let image: string | null | undefined;
  let avatarStorageKey: string | null | undefined;

  const uploaded = formData.get('avatar');
  const file = uploaded instanceof File && uploaded.size > 0 ? uploaded : null;
  if (file) {
    const resolved = resolveAvatarMime(file);
    if (!resolved) {
      await redirectWithMessage('/account/profile', 'error', 'flash.avatarInvalidType');
      return;
    }
    if (file.size > AVATAR_MAX_BYTES) {
      await redirectWithMessage('/account/profile', 'error', 'flash.avatarTooLarge');
      return;
    }
    const storageKey = `profile-avatars/${access.userId}/${crypto.randomUUID()}.${resolved.ext}`;
    const { createLocalAttachmentStore } = await import('@/lib/server/local-attachment-store');
    const store = createLocalAttachmentStore();
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!attachmentContentMatches(bytes, resolved.mime)) {
      await redirectWithMessage('/account/profile', 'error', 'flash.avatarInvalidType');
      return;
    }
    const put = await store.put({
      storageKey,
      bytes,
      mimeType: resolved.mime,
      fileName: file.name || `avatar.${resolved.ext}`
    });
    if (put.status !== 'ok') {
      await redirectWithMessage('/account/profile', 'error', 'flash.attachmentStoreUnavailable');
      return;
    }
    avatarStorageKey = storageKey;
    image = `/api/account/avatar?v=${Date.now()}`;
  }

  const result = await upsertUserProfile(db(), {
    userId: access.userId,
    name,
    phone: String(formData.get('phone') ?? ''),
    phoneSecondary: String(formData.get('phoneSecondary') ?? ''),
    addressLine1: String(formData.get('addressLine1') ?? ''),
    addressLine2: String(formData.get('addressLine2') ?? ''),
    city: String(formData.get('city') ?? ''),
    region: String(formData.get('region') ?? ''),
    postalCode: String(formData.get('postalCode') ?? ''),
    country: String(formData.get('country') ?? ''),
    jobTitle: String(formData.get('jobTitle') ?? ''),
    bio: String(formData.get('bio') ?? ''),
    image,
    avatarStorageKey
  });

  if (result.status === 'invalid') {
    await redirectWithMessage('/account/profile', 'error', 'flash.profileNameInvalid');
    return;
  }
  if (result.status !== 'ok') {
    await redirectWithMessage('/account/profile', 'error', 'flash.actionFailed');
    return;
  }

  const workspaceName = formData.get('workspaceName');
  if (typeof workspaceName === 'string' && workspaceName.trim().length >= 2) {
    const active = await readActiveOrganization();
    if (active.status === 'ready') {
      await renameActiveOrganizationIfAllowed({
        userId: access.userId,
        organizationId: active.organizationId,
        rawName: workspaceName
      });
    }
  }

  await redirectWithMessage('/account/profile', 'notice', 'flash.profileSaved');
}

export async function setShortlistClarificationAction(formData: FormData) {
  const access = await requirePlatformOpsWorkspace(`/messages/${String(formData.get('conversationId') ?? '')}`);
  const conversationId = String(formData.get('conversationId') ?? '');
  const result = await setShortlistClarification(db(), {
    userId: access.userId,
    conversationId,
    enabled: formData.get('enabled') === '1'
  });
  if (result.status !== 'ok') {
    await redirectWithMessage(`/messages/${conversationId}`, 'error', 'flash.actionFailed');
    return;
  }
  await redirectWithMessage(`/messages/${conversationId}`, 'notice', 'flash.chatUnlocked');
}

export async function ensureDemoProgressivePolicyAction() {
  const access = await requirePlatformFinanceWorkspace('/finance');
  await ensureDemoProgressiveCommissionPolicy(db(), { userId: access.userId });
  await redirectWithMessage('/finance', 'notice', 'flash.policyReady');
}

export async function createProgressivePolicyAction(formData: FormData) {
  const access = await requirePlatformFinanceWorkspace('/finance');
  const tiersRaw = String(formData.get('tiers') ?? '');
  const parsed = tiersRaw.trim()
    ? parseCommissionTiersInput(tiersRaw)
    : { status: 'ok' as const, tiers: DEMO_PROGRESSIVE_EGP_TIERS };
  if (parsed.status !== 'ok') {
    await redirectWithMessage('/finance', 'error', 'flash.invalidTiers');
    return;
  }
  const result = await createCommissionPolicyForOps(db(), {
    userId: access.userId,
    name: String(formData.get('name') ?? 'Progressive policy'),
    kind: 'PROGRESSIVE_TIERS',
    party: formData.get('party') === 'customer' ? 'customer' : 'provider',
    currency: String(formData.get('currency') ?? 'EGP').toUpperCase() || 'EGP',
    tiers: parsed.tiers,
    notes: String(formData.get('notes') ?? 'Progressive tiers schedule')
  });
  if (result.status !== 'created') {
    await redirectWithMessage('/finance', 'error', 'flash.actionFailed');
    return;
  }
  await redirectWithMessage(`/finance/policies/${result.policy?.id}`, 'notice', 'flash.policyReady');
}

export async function createCommissionPolicyVersionAction(formData: FormData) {
  const policyId = String(formData.get('policyId') ?? '');
  const access = await requirePlatformFinanceWorkspace(`/finance/policies/${policyId || 'unknown'}`);
  const tiersRaw = String(formData.get('tiers') ?? '');
  const parsed = parseCommissionTiersInput(tiersRaw);
  if (parsed.status !== 'ok') {
    await redirectWithMessage(`/finance/policies/${policyId}`, 'error', 'flash.invalidTiers');
    return;
  }
  const result = await createCommissionPolicyVersionForOps(db(), {
    userId: access.userId,
    policyId,
    kind: 'PROGRESSIVE_TIERS',
    currency: String(formData.get('currency') ?? 'EGP').toUpperCase() || 'EGP',
    tiers: parsed.tiers,
    notes: String(formData.get('notes') ?? '')
  });
  if (result.status !== 'created') {
    await redirectWithMessage(`/finance/policies/${policyId}`, 'error', 'flash.actionFailed');
    return;
  }
  await redirectWithMessage(`/finance/policies/${policyId}`, 'notice', 'flash.policyVersionSaved');
}

export async function previewProgressiveCalculationAction(formData: FormData) {
  const access = await requirePlatformFinanceWorkspace('/finance');
  const projectValue = String(formData.get('projectValue') ?? '500000.00');
  const tiersRaw = String(formData.get('tiers') ?? '');
  const parsed = tiersRaw.trim()
    ? parseCommissionTiersInput(tiersRaw)
    : { status: 'ok' as const, tiers: DEMO_PROGRESSIVE_EGP_TIERS };
  if (parsed.status !== 'ok') {
    await redirectWithMessage('/finance', 'error', 'flash.invalidTiers');
    return;
  }
  const result = await snapshotCommissionCalculation(db(), {
    userId: access.userId,
    party: 'provider',
    projectValue,
    currency: String(formData.get('currency') ?? 'EGP').toUpperCase() || 'EGP',
    kind: 'PROGRESSIVE_TIERS',
    tiers: parsed.tiers
  });
  if (result.status !== 'ok') {
    await redirectWithMessage('/finance', 'error', 'flash.actionFailed');
    return;
  }
  await redirectWithMessage(`/finance?calc=${result.calculation?.id}`, 'notice', 'flash.calculationSaved');
}

export async function createCommissionOverrideAction(formData: FormData) {
  const access = await requirePlatformFinanceWorkspace('/finance');
  const result = await createCommissionOverrideForFinance(db(), {
    userId: access.userId,
    policyId: String(formData.get('policyId') ?? ''),
    agreementId: String(formData.get('agreementId') ?? '') || null,
    kind: 'NEGOTIATED_RATE',
    percentageRate: String(formData.get('percentageRate') ?? ''),
    reason: String(formData.get('reason') ?? '')
  });
  if (result.status !== 'created') {
    await redirectWithMessage('/finance', 'error', 'flash.actionFailed');
    return;
  }
  await redirectWithMessage('/finance', 'notice', 'flash.overrideSaved');
}

export async function decideCommissionOverrideAction(formData: FormData) {
  const access = await requirePlatformFinanceWorkspace('/finance');
  const result = await decideCommissionOverrideForFinance(db(), {
    userId: access.userId,
    overrideId: String(formData.get('overrideId') ?? ''),
    decision: formData.get('decision') === 'rejected' ? 'rejected' : 'approved'
  });
  if (result.status !== 'ok') {
    await redirectWithMessage('/finance', 'error', 'flash.actionFailed');
    return;
  }
  await redirectWithMessage('/finance', 'notice', 'flash.overrideSaved');
}

export async function acceptFeeTermsAction(formData: FormData) {
  const access = await requireUser();
  const active = await readActiveOrganization();
  if (active.status !== 'ready') {
    await redirectWithMessage('/account', 'error', 'flash.organizationRequired');
    return;
  }
  const result = await acceptFeeTermsForAgreement(db(), {
    userId: access.userId,
    organizationId: active.organizationId,
    agreementId: String(formData.get('agreementId') ?? ''),
    feeSummary: String(formData.get('feeSummary') ?? '')
  });
  if (result.status !== 'ok') {
    await redirectWithMessage('/agreements', 'error', 'flash.actionFailed');
    return;
  }
  await redirectWithMessage('/agreements', 'notice', 'flash.feeTermsAccepted');
}

export async function saveNotificationPreferencesAction(formData: FormData) {
  const access = await requireUser();
  await upsertNotificationPreferences(db(), {
    userId: access.userId,
    inAppEnabled: formData.get('inAppEnabled') === '1',
    emailEnabled: formData.get('emailEnabled') === '1'
  });
  await redirectWithMessage('/account/preferences', 'notice', 'flash.preferencesSaved');
}

export async function createPaymentMethodAction(formData: FormData) {
  const access = await requireUser();
  const active = await readActiveOrganization();
  if (active.status !== 'ready') {
    await redirectWithMessage('/account', 'error', 'flash.organizationRequired');
    return;
  }
  const result = await createPaymentMethodForOrganization(db(), {
    userId: access.userId,
    organizationId: active.organizationId,
    label: String(formData.get('label') ?? ''),
    methodType: String(formData.get('methodType') ?? 'sandbox_card'),
    detailsMasked: String(formData.get('detailsMasked') ?? ''),
    isDefault: formData.get('isDefault') === '1'
  });
  if (result.status !== 'ok') {
    await redirectWithMessage('/account/finance', 'error', 'flash.actionFailed');
    return;
  }
  await redirectWithMessage('/account/finance', 'notice', 'flash.paymentMethodSaved');
}

export async function createReconciliationExceptionAction(formData: FormData) {
  const access = await requirePlatformFinanceWorkspace('/finance');
  const result = await createReconciliationException(db(), {
    userId: access.userId,
    source: String(formData.get('source') ?? 'manual'),
    externalReference: String(formData.get('externalReference') ?? ''),
    amount: String(formData.get('amount') ?? ''),
    currency: String(formData.get('currency') ?? 'EGP'),
    internalPaymentIntentId: String(formData.get('internalPaymentIntentId') ?? '') || null,
    notes: String(formData.get('notes') ?? '')
  });
  if (result.status !== 'ok') {
    await redirectWithMessage('/finance', 'error', 'flash.actionFailed');
    return;
  }
  await redirectWithMessage('/finance', 'notice', 'flash.reconciliationSaved');
}

export async function resolveReconciliationRecordAction(formData: FormData) {
  const access = await requirePlatformFinanceWorkspace('/finance');
  const statusRaw = String(formData.get('status') ?? 'matched');
  const status =
    statusRaw === 'resolved' || statusRaw === 'written_off' ? statusRaw : 'matched';
  const result = await resolveReconciliationRecord(db(), {
    userId: access.userId,
    recordId: String(formData.get('recordId') ?? ''),
    status,
    notes: String(formData.get('notes') ?? '') || undefined,
    internalPaymentIntentId: String(formData.get('internalPaymentIntentId') ?? '') || null
  });
  if (result.status !== 'ok') {
    await redirectWithMessage('/finance', 'error', 'flash.actionFailed');
    return;
  }
  await redirectWithMessage('/finance', 'notice', 'flash.reconciliationSaved');
}

export async function upsertSlaTargetAction(formData: FormData) {
  const access = await requirePlatformSupportWorkspace('/ops/inbox');
  const result = await upsertSlaTarget(db(), {
    userId: access.userId,
    priority: String(formData.get('priority') ?? 'NORMAL') as SupportTicketPriority,
    firstResponseHours: Number(formData.get('firstResponseHours') ?? 24),
    resolutionHours: Number(formData.get('resolutionHours') ?? 72)
  });
  if (result.status !== 'ok') {
    await redirectWithMessage('/ops/inbox', 'error', 'flash.actionFailed');
    return;
  }
  await redirectWithMessage('/ops/inbox', 'notice', 'flash.slaUpdated');
}

export async function upsertChatUnlockPolicyAction(formData: FormData) {
  const access = await requirePlatformOpsWorkspace('/finance');
  const result = await upsertActiveChatUnlockPolicy(db(), {
    userId: access.userId,
    version: String(formData.get('version') ?? 'cfm-unlock-v1'),
    name: String(formData.get('name') ?? 'Active unlock policy'),
    requireProviderSelected: formData.get('requireProviderSelected') === '1',
    requireProposalAccepted: formData.get('requireProposalAccepted') === '1',
    requireAgreementRecorded: formData.get('requireAgreementRecorded') === '1',
    requireInitialPayment: formData.get('requireInitialPayment') === '1',
    requireOpsApproval: formData.get('requireOpsApproval') === '1',
    allowShortlistClarification: formData.get('allowShortlistClarification') === '1',
    completedReadOnly: formData.get('completedReadOnly') === '1'
  });
  if (result.status !== 'ok') {
    await redirectWithMessage('/finance', 'error', 'flash.actionFailed');
    return;
  }
  await redirectWithMessage('/finance', 'notice', 'flash.unlockPolicySaved');
}

export async function createTransactionFromAgreementAction(formData: FormData) {
  const access = await requirePlatformFinanceWorkspace('/finance');
  const agreementId = String(formData.get('agreementId') ?? '');
  const result = await createCommerceTransactionFromAgreement(db(), {
    userId: access.userId,
    agreementId,
    agreedAmount: String(formData.get('agreedAmount') ?? ''),
    currency: String(formData.get('currency') ?? 'EGP')
  });
  if (result.status !== 'ok' && result.status !== 'exists') {
    await redirectWithMessage('/finance', 'error', 'flash.actionFailed');
    return;
  }
  const id = result.status === 'ok' || result.status === 'exists' ? result.transaction.id : '';
  if (result.status === 'ok') {
    await recordCommercialAuditEvent(db(), {
      actorUserId: access.userId,
      eventKind: 'transaction_created',
      summary: `Commerce transaction created from agreement ${agreementId}`,
      agreementId,
      commerceTransactionId: id
    });
  }
  await redirectWithMessage(`/transactions/${id}`, 'notice', 'flash.transactionReady');
}

export async function transitionTransactionAction(formData: FormData) {
  const transactionId = String(formData.get('transactionId') ?? '');
  const access = await requirePlatformFinanceWorkspace(`/transactions/${transactionId || 'unknown'}`);
  const result = await transitionCommerceTransaction(db(), {
    userId: access.userId,
    transactionId,
    newStatus: String(formData.get('newStatus') ?? '') as CommerceTransactionStatus,
    reason: String(formData.get('reason') ?? '') || undefined
  });
  if (result.status !== 'ok') {
    await redirectWithMessage(`/transactions/${transactionId}`, 'error', 'flash.actionFailed');
    return;
  }
  await redirectWithMessage(`/transactions/${transactionId}`, 'notice', 'flash.transactionUpdated');
}

export async function transitionMilestoneAction(formData: FormData) {
  const transactionId = String(formData.get('transactionId') ?? '');
  const access = await requirePlatformFinanceWorkspace(`/transactions/${transactionId || 'unknown'}`);
  const result = await transitionMilestone(db(), {
    userId: access.userId,
    milestoneId: String(formData.get('milestoneId') ?? ''),
    newStatus: String(formData.get('newStatus') ?? '') as MilestoneStatus
  });
  if (result.status !== 'ok') {
    await redirectWithMessage(`/transactions/${transactionId}`, 'error', 'flash.actionFailed');
    return;
  }
  await redirectWithMessage(`/transactions/${transactionId}`, 'notice', 'flash.milestoneUpdated');
}

export async function createSandboxPaymentAction(formData: FormData) {
  const access = await requireUser();
  const active = await readActiveOrganization();
  if (active.status !== 'ready') {
    await redirectWithMessage('/account', 'error', 'flash.organizationRequired');
    return;
  }
  const transactionId = String(formData.get('transactionId') ?? '');
  const result = await createPaymentIntent(db(), {
    userId: access.userId,
    organizationId: active.organizationId,
    commerceTransactionId: transactionId,
    amount: String(formData.get('amount') ?? ''),
    currency: String(formData.get('currency') ?? 'EGP'),
    method: String(formData.get('method') ?? 'sandbox_card'),
    providerId: 'sandbox'
  });
  if (result.status !== 'ok' || !result.intent) {
    await redirectWithMessage(`/transactions/${transactionId}`, 'error', 'flash.actionFailed');
    return;
  }
  await recordCommercialAuditEvent(db(), {
    actorUserId: access.userId,
    eventKind: 'payment_intent_created',
    summary: `Sandbox payment intent created (PENDING) for ${result.intent.amount} ${result.intent.currency}`,
    commerceTransactionId: transactionId,
    payload: { paymentIntentId: result.intent.id, provider: 'sandbox', status: result.intent.status }
  });
  await redirectWithMessage(`/transactions/${transactionId}`, 'notice', 'flash.sandboxPaymentCreated');
}

export async function confirmSandboxPaymentAction(formData: FormData) {
  const transactionId = String(formData.get('transactionId') ?? '');
  const paymentIntentId = String(formData.get('paymentIntentId') ?? '');
  const access = await requirePlatformFinanceWorkspace(`/transactions/${transactionId || 'unknown'}`);
  if (!sandboxPaymentConfirmEnabled()) {
    await redirectWithMessage(`/transactions/${transactionId}`, 'error', 'flash.sandboxConfirmDisabled');
    return;
  }
  const result = await processSandboxWebhook(db(), {
    idempotencyKey: `manual_${paymentIntentId}`,
    paymentIntentId,
    eventType: 'payment.succeeded',
    signature: 'sandbox-dev-signature'
  });
  if (result.status !== 'ok') {
    await redirectWithMessage(`/transactions/${transactionId}`, 'error', 'flash.actionFailed');
    return;
  }
  await recordCommercialAuditEvent(db(), {
    actorUserId: access.userId,
    eventKind: 'payment_received',
    summary: `Sandbox payment confirmed (dev flag) for intent ${paymentIntentId}`,
    commerceTransactionId: transactionId,
    payload: { paymentIntentId, provider: 'sandbox', gated: true }
  });
  await redirectWithMessage(`/transactions/${transactionId}`, 'notice', 'flash.sandboxPaymentConfirmed');
}

export async function requestRefundAction(formData: FormData) {
  const access = await requirePlatformFinanceWorkspace('/finance');
  const result = await requestRefund(db(), {
    userId: access.userId,
    paymentIntentId: String(formData.get('paymentIntentId') ?? ''),
    amount: String(formData.get('amount') ?? ''),
    reason: String(formData.get('reason') ?? '')
  });
  if (result.status !== 'ok') {
    await redirectWithMessage('/finance', 'error', 'flash.actionFailed');
    return;
  }
  await redirectWithMessage('/finance', 'notice', 'flash.refundRequested');
}

export async function approveRefundAction(formData: FormData) {
  const access = await requirePlatformFinanceWorkspace('/finance');
  const result = await approveRefundSandbox(db(), {
    userId: access.userId,
    refundId: String(formData.get('refundId') ?? '')
  });
  if (result.status !== 'ok') {
    await redirectWithMessage('/finance', 'error', 'flash.actionFailed');
    return;
  }
  await redirectWithMessage('/finance', 'notice', 'flash.refundApproved');
}

export async function createPayoutAction(formData: FormData) {
  const access = await requirePlatformFinanceWorkspace('/finance');
  const result = await createPayoutDraft(db(), {
    userId: access.userId,
    providerOrganizationId: String(formData.get('providerOrganizationId') ?? ''),
    commerceTransactionId: String(formData.get('commerceTransactionId') ?? '') || null,
    agreementId: String(formData.get('agreementId') ?? ''),
    grossAmount: String(formData.get('grossAmount') ?? ''),
    commissionAmount: String(formData.get('commissionAmount') ?? ''),
    netAmount: String(formData.get('netAmount') ?? ''),
    currency: String(formData.get('currency') ?? 'EGP')
  });
  if (result.status !== 'ok') {
    await redirectWithMessage('/finance', 'error', 'flash.actionFailed');
    return;
  }
  await redirectWithMessage('/finance', 'notice', 'flash.payoutCreated');
}

export async function transitionPayoutAction(formData: FormData) {
  const access = await requirePlatformFinanceWorkspace('/finance');
  const result = await transitionPayout(db(), {
    userId: access.userId,
    payoutId: String(formData.get('payoutId') ?? ''),
    newStatus: String(formData.get('newStatus') ?? '') as PayoutStatus,
    reason: String(formData.get('reason') ?? '') || undefined,
    evidenceReference: String(formData.get('evidenceReference') ?? '') || null,
    agreementId: String(formData.get('agreementId') ?? '') || null
  });
  if (result.status !== 'ok') {
    await redirectWithMessage('/finance', 'error', 'flash.actionFailed');
    return;
  }
  await redirectWithMessage('/finance', 'notice', 'flash.payoutUpdated');
}

export async function openDisputeAction(formData: FormData) {
  const access = await requirePlatformSupportWorkspace('/ops/inbox');
  const result = await openDispute(db(), {
    userId: access.userId,
    category: String(formData.get('category') ?? 'general_complaint') as DisputeCategory,
    description: String(formData.get('description') ?? ''),
    supportTicketId: String(formData.get('supportTicketId') ?? '') || null,
    commerceTransactionId: String(formData.get('commerceTransactionId') ?? '') || null
  });
  if (result.status !== 'ok') {
    await redirectWithMessage('/ops/inbox', 'error', 'flash.actionFailed');
    return;
  }
  await redirectWithMessage('/ops/inbox', 'notice', 'flash.disputeOpened');
}

export async function transitionDisputeAction(formData: FormData) {
  const disputeId = String(formData.get('disputeId') ?? '');
  const access = await requirePlatformOpsWorkspace(`/disputes/${disputeId || 'unknown'}`);
  const result = await transitionDispute(db(), {
    userId: access.userId,
    disputeId,
    newStatus: String(formData.get('newStatus') ?? '') as DisputeStatus,
    resolution: String(formData.get('resolution') ?? '') || undefined,
    financialImpactAmount: String(formData.get('financialImpactAmount') ?? '') || null
  });
  if (result.status !== 'ok') {
    await redirectWithMessage(`/disputes/${disputeId}`, 'error', 'flash.actionFailed');
    return;
  }
  await recordCommercialAuditEvent(db(), {
    actorUserId: access.userId,
    eventKind: 'dispute_decision',
    summary: `Dispute ${disputeId} → ${String(formData.get('newStatus') ?? '')}`,
    commerceTransactionId: result.dispute?.commerceTransactionId,
    payload: {
      financialImpactAmount: String(formData.get('financialImpactAmount') ?? '') || null
    }
  });
  await redirectWithMessage(`/disputes/${disputeId}`, 'notice', 'flash.disputeUpdated');
}

export async function loadConversationDetail(conversationId: string, organizationId?: string | null) {
  const access = await requireUser();
  return getConversationDetail(db(), {
    userId: access.userId,
    conversationId,
    organizationId: organizationId ?? null
  });
}
