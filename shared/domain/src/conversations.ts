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

export type ChatUnlockPolicyConfig = {
  version?: string;
  requireProviderSelected?: boolean;
  requireProposalAccepted?: boolean;
  requireAgreementRecorded?: boolean;
  requireInitialPayment?: boolean;
  requireOpsApproval?: boolean;
  allowShortlistClarification?: boolean;
  completedReadOnly?: boolean;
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
  policy?: ChatUnlockPolicyConfig;
};

/**
 * Configurable unlock policy (v1 defaults).
 * Full buyer–provider posting requires ops approval plus commercial agreement (and payment when applicable).
 */
export function evaluateChatUnlock(input: ChatUnlockInput): ChatUnlockDecision {
  const policy = input.policy ?? {};
  const policyVersion = policy.version ?? CHAT_UNLOCK_POLICY_VERSION;
  const requireProviderSelected = policy.requireProviderSelected ?? true;
  const requireProposalAccepted = policy.requireProposalAccepted ?? false;
  const requireAgreementRecorded = policy.requireAgreementRecorded ?? true;
  const requireInitialPayment = policy.requireInitialPayment ?? false;
  const requireOpsApproval = policy.requireOpsApproval ?? true;
  const allowShortlistClarification = policy.allowShortlistClarification ?? true;
  const completedReadOnly = policy.completedReadOnly ?? true;

  if (input.transactionTerminal) {
    return {
      allowed: true,
      canPost: !completedReadOnly,
      stage: 'completed_or_cancelled',
      reason: completedReadOnly
        ? 'Conversation is read-only after completion or cancellation.'
        : 'Completed conversation remains writable by policy.',
      policyVersion
    };
  }

  const selectionOk =
    (!requireProviderSelected || input.providerSelected) &&
    (!requireProposalAccepted || input.proposalAccepted);
  const commercialOk =
    (!requireAgreementRecorded || input.agreementRecorded || input.transactionActive) &&
    (!requireInitialPayment || input.initialPaymentConfirmed);
  const opsOk = !requireOpsApproval || input.opsApprovedUnlock;

  if (selectionOk && commercialOk && opsOk) {
    return {
      allowed: true,
      canPost: true,
      stage: input.transactionActive ? 'active_transaction' : 'commercial_agreement',
      reason: 'Unlock conditions met under active chat unlock policy.',
      policyVersion
    };
  }

  if (input.providerSelected || input.proposalAccepted) {
    const limited = allowShortlistClarification && input.shortlistClarificationEnabled;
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

/** Attachment download ACL mirrors message visibility for conversation participants. */
export function canDownloadMessageAttachment(input: {
  conversationAccessOk: boolean;
  messageVisibility: MessageVisibility;
  viewerIsExternal: boolean;
}): boolean {
  if (!input.conversationAccessOk) {
    return false;
  }
  return canExternalParticipantSeeMessage(input.messageVisibility, input.viewerIsExternal);
}

export type ChatUnlockChecklistItem = {
  key: string;
  required: boolean;
  met: boolean;
};

/** Operator-facing checklist for unlock policy conditions. */
export function buildChatUnlockChecklist(input: ChatUnlockInput): ChatUnlockChecklistItem[] {
  const policy = input.policy ?? {};
  return [
    {
      key: 'providerSelected',
      required: policy.requireProviderSelected ?? true,
      met: input.providerSelected
    },
    {
      key: 'proposalAccepted',
      required: policy.requireProposalAccepted ?? false,
      met: input.proposalAccepted
    },
    {
      key: 'agreementRecorded',
      required: policy.requireAgreementRecorded ?? true,
      met: input.agreementRecorded || input.transactionActive
    },
    {
      key: 'initialPayment',
      required: policy.requireInitialPayment ?? false,
      met: input.initialPaymentConfirmed
    },
    {
      key: 'opsApproval',
      required: policy.requireOpsApproval ?? true,
      met: input.opsApprovedUnlock
    },
    {
      key: 'transactionActive',
      required: false,
      met: input.transactionActive
    },
    {
      key: 'shortlistClarification',
      required: false,
      met: input.shortlistClarificationEnabled
    }
  ];
}

export function canPostToConversationStatus(status: ConversationStatus): boolean {
  return status === 'open';
}
