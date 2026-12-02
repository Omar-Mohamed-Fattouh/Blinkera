export const commerceTransactionStatuses = [
  'DRAFT',
  'PENDING_AGREEMENT',
  'AWAITING_INITIAL_PAYMENT',
  'ACTIVE',
  'IN_PROGRESS',
  'AWAITING_MILESTONE_APPROVAL',
  'COMPLETED',
  'CANCEL_REQUESTED',
  'CANCELLED',
  'DISPUTED',
  'ON_HOLD',
  'EXPIRED'
] as const;
export type CommerceTransactionStatus = (typeof commerceTransactionStatuses)[number];

export const milestoneStatuses = [
  'pending',
  'submitted',
  'approved',
  'rejected',
  'paid',
  'cancelled'
] as const;
export type MilestoneStatus = (typeof milestoneStatuses)[number];

const transactionTransitions: Record<
  CommerceTransactionStatus,
  readonly CommerceTransactionStatus[]
> = {
  DRAFT: ['PENDING_AGREEMENT', 'CANCELLED', 'EXPIRED'],
  PENDING_AGREEMENT: ['AWAITING_INITIAL_PAYMENT', 'ACTIVE', 'CANCELLED', 'EXPIRED'],
  AWAITING_INITIAL_PAYMENT: ['ACTIVE', 'ON_HOLD', 'CANCELLED', 'EXPIRED', 'DISPUTED'],
  ACTIVE: ['IN_PROGRESS', 'AWAITING_MILESTONE_APPROVAL', 'ON_HOLD', 'CANCEL_REQUESTED', 'DISPUTED', 'COMPLETED'],
  IN_PROGRESS: ['AWAITING_MILESTONE_APPROVAL', 'ON_HOLD', 'CANCEL_REQUESTED', 'DISPUTED', 'COMPLETED'],
  AWAITING_MILESTONE_APPROVAL: ['IN_PROGRESS', 'ACTIVE', 'ON_HOLD', 'DISPUTED', 'COMPLETED'],
  COMPLETED: [],
  CANCEL_REQUESTED: ['CANCELLED', 'ACTIVE', 'IN_PROGRESS', 'DISPUTED'],
  CANCELLED: [],
  DISPUTED: ['ON_HOLD', 'ACTIVE', 'IN_PROGRESS', 'CANCELLED', 'COMPLETED'],
  ON_HOLD: ['ACTIVE', 'IN_PROGRESS', 'CANCELLED', 'DISPUTED', 'EXPIRED'],
  EXPIRED: []
};

export function canTransitionCommerceTransaction(
  from: CommerceTransactionStatus,
  to: CommerceTransactionStatus
): boolean {
  return transactionTransitions[from].includes(to);
}

export function isCommerceTransactionTerminal(status: CommerceTransactionStatus): boolean {
  return status === 'COMPLETED' || status === 'CANCELLED' || status === 'EXPIRED';
}

export function isCommerceTransactionActive(status: CommerceTransactionStatus): boolean {
  return (
    status === 'ACTIVE' ||
    status === 'IN_PROGRESS' ||
    status === 'AWAITING_MILESTONE_APPROVAL'
  );
}

const milestoneTransitions: Record<MilestoneStatus, readonly MilestoneStatus[]> = {
  pending: ['submitted', 'cancelled'],
  submitted: ['approved', 'rejected', 'cancelled'],
  approved: ['paid', 'cancelled'],
  rejected: ['pending', 'cancelled'],
  paid: [],
  cancelled: []
};

export function canTransitionMilestone(from: MilestoneStatus, to: MilestoneStatus): boolean {
  return milestoneTransitions[from].includes(to);
}
