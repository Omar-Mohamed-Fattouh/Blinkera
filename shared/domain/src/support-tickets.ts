export const supportTicketCategories = [
  'general_inquiry',
  'technical_issue',
  'account_issue',
  'project_inquiry',
  'project_modification',
  'provider_inquiry',
  'buyer_complaint',
  'provider_complaint',
  'payment_issue',
  'commission_issue',
  'payout_issue',
  'proposal_issue',
  'transaction_issue',
  'delivery_issue',
  'quality_issue',
  'verification_issue',
  'fraud_or_suspicious',
  'feature_request',
  'other'
] as const;
export type SupportTicketCategory = (typeof supportTicketCategories)[number];

export const supportTicketStatuses = [
  'NEW',
  'OPEN',
  'ASSIGNED',
  'IN_PROGRESS',
  'WAITING_FOR_CUSTOMER',
  'WAITING_FOR_PROVIDER',
  'WAITING_FOR_FINANCE',
  'ESCALATED',
  'RESOLVED',
  'CLOSED',
  'REOPENED'
] as const;
export type SupportTicketStatus = (typeof supportTicketStatuses)[number];

export const supportTicketPriorities = ['LOW', 'NORMAL', 'HIGH', 'URGENT'] as const;
export type SupportTicketPriority = (typeof supportTicketPriorities)[number];

export const supportTeams = [
  'customer_support',
  'provider_support',
  'technical_support',
  'finance_support',
  'operations',
  'dispute_resolution'
] as const;
export type SupportTeam = (typeof supportTeams)[number];

/** First-response / resolution targets in hours (configurable defaults). */
export const defaultSlaTargetsHours: Record<
  SupportTicketPriority,
  { firstResponseHours: number; resolutionHours: number }
> = {
  LOW: { firstResponseHours: 48, resolutionHours: 168 },
  NORMAL: { firstResponseHours: 24, resolutionHours: 72 },
  HIGH: { firstResponseHours: 8, resolutionHours: 48 },
  URGENT: { firstResponseHours: 2, resolutionHours: 24 }
};

const allowedTransitions: Record<SupportTicketStatus, readonly SupportTicketStatus[]> = {
  NEW: ['OPEN', 'ASSIGNED', 'CLOSED'],
  OPEN: ['ASSIGNED', 'IN_PROGRESS', 'WAITING_FOR_CUSTOMER', 'WAITING_FOR_PROVIDER', 'WAITING_FOR_FINANCE', 'ESCALATED', 'RESOLVED', 'CLOSED'],
  ASSIGNED: ['IN_PROGRESS', 'WAITING_FOR_CUSTOMER', 'WAITING_FOR_PROVIDER', 'WAITING_FOR_FINANCE', 'ESCALATED', 'RESOLVED', 'CLOSED'],
  IN_PROGRESS: ['WAITING_FOR_CUSTOMER', 'WAITING_FOR_PROVIDER', 'WAITING_FOR_FINANCE', 'ESCALATED', 'RESOLVED', 'CLOSED'],
  WAITING_FOR_CUSTOMER: ['IN_PROGRESS', 'ASSIGNED', 'ESCALATED', 'RESOLVED', 'CLOSED'],
  WAITING_FOR_PROVIDER: ['IN_PROGRESS', 'ASSIGNED', 'ESCALATED', 'RESOLVED', 'CLOSED'],
  WAITING_FOR_FINANCE: ['IN_PROGRESS', 'ASSIGNED', 'ESCALATED', 'RESOLVED', 'CLOSED'],
  ESCALATED: ['IN_PROGRESS', 'ASSIGNED', 'WAITING_FOR_FINANCE', 'RESOLVED', 'CLOSED'],
  RESOLVED: ['CLOSED', 'REOPENED'],
  CLOSED: ['REOPENED'],
  REOPENED: ['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'ESCALATED', 'RESOLVED', 'CLOSED']
};

export function canTransitionSupportTicket(
  from: SupportTicketStatus,
  to: SupportTicketStatus
): boolean {
  return allowedTransitions[from].includes(to);
}

export function isSupportTicketTerminal(status: SupportTicketStatus): boolean {
  return status === 'CLOSED';
}

export type SlaMeasurement = {
  firstResponseHours: number | null;
  resolutionHours: number | null;
  firstResponseBreached: boolean | null;
  resolutionBreached: boolean | null;
};

/**
 * Compute SLA outcomes only when timestamps exist. Never claims "met" without data.
 */
export function measureSupportSla(input: {
  priority: SupportTicketPriority;
  createdAt: Date;
  firstResponseAt: Date | null;
  resolvedAt: Date | null;
  targets?: { firstResponseHours: number; resolutionHours: number };
}): SlaMeasurement {
  const targets = input.targets ?? defaultSlaTargetsHours[input.priority];
  const createdMs = input.createdAt.getTime();

  let firstResponseHours: number | null = null;
  let firstResponseBreached: boolean | null = null;
  if (input.firstResponseAt) {
    firstResponseHours = (input.firstResponseAt.getTime() - createdMs) / 3_600_000;
    firstResponseBreached = firstResponseHours > targets.firstResponseHours;
  }

  let resolutionHours: number | null = null;
  let resolutionBreached: boolean | null = null;
  if (input.resolvedAt) {
    resolutionHours = (input.resolvedAt.getTime() - createdMs) / 3_600_000;
    resolutionBreached = resolutionHours > targets.resolutionHours;
  }

  return {
    firstResponseHours,
    resolutionHours,
    firstResponseBreached,
    resolutionBreached
  };
}
