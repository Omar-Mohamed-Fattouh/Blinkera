export const payoutStatuses = [
  'PENDING',
  'APPROVED',
  'PROCESSING',
  'PAID',
  'FAILED',
  'CANCELLED',
  'REVERSED'
] as const;
export type PayoutStatus = (typeof payoutStatuses)[number];

const payoutTransitions: Record<PayoutStatus, readonly PayoutStatus[]> = {
  PENDING: ['APPROVED', 'CANCELLED'],
  APPROVED: ['PROCESSING', 'CANCELLED'],
  PROCESSING: ['PAID', 'FAILED', 'CANCELLED'],
  PAID: ['REVERSED'],
  FAILED: ['PENDING', 'CANCELLED'],
  CANCELLED: [],
  REVERSED: []
};

export function canTransitionPayout(from: PayoutStatus, to: PayoutStatus): boolean {
  return payoutTransitions[from].includes(to);
}

/**
 * PAID requires evidence reference (sandbox payout id, bank reference, or finance evidence note).
 */
export function canMarkPayoutPaid(input: {
  from: PayoutStatus;
  evidenceReference: string | null | undefined;
}): boolean {
  if (!canTransitionPayout(input.from, 'PAID') && input.from !== 'PROCESSING') {
    return false;
  }
  if (input.from !== 'PROCESSING' && input.from !== 'APPROVED') {
    return canTransitionPayout(input.from, 'PAID');
  }
  return Boolean(input.evidenceReference?.trim());
}
