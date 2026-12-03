export const negotiationThreadStatuses = ['open', 'closed'] as const;
export type NegotiationThreadStatus = (typeof negotiationThreadStatuses)[number];

export const negotiationParticipantKinds = ['customer', 'provider', 'platform'] as const;
export type NegotiationParticipantKind = (typeof negotiationParticipantKinds)[number];

export const agreementStatuses = ['draft', 'pending_review', 'recorded', 'cancelled'] as const;
export type AgreementStatus = (typeof agreementStatuses)[number];

const threadTransitions: Record<NegotiationThreadStatus, readonly NegotiationThreadStatus[]> = {
  open: ['closed'],
  closed: []
};

const agreementTransitions: Record<AgreementStatus, readonly AgreementStatus[]> = {
  draft: ['pending_review', 'cancelled'],
  pending_review: ['recorded', 'cancelled', 'draft'],
  recorded: [],
  cancelled: []
};

export function isNegotiationThreadStatus(value: string): value is NegotiationThreadStatus {
  return negotiationThreadStatuses.some((status) => status === value);
}

export function isAgreementStatus(value: string): value is AgreementStatus {
  return agreementStatuses.some((status) => status === value);
}

export function canTransitionNegotiationThread(
  from: NegotiationThreadStatus,
  to: NegotiationThreadStatus
): boolean {
  return threadTransitions[from].includes(to);
}

export function canTransitionAgreement(from: AgreementStatus, to: AgreementStatus): boolean {
  return agreementTransitions[from].includes(to);
}

/** Messages are allowed only while the thread is open. */
export function canPostNegotiationMessage(status: NegotiationThreadStatus): boolean {
  return status === 'open';
}

/**
 * Agreements document commercial intent and Blinkera's intermediary role.
 * They do not claim legal e-signature validity by themselves.
 */
export function agreementIntermediaryDisclosure(): string {
  return 'Blinkera records this agreement as an intermediary marketplace record. Contracting parties and legal effect must be confirmed separately; this record is not an electronic signature product.';
}
