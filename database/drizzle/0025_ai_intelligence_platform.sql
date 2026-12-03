CREATE TABLE IF NOT EXISTS "ai_embeddings" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "owner_kind" varchar(40) NOT NULL,
  "owner_id" varchar(80) NOT NULL,
  "model" varchar(80) NOT NULL,
  "adapter" varchar(40) NOT NULL,
  "dimensions" integer NOT NULL,
  "vector_json" text NOT NULL,
  "content_hash" varchar(64) NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "ai_embeddings"
    ADD CONSTRAINT "ai_embeddings_owner_model_unique" UNIQUE ("owner_kind", "owner_id", "model");
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_embeddings_owner_idx" ON "ai_embeddings" ("owner_kind", "owner_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ai_memory_items" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "scope_kind" varchar(40) NOT NULL,
  "scope_id" varchar(80) NOT NULL,
  "user_id" text,
  "organization_id" text,
  "project_id" uuid,
  "key" varchar(120) NOT NULL,
  "value_json" text NOT NULL,
  "source" varchar(40) NOT NULL DEFAULT 'customer_confirmed',
  "version" integer NOT NULL DEFAULT 1,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_memory_scope_idx" ON "ai_memory_items" ("scope_kind", "scope_id", "key");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ai_user_feedback" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" text NOT NULL,
  "organization_id" text,
  "target_kind" varchar(40) NOT NULL,
  "target_id" varchar(80) NOT NULL,
  "rating" integer,
  "helpful" boolean,
  "comment" varchar(1000) NOT NULL DEFAULT '',
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_user_feedback_target_idx" ON "ai_user_feedback" ("target_kind", "target_id", "created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ai_research_sources" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "session_id" uuid,
  "project_id" uuid,
  "query" varchar(500) NOT NULL,
  "title" varchar(300) NOT NULL,
  "url" varchar(1000) NOT NULL DEFAULT '',
  "snippet" varchar(2000) NOT NULL DEFAULT '',
  "retrieved_at" timestamp with time zone NOT NULL DEFAULT now(),
  "reliability" varchar(40) NOT NULL DEFAULT 'unverified',
  "adapter" varchar(40) NOT NULL,
  "created_by_user_id" text
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_research_sources_session_idx" ON "ai_research_sources" ("session_id", "retrieved_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ai_discovery_documents" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "session_id" uuid NOT NULL,
  "file_name" varchar(260) NOT NULL,
  "mime_type" varchar(120) NOT NULL DEFAULT 'text/plain',
  "storage_ref" varchar(500) NOT NULL DEFAULT '',
  "extracted_text" text NOT NULL DEFAULT '',
  "extraction_adapter" varchar(40) NOT NULL DEFAULT 'deterministic_dev',
  "review_status" varchar(32) NOT NULL DEFAULT 'pending_review',
  "uploaded_by_user_id" text,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "ai_discovery_documents"
    ADD CONSTRAINT "ai_discovery_documents_session_fk"
    FOREIGN KEY ("session_id") REFERENCES "ai_discovery_sessions"("id")
    ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_discovery_documents_session_idx" ON "ai_discovery_documents" ("session_id", "created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ai_runs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "workflow" varchar(80) NOT NULL,
  "status" varchar(32) NOT NULL DEFAULT 'queued',
  "adapter" varchar(40) NOT NULL DEFAULT 'deterministic_dev',
  "prompt_version" varchar(80) NOT NULL DEFAULT '',
  "organization_id" text,
  "project_id" uuid,
  "user_id" text,
  "input_json" text NOT NULL DEFAULT '{}',
  "output_json" text NOT NULL DEFAULT '{}',
  "error_code" varchar(80),
  "estimated_cost_usd" varchar(32),
  "duration_ms" integer,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_runs_workflow_created_idx" ON "ai_runs" ("workflow", "created_at");
