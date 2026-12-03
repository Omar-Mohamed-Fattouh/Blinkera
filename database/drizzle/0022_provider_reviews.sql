CREATE TABLE IF NOT EXISTS "provider_reviews" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "provider_organization_id" text NOT NULL,
  "customer_organization_id" text NOT NULL,
  "agreement_id" uuid NOT NULL,
  "rating" integer NOT NULL,
  "body" varchar(1000) NOT NULL DEFAULT '',
  "published" boolean NOT NULL DEFAULT true,
  "created_by_user_id" text NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "provider_reviews"
    ADD CONSTRAINT "provider_reviews_provider_fk"
    FOREIGN KEY ("provider_organization_id") REFERENCES "provider_profiles"("organization_id")
    ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "provider_reviews"
    ADD CONSTRAINT "provider_reviews_customer_fk"
    FOREIGN KEY ("customer_organization_id") REFERENCES "organization"("id")
    ON DELETE restrict ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "provider_reviews"
    ADD CONSTRAINT "provider_reviews_agreement_fk"
    FOREIGN KEY ("agreement_id") REFERENCES "agreements"("id")
    ON DELETE restrict ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "provider_reviews"
    ADD CONSTRAINT "provider_reviews_user_fk"
    FOREIGN KEY ("created_by_user_id") REFERENCES "user"("id")
    ON DELETE restrict ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "provider_reviews"
    ADD CONSTRAINT "provider_reviews_agreement_unique" UNIQUE ("agreement_id");
EXCEPTION WHEN duplicate_object THEN null; END $$;
--> statement-breakpoint
ALTER TABLE "provider_reviews" DROP CONSTRAINT IF EXISTS "provider_reviews_rating_check";
--> statement-breakpoint
ALTER TABLE "provider_reviews" ADD CONSTRAINT "provider_reviews_rating_check"
  CHECK ("rating" >= 1 AND "rating" <= 5);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "provider_reviews_provider_idx" ON "provider_reviews" ("provider_organization_id", "created_at");
