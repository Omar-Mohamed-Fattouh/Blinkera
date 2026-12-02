CREATE TABLE IF NOT EXISTS "ai_discovery_sessions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" text,
  "organization_id" text,
  "locale" varchar(8) NOT NULL DEFAULT 'en',
  "idea_text" varchar(2000) NOT NULL DEFAULT '',
  "stage" varchar(64) NOT NULL DEFAULT 'EARLY_IDEA',
  "completeness_score" integer NOT NULL DEFAULT 0,
  "answers_json" text NOT NULL DEFAULT '[]',
  "adapter" varchar(32) NOT NULL DEFAULT 'deterministic_dev',
  "prompt_version" varchar(80) NOT NULL DEFAULT 'business-discovery.turn.v1',
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "ai_discovery_sessions"
    ADD CONSTRAINT "ai_discovery_sessions_user_fk"
    FOREIGN KEY ("user_id") REFERENCES "user"("id")
    ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "ai_discovery_sessions"
    ADD CONSTRAINT "ai_discovery_sessions_org_fk"
    FOREIGN KEY ("organization_id") REFERENCES "organization"("id")
    ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
ALTER TABLE "ai_discovery_sessions" DROP CONSTRAINT IF EXISTS "ai_discovery_sessions_score_check";
--> statement-breakpoint
ALTER TABLE "ai_discovery_sessions" ADD CONSTRAINT "ai_discovery_sessions_score_check"
  CHECK ("completeness_score" >= 0 AND "completeness_score" <= 100);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_discovery_sessions_user_idx" ON "ai_discovery_sessions" ("user_id", "updated_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ai_blueprint_versions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "discovery_session_id" uuid NOT NULL,
  "project_id" uuid,
  "version_number" integer NOT NULL DEFAULT 1,
  "blueprint_json" text NOT NULL,
  "adapter" varchar(32) NOT NULL DEFAULT 'deterministic_dev',
  "prompt_version" varchar(80) NOT NULL,
  "created_by_user_id" text,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "ai_blueprint_versions"
    ADD CONSTRAINT "ai_blueprint_versions_session_fk"
    FOREIGN KEY ("discovery_session_id") REFERENCES "ai_discovery_sessions"("id")
    ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "ai_blueprint_versions"
    ADD CONSTRAINT "ai_blueprint_versions_project_fk"
    FOREIGN KEY ("project_id") REFERENCES "projects"("id")
    ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "ai_blueprint_versions"
    ADD CONSTRAINT "ai_blueprint_versions_user_fk"
    FOREIGN KEY ("created_by_user_id") REFERENCES "user"("id")
    ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "ai_blueprint_versions"
    ADD CONSTRAINT "ai_blueprint_versions_session_version_unique" UNIQUE ("discovery_session_id", "version_number");
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_blueprint_versions_session_idx" ON "ai_blueprint_versions" ("discovery_session_id", "created_at");
