ALTER TABLE "notifications" DROP CONSTRAINT IF EXISTS "notifications_kind_check";
--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_kind_check" CHECK ("kind" in (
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
));
