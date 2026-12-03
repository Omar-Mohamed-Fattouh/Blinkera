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

/**
 * Open (unpaid) milestones that must be cancelled when a commerce transaction is cancelled mid-flight.
 * Paid milestones stay paid for ledger honesty — refunds are a separate finance path.
 */
export function shouldCancelMilestoneOnTransactionCancel(status: string): boolean {
  return (
    status === 'pending'
    || status === 'submitted'
    || status === 'approved'
    || status === 'rejected'
  );
}

export function canRequestCommerceCancellation(status: CommerceTransactionStatus): boolean {
  return canTransitionCommerceTransaction(status, 'CANCEL_REQUESTED')
    || canTransitionCommerceTransaction(status, 'CANCELLED');
}

export function cancelTargetsForTransactionStatus(
  status: CommerceTransactionStatus
): CommerceTransactionStatus | null {
  if (canTransitionCommerceTransaction(status, 'CANCELLED')) {
    return 'CANCELLED';
  }
  if (canTransitionCommerceTransaction(status, 'CANCEL_REQUESTED')) {
    return 'CANCEL_REQUESTED';
  }
  return null;
}
