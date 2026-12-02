ALTER TABLE "notifications" DROP CONSTRAINT IF EXISTS "notifications_kind_check";
--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_kind_check" CHECK ("kind" in (
  'opportunity_matched',
  'opportunity_published',
  'proposal_submitted',
  'proposal_shortlisted',
  'negotiation_message',
  'negotiation_closed',
  'requirement_clarification'
));
