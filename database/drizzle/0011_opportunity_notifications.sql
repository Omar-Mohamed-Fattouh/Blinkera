ALTER TABLE "notifications" DROP CONSTRAINT "notifications_kind_check";
--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_kind_check" CHECK ("notifications"."kind" in ('opportunity_matched', 'opportunity_published', 'proposal_submitted', 'negotiation_message', 'negotiation_closed'));
