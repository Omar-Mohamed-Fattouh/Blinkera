CREATE TABLE IF NOT EXISTS "provider_types" (
  "slug" varchar(80) PRIMARY KEY,
  "label" varchar(120) NOT NULL,
  "description" varchar(500) NOT NULL DEFAULT '',
  "suggested_category_slugs_json" text NOT NULL DEFAULT '[]',
  "sort_order" integer NOT NULL DEFAULT 100,
  "active" boolean NOT NULL DEFAULT true,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "provider_types_label_unique" ON "provider_types" ("label");
--> statement-breakpoint
ALTER TABLE "provider_profiles" ADD COLUMN IF NOT EXISTS "provider_type_slug" varchar(80);
--> statement-breakpoint
ALTER TABLE "provider_profiles" ADD COLUMN IF NOT EXISTS "legal_name" varchar(160) NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE "provider_profiles" ADD COLUMN IF NOT EXISTS "website_url" varchar(300) NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE "provider_profiles" ADD COLUMN IF NOT EXISTS "hq_country" varchar(80) NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE "provider_profiles" ADD COLUMN IF NOT EXISTS "hq_city" varchar(120) NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE "provider_profiles" ADD COLUMN IF NOT EXISTS "year_established" integer;
--> statement-breakpoint
ALTER TABLE "provider_profiles" ADD COLUMN IF NOT EXISTS "employee_band" varchar(32) NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE "provider_profiles" ADD COLUMN IF NOT EXISTS "verification_status" varchar(32) NOT NULL DEFAULT 'unverified';
--> statement-breakpoint
ALTER TABLE "provider_profiles" ADD COLUMN IF NOT EXISTS "onboarding_step" varchar(32) NOT NULL DEFAULT 'identity';
--> statement-breakpoint
ALTER TABLE "provider_profiles" ADD COLUMN IF NOT EXISTS "profile_completeness" integer NOT NULL DEFAULT 0;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "provider_profiles"
    ADD CONSTRAINT "provider_profiles_provider_type_fk"
    FOREIGN KEY ("provider_type_slug") REFERENCES "provider_types"("slug")
    ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
ALTER TABLE "provider_profiles" DROP CONSTRAINT IF EXISTS "provider_profiles_verification_status_check";
--> statement-breakpoint
ALTER TABLE "provider_profiles" ADD CONSTRAINT "provider_profiles_verification_status_check"
  CHECK ("verification_status" in (
    'unverified',
    'profile_incomplete',
    'documents_submitted',
    'under_review',
    'verified',
    'rejected',
    'expired'
  ));
--> statement-breakpoint
ALTER TABLE "provider_profiles" DROP CONSTRAINT IF EXISTS "provider_profiles_completeness_check";
--> statement-breakpoint
ALTER TABLE "provider_profiles" ADD CONSTRAINT "provider_profiles_completeness_check"
  CHECK ("profile_completeness" >= 0 AND "profile_completeness" <= 100);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "provider_profiles_type_idx" ON "provider_profiles" ("provider_type_slug");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "provider_profiles_verification_idx" ON "provider_profiles" ("verification_status");
