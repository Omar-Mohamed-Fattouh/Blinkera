ALTER TABLE "project_requirements"
  ADD COLUMN IF NOT EXISTS "clarification_question" varchar(1000),
  ADD COLUMN IF NOT EXISTS "clarification_answer" varchar(2000),
  ADD COLUMN IF NOT EXISTS "clarification_asked_at" timestamp with time zone,
  ADD COLUMN IF NOT EXISTS "clarification_asked_by_user_id" text,
  ADD COLUMN IF NOT EXISTS "clarification_answered_at" timestamp with time zone,
  ADD COLUMN IF NOT EXISTS "clarification_answered_by_user_id" text;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "project_requirements"
    ADD CONSTRAINT "project_requirements_clarification_asked_by_user_id_user_id_fk"
    FOREIGN KEY ("clarification_asked_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "project_requirements"
    ADD CONSTRAINT "project_requirements_clarification_answered_by_user_id_user_id_fk"
    FOREIGN KEY ("clarification_answered_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
ALTER TABLE "notifications" DROP CONSTRAINT IF EXISTS "notifications_kind_check";
--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_kind_check" CHECK ("kind" in (
  'opportunity_matched',
  'opportunity_published',
  'proposal_submitted',
  'negotiation_message',
  'negotiation_closed',
  'requirement_clarification'
));
