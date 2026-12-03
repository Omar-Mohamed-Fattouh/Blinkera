export const disputeCategories = [
  'general_complaint',
  'quality_dispute',
  'delivery_dispute',
  'scope_dispute',
  'payment_dispute',
  'cancellation_dispute',
  'misrepresentation',
  'fraud_concern'
] as const;
export type DisputeCategory = (typeof disputeCategories)[number];

export const disputeStatuses = [
  'OPEN',
  'UNDER_REVIEW',
  'EVIDENCE_REQUESTED',
  'MEDIATION',
  'DECISION_PENDING',
  'RESOLVED',
  'REJECTED',
  'APPEALED',
  'CLOSED'
] as const;
export type DisputeStatus = (typeof disputeStatuses)[number];

const disputeTransitions: Record<DisputeStatus, readonly DisputeStatus[]> = {
  OPEN: ['UNDER_REVIEW', 'EVIDENCE_REQUESTED', 'CLOSED'],
  UNDER_REVIEW: ['EVIDENCE_REQUESTED', 'MEDIATION', 'DECISION_PENDING', 'CLOSED'],
  EVIDENCE_REQUESTED: ['UNDER_REVIEW', 'MEDIATION', 'CLOSED'],
  MEDIATION: ['DECISION_PENDING', 'UNDER_REVIEW', 'CLOSED'],
  DECISION_PENDING: ['RESOLVED', 'REJECTED', 'MEDIATION'],
  RESOLVED: ['APPEALED', 'CLOSED'],
  REJECTED: ['APPEALED', 'CLOSED'],
  APPEALED: ['UNDER_REVIEW', 'DECISION_PENDING', 'CLOSED'],
  CLOSED: []
};

export function canTransitionDispute(from: DisputeStatus, to: DisputeStatus): boolean {
  return disputeTransitions[from].includes(to);
}
