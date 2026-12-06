ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "buyer_service_fee_status" varchar(32) DEFAULT 'required' NOT NULL;
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "buyer_service_fee_paid_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "buyer_service_fee_invoice_id" uuid;
--> statement-breakpoint
ALTER TABLE "platform_invoices" ADD COLUMN IF NOT EXISTS "project_id" uuid;
--> statement-breakpoint
ALTER TABLE "platform_invoices" ADD COLUMN IF NOT EXISTS "reference_amount" varchar(32);
--> statement-breakpoint
ALTER TABLE "payment_intents" ADD COLUMN IF NOT EXISTS "project_id" uuid;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "platform_invoices" ADD CONSTRAINT "platform_invoices_project_id_projects_id_fk"
   FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "payment_intents" ADD CONSTRAINT "payment_intents_project_id_projects_id_fk"
   FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "projects" ADD CONSTRAINT "projects_buyer_service_fee_invoice_id_platform_invoices_id_fk"
   FOREIGN KEY ("buyer_service_fee_invoice_id") REFERENCES "public"."platform_invoices"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "projects" ADD CONSTRAINT "projects_buyer_service_fee_status_check"
   CHECK ("buyer_service_fee_status" in ('not_required_legacy', 'required', 'pending', 'paid', 'failed', 'refunded'));
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "platform_invoices_project_idx" ON "platform_invoices" USING btree ("project_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payment_intents_project_idx" ON "payment_intents" USING btree ("project_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "projects_buyer_service_fee_status_idx" ON "projects" USING btree ("buyer_service_fee_status");
--> statement-breakpoint
-- Legacy: already past ops handoff without a paid project-linked fee → no retro charge.
UPDATE "projects"
SET "buyer_service_fee_status" = 'not_required_legacy'
WHERE "status" IN ('approved', 'active', 'completed', 'cancelled')
  AND "buyer_service_fee_status" = 'required'
  AND "buyer_service_fee_paid_at" IS NULL;
--> statement-breakpoint
-- Supersede fixed $49 buyer fee with percentage-of-budget Test Mode rule (admin-configurable).
UPDATE "platform_pricing_rules"
SET "active" = false, "updated_at" = now()
WHERE "code" = 'buyer_service_fee_default' AND "purpose" = 'BUYER_SERVICE_FEE' AND "active" = true;
--> statement-breakpoint
INSERT INTO "platform_pricing_rules" (
  "code", "purpose", "method", "currency", "percentage_rate", "minimum_fee", "description", "active", "version"
)
SELECT
  'buyer_service_fee_default',
  'BUYER_SERVICE_FEE',
  'PERCENTAGE_OF_REFERENCE',
  'USD',
  '2.00',
  '10.00',
  'Blinkera buyer service fee as a percentage of project budget (Test Mode seed — change via Finance admin). Not a project budget charge.',
  true,
  COALESCE((SELECT MAX("version") + 1 FROM "platform_pricing_rules" WHERE "code" = 'buyer_service_fee_default'), 2)
WHERE NOT EXISTS (
  SELECT 1 FROM "platform_pricing_rules"
  WHERE "code" = 'buyer_service_fee_default'
    AND "method" = 'PERCENTAGE_OF_REFERENCE'
    AND "active" = true
);
