export const notificationKinds = [
  'opportunity_matched',
  'opportunity_published',
  'proposal_submitted',
  'proposal_shortlisted',
  'proposal_withdrawn',
  'negotiation_message',
  'negotiation_closed',
  'requirement_clarification',
  'conversation_message',
  'support_ticket_created',
  'support_ticket_assigned',
  'support_ticket_updated',
  'chat_unlocked',
  'payment_updated',
  'payout_updated',
  'dispute_updated',
  'transaction_updated'
] as const;

export type NotificationKind = (typeof notificationKinds)[number];

export function isNotificationKind(value: string): value is NotificationKind {
  return notificationKinds.some((kind) => kind === value);
}
