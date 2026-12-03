ALTER TABLE "proposals"
  ADD COLUMN IF NOT EXISTS "expires_at" timestamp with time zone;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "proposals_expires_at_idx" ON "proposals" ("expires_at");
--> statement-breakpoint
ALTER TABLE "proposals" DROP CONSTRAINT IF EXISTS "proposals_status_check";
--> statement-breakpoint
ALTER TABLE "proposals" ADD CONSTRAINT "proposals_status_check" CHECK ("status" in (
  'draft',
  'submitted',
  'under_review',
  'shortlisted',
  'rejected',
  'withdrawn',
  'accepted',
  'expired'
));
--> statement-breakpoint
ALTER TABLE "proposal_events" ALTER COLUMN "actor_user_id" DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE "proposal_events" DROP CONSTRAINT IF EXISTS "proposal_events_type_check";
--> statement-breakpoint
ALTER TABLE "proposal_events" ADD CONSTRAINT "proposal_events_type_check" CHECK ("event_type" in (
  'created',
  'revised',
  'submitted',
  'withdrawn',
  'status_changed',
  'evaluated',
  'shortlisted',
  'expired'
));
--> statement-breakpoint
UPDATE "proposals"
SET "expires_at" = "updated_at" + interval '30 days'
WHERE "status" in ('submitted', 'under_review')
  AND "expires_at" IS NULL;
