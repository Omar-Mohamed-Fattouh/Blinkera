ALTER TABLE "ai_discovery_sessions"
  ADD COLUMN IF NOT EXISTS "brief_json" text;
--> statement-breakpoint
ALTER TABLE "ai_discovery_sessions"
  ADD COLUMN IF NOT EXISTS "project_id" uuid;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "ai_discovery_sessions"
    ADD CONSTRAINT "ai_discovery_sessions_project_fk"
    FOREIGN KEY ("project_id") REFERENCES "projects"("id")
    ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ai_discovery_messages" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "session_id" uuid NOT NULL,
  "role" varchar(16) NOT NULL,
  "content" text NOT NULL,
  "metadata_json" text NOT NULL DEFAULT '{}',
  "attachment_id" uuid,
  "adapter" varchar(32),
  "prompt_version" varchar(80),
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "ai_discovery_messages"
    ADD CONSTRAINT "ai_discovery_messages_session_fk"
    FOREIGN KEY ("session_id") REFERENCES "ai_discovery_sessions"("id")
    ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "ai_discovery_messages"
    ADD CONSTRAINT "ai_discovery_messages_attachment_fk"
    FOREIGN KEY ("attachment_id") REFERENCES "ai_discovery_documents"("id")
    ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
ALTER TABLE "ai_discovery_messages" DROP CONSTRAINT IF EXISTS "ai_discovery_messages_role_check";
--> statement-breakpoint
ALTER TABLE "ai_discovery_messages" ADD CONSTRAINT "ai_discovery_messages_role_check"
  CHECK ("role" IN ('user', 'assistant', 'system'));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_discovery_messages_session_idx"
  ON "ai_discovery_messages" ("session_id", "created_at");
