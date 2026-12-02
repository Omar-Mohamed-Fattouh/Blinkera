export const conversationTypes = [
  'SUPPORT_TICKET',
  'PROJECT_BUYER_OPERATIONS',
  'PROJECT_PROVIDER_OPERATIONS',
  'BUYER_PROVIDER_TRANSACTION',
  'INTERNAL_OPERATIONS',
  'DISPUTE_CASE'
] as const;
export type ConversationType = (typeof conversationTypes)[number];

export const conversationStatuses = ['open', 'locked', 'read_only', 'archived', 'closed'] as const;
export type ConversationStatus = (typeof conversationStatuses)[number];

export const conversationParticipantRoles = [
  'buyer',
  'provider',
  'ops',
  'support',
  'finance',
  'system'
] as const;
export type ConversationParticipantRole = (typeof conversationParticipantRoles)[number];

export const messageVisibilities = ['customer_visible', 'internal'] as const;
export type MessageVisibility = (typeof messageVisibilities)[number];

export const chatUnlockStages = [
  'before_selection',
  'shortlisted',
  'commercial_agreement',
  'active_transaction',
  'completed_or_cancelled'
] as const;
export type ChatUnlockStage = (typeof chatUnlockStages)[number];

export const CHAT_UNLOCK_POLICY_VERSION = 'cfm-unlock-v1';

export type ChatUnlockDecision = {
  allowed: boolean;
  canPost: boolean;
  stage: ChatUnlockStage;
  reason: string;
  policyVersion: string;
};

export type ChatUnlockInput = {
  providerSelected: boolean;
  proposalAccepted: boolean;
  agreementRecorded: boolean;
  initialPaymentConfirmed: boolean;
  opsApprovedUnlock: boolean;
  transactionActive: boolean;
  transactionTerminal: boolean;
  /** When true, allow limited clarification posting while shortlisted even without full unlock. */
  shortlistClarificationEnabled: boolean;
};

/**
 * Configurable unlock policy (v1 defaults).
 * Full buyer–provider posting requires ops approval plus commercial agreement (and payment when applicable).
 */
export function evaluateChatUnlock(input: ChatUnlockInput): ChatUnlockDecision {
  const policyVersion = CHAT_UNLOCK_POLICY_VERSION;

  if (input.transactionTerminal) {
    return {
      allowed: true,
      canPost: false,
      stage: 'completed_or_cancelled',
      reason: 'Conversation is read-only after completion or cancellation.',
      policyVersion
    };
  }

  if (input.opsApprovedUnlock && (input.agreementRecorded || input.transactionActive)) {
    return {
      allowed: true,
      canPost: true,
      stage: input.transactionActive ? 'active_transaction' : 'commercial_agreement',
      reason: 'Ops approved unlock after commercial agreement.',
      policyVersion
    };
  }

  if (input.opsApprovedUnlock && input.initialPaymentConfirmed) {
    return {
      allowed: true,
      canPost: true,
      stage: 'commercial_agreement',
      reason: 'Ops approved unlock after confirmed initial payment.',
      policyVersion
    };
  }

  if (input.providerSelected || input.proposalAccepted) {
    const limited = input.shortlistClarificationEnabled;
    return {
      allowed: limited,
      canPost: limited,
      stage: 'shortlisted',
      reason: limited
        ? 'Shortlist clarification channel enabled by Operations.'
        : 'Provider shortlisted; full chat remains locked until unlock conditions are met.',
      policyVersion
    };
  }

  return {
    allowed: false,
    canPost: false,
    stage: 'before_selection',
    reason: 'Direct buyer–provider chat is locked before provider selection.',
    policyVersion
  };
}

export function canExternalParticipantSeeMessage(
  visibility: MessageVisibility,
  viewerIsExternal: boolean
): boolean {
  if (!viewerIsExternal) {
    return true;
  }
  return visibility === 'customer_visible';
}

export function canPostToConversationStatus(status: ConversationStatus): boolean {
  return status === 'open';
}
