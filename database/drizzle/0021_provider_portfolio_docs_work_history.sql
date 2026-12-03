ALTER TABLE "provider_profiles" ADD COLUMN IF NOT EXISTS "attributes_json" text NOT NULL DEFAULT '{}';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provider_portfolio_items" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" text NOT NULL,
  "title" varchar(160) NOT NULL,
  "summary" varchar(1000) NOT NULL DEFAULT '',
  "industry" varchar(120) NOT NULL DEFAULT '',
  "category_slug" varchar(80),
  "role" varchar(160) NOT NULL DEFAULT '',
  "external_url" varchar(500) NOT NULL DEFAULT '',
  "published" boolean NOT NULL DEFAULT false,
  "sort_order" integer NOT NULL DEFAULT 0,
  "created_by_user_id" text NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "provider_portfolio_items"
    ADD CONSTRAINT "provider_portfolio_items_org_fk"
    FOREIGN KEY ("organization_id") REFERENCES "provider_profiles"("organization_id")
    ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "provider_portfolio_items"
    ADD CONSTRAINT "provider_portfolio_items_user_fk"
    FOREIGN KEY ("created_by_user_id") REFERENCES "user"("id")
    ON DELETE restrict ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "provider_portfolio_items"
    ADD CONSTRAINT "provider_portfolio_items_category_fk"
    FOREIGN KEY ("category_slug") REFERENCES "categories"("slug")
    ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "provider_portfolio_org_idx" ON "provider_portfolio_items" ("organization_id", "sort_order");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provider_verification_documents" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" text NOT NULL,
  "document_kind" varchar(64) NOT NULL,
  "title" varchar(160) NOT NULL,
  "storage_ref" varchar(500) NOT NULL DEFAULT '',
  "notes" varchar(500) NOT NULL DEFAULT '',
  "status" varchar(32) NOT NULL DEFAULT 'submitted',
  "expires_at" timestamp with time zone,
  "reviewed_by_user_id" text,
  "reviewed_at" timestamp with time zone,
  "review_notes" varchar(500) NOT NULL DEFAULT '',
  "submitted_by_user_id" text NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "provider_verification_documents"
    ADD CONSTRAINT "provider_verification_documents_org_fk"
    FOREIGN KEY ("organization_id") REFERENCES "provider_profiles"("organization_id")
    ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "provider_verification_documents"
    ADD CONSTRAINT "provider_verification_documents_submitter_fk"
    FOREIGN KEY ("submitted_by_user_id") REFERENCES "user"("id")
    ON DELETE restrict ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "provider_verification_documents"
    ADD CONSTRAINT "provider_verification_documents_reviewer_fk"
    FOREIGN KEY ("reviewed_by_user_id") REFERENCES "user"("id")
    ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
ALTER TABLE "provider_verification_documents" DROP CONSTRAINT IF EXISTS "provider_verification_documents_status_check";
--> statement-breakpoint
ALTER TABLE "provider_verification_documents" ADD CONSTRAINT "provider_verification_documents_status_check"
  CHECK ("status" in ('submitted', 'under_review', 'accepted', 'rejected', 'expired'));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "provider_verification_docs_org_idx" ON "provider_verification_documents" ("organization_id", "created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "provider_work_history" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" text NOT NULL,
  "title" varchar(160) NOT NULL,
  "category_slug" varchar(80),
  "customer_visible_summary" varchar(1000) NOT NULL DEFAULT '',
  "completed_at" timestamp with time zone,
  "verified_completion" boolean NOT NULL DEFAULT false,
  "source_agreement_id" uuid,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "provider_work_history"
    ADD CONSTRAINT "provider_work_history_org_fk"
    FOREIGN KEY ("organization_id") REFERENCES "provider_profiles"("organization_id")
    ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "provider_work_history_org_idx" ON "provider_work_history" ("organization_id", "completed_at");
