ALTER TABLE "commission_overrides" ADD COLUMN IF NOT EXISTS "status" varchar(32) NOT NULL DEFAULT 'approved';
--> statement-breakpoint
ALTER TABLE "commission_overrides" ADD COLUMN IF NOT EXISTS "requested_by_user_id" text;
--> statement-breakpoint
UPDATE "commission_overrides" SET "requested_by_user_id" = "approved_by_user_id" WHERE "requested_by_user_id" IS NULL;
--> statement-breakpoint
ALTER TABLE "commission_overrides" ALTER COLUMN "requested_by_user_id" SET NOT NULL;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "commission_overrides" ALTER COLUMN "approved_by_user_id" DROP NOT NULL;
EXCEPTION WHEN others THEN NULL;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "commission_overrides" ADD CONSTRAINT "commission_overrides_requested_by_user_id_user_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "commission_overrides" ADD CONSTRAINT "commission_overrides_status_check" CHECK ("status" in ('pending', 'approved', 'rejected'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
ALTER TABLE "support_tickets" ADD COLUMN IF NOT EXISTS "commerce_transaction_id" uuid;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "payment_methods" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" text NOT NULL,
  "label" varchar(120) NOT NULL,
  "method_type" varchar(40) NOT NULL,
  "details_masked" varchar(200) DEFAULT '' NOT NULL,
  "is_default" boolean DEFAULT false NOT NULL,
  "active" boolean DEFAULT true NOT NULL,
  "created_by_user_id" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "payment_methods" ADD CONSTRAINT "payment_methods_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "payment_methods" ADD CONSTRAINT "payment_methods_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payment_methods_org_idx" ON "payment_methods" ("organization_id","active");
