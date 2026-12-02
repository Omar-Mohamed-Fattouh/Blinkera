'use server';

import { parseDatabaseEnvironment } from '@blinkera/config/env';
import { getDatabase } from '@blinkera/database';
import {
  approveBuyerProviderChatUnlock,
  getConversationDetail,
  markConversationRead,
  postConversationMessage,
  setShortlistClarification
} from '@blinkera/database/conversations';
import {
  createCommerceTransactionFromAgreement,
  transitionCommerceTransaction,
  transitionMilestone
} from '@blinkera/database/commerce-transactions';
import {
  createCommissionOverrideForFinance,
  createCommissionPolicyForOps,
  ensureDemoProgressiveCommissionPolicy,
  snapshotCommissionCalculation
} from '@blinkera/database/commerce';
import { openDispute, transitionDispute } from '@blinkera/database/disputes';
import {
  approveRefundSandbox,
  createPaymentIntent,
  processSandboxWebhook,
  requestRefund
} from '@blinkera/database/payments';
import { createPayoutDraft, transitionPayout } from '@blinkera/database/payouts';
import {
  createSupportTicket,
  transitionSupportTicket
} from '@blinkera/database/support-tickets';
import { DEMO_PROGRESSIVE_EGP_TIERS } from '@blinkera/domain/commerce';
import type { CommerceTransactionStatus, MilestoneStatus } from '@blinkera/domain/commerce-transactions';
import type { DisputeCategory, DisputeStatus } from '@blinkera/domain/disputes';
import type { PayoutStatus } from '@blinkera/domain/payouts';
import type { SupportTicketPriority, SupportTicketStatus, SupportTeam } from '@blinkera/domain/support-tickets';
import { redirectWithMessage } from './locale-redirect';
import { readActiveOrganization, readVerifiedAccount } from './organization-session';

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
    agreementId: String(formData.get('agreementId') ?? '') || null
  });

  if (result.status !== 'ok') {
    await redirectWithMessage('/support/new', 'error', 'flash.actionFailed');
    return;
  }
  await redirectWithMessage(`/support/${result.ticket.id}`, 'notice', 'flash.ticketCreated');
}

export async function transitionSupportTicketAction(formData: FormData) {
  const access = await requireUser();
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
  const access = await requireUser();
  const conversationId = String(formData.get('conversationId') ?? '');
  const result = await approveBuyerProviderChatUnlock(db(), {
    userId: access.userId,
    conversationId,
    agreementRecorded: formData.get('agreementRecorded') === '1',
    initialPaymentConfirmed: formData.get('initialPaymentConfirmed') === '1',
    transactionActive: formData.get('transactionActive') === '1'
  });
  if (result.status !== 'ok') {
    await redirectWithMessage(`/messages/${conversationId}`, 'error', 'flash.actionFailed');
    return;
  }
  await redirectWithMessage(`/messages/${conversationId}`, 'notice', 'flash.chatUnlocked');
}

export async function setShortlistClarificationAction(formData: FormData) {
  const access = await requireUser();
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
  const access = await requireUser();
  await ensureDemoProgressiveCommissionPolicy(db(), { userId: access.userId });
  await redirectWithMessage('/finance', 'notice', 'flash.policyReady');
}

export async function createProgressivePolicyAction(formData: FormData) {
  const access = await requireUser();
  const result = await createCommissionPolicyForOps(db(), {
    userId: access.userId,
    name: String(formData.get('name') ?? 'Progressive policy'),
    kind: 'PROGRESSIVE_TIERS',
    party: 'provider',
    currency: 'EGP',
    tiers: DEMO_PROGRESSIVE_EGP_TIERS,
    notes: 'Experimental progressive tiers'
  });
  if (result.status !== 'created') {
    await redirectWithMessage('/finance', 'error', 'flash.actionFailed');
    return;
  }
  await redirectWithMessage('/finance', 'notice', 'flash.policyReady');
}

export async function previewProgressiveCalculationAction(formData: FormData) {
  const access = await requireUser();
  const projectValue = String(formData.get('projectValue') ?? '500000.00');
  const result = await snapshotCommissionCalculation(db(), {
    userId: access.userId,
    party: 'provider',
    projectValue,
    currency: 'EGP',
    kind: 'PROGRESSIVE_TIERS',
    tiers: DEMO_PROGRESSIVE_EGP_TIERS
  });
  if (result.status !== 'ok') {
    await redirectWithMessage('/finance', 'error', 'flash.actionFailed');
    return;
  }
  await redirectWithMessage(`/finance?calc=${result.calculation?.id}`, 'notice', 'flash.calculationSaved');
}

export async function createCommissionOverrideAction(formData: FormData) {
  const access = await requireUser();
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

export async function createTransactionFromAgreementAction(formData: FormData) {
  const access = await requireUser();
  const result = await createCommerceTransactionFromAgreement(db(), {
    userId: access.userId,
    agreementId: String(formData.get('agreementId') ?? ''),
    agreedAmount: String(formData.get('agreedAmount') ?? ''),
    currency: String(formData.get('currency') ?? 'EGP')
  });
  if (result.status !== 'ok' && result.status !== 'exists') {
    await redirectWithMessage('/finance', 'error', 'flash.actionFailed');
    return;
  }
  const id = result.status === 'ok' || result.status === 'exists' ? result.transaction.id : '';
  await redirectWithMessage(`/transactions/${id}`, 'notice', 'flash.transactionReady');
}

export async function transitionTransactionAction(formData: FormData) {
  const access = await requireUser();
  const transactionId = String(formData.get('transactionId') ?? '');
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
  const access = await requireUser();
  const transactionId = String(formData.get('transactionId') ?? '');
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
  await processSandboxWebhook(db(), {
    idempotencyKey: `manual_${result.intent.id}`,
    paymentIntentId: result.intent.id,
    eventType: 'payment.succeeded',
    signature: 'sandbox-dev-signature'
  });
  await redirectWithMessage(`/transactions/${transactionId}`, 'notice', 'flash.sandboxPaymentConfirmed');
}

export async function requestRefundAction(formData: FormData) {
  const access = await requireUser();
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
  const access = await requireUser();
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
  const access = await requireUser();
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
  const access = await requireUser();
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
  const access = await requireUser();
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
  const access = await requireUser();
  const result = await transitionDispute(db(), {
    userId: access.userId,
    disputeId: String(formData.get('disputeId') ?? ''),
    newStatus: String(formData.get('newStatus') ?? '') as DisputeStatus,
    resolution: String(formData.get('resolution') ?? '') || undefined,
    financialImpactAmount: String(formData.get('financialImpactAmount') ?? '') || null
  });
  if (result.status !== 'ok') {
    await redirectWithMessage('/ops/inbox', 'error', 'flash.actionFailed');
    return;
  }
  await redirectWithMessage('/ops/inbox', 'notice', 'flash.disputeUpdated');
}

export async function loadConversationDetail(conversationId: string, organizationId?: string | null) {
  const access = await requireUser();
  return getConversationDetail(db(), {
    userId: access.userId,
    conversationId,
    organizationId: organizationId ?? null
  });
}
