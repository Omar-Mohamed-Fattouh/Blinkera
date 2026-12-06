ALTER TABLE "payment_intents" DROP CONSTRAINT IF EXISTS "payment_intents_provider_check";
--> statement-breakpoint
ALTER TABLE "payment_intents" ADD CONSTRAINT "payment_intents_provider_check" CHECK ("payment_intents"."provider_id" in ('sandbox', 'paymob', 'stripe'));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "platform_pricing_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(80) NOT NULL,
	"purpose" varchar(64) NOT NULL,
	"method" varchar(40) NOT NULL,
	"currency" varchar(3) NOT NULL,
	"fixed_amount" varchar(32),
	"percentage_rate" varchar(32),
	"minimum_fee" varchar(32),
	"maximum_fee" varchar(32),
	"description" varchar(500) DEFAULT '' NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"effective_from" timestamp with time zone DEFAULT now() NOT NULL,
	"effective_to" timestamp with time zone,
	"created_by_user_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "platform_pricing_rules_code_version_unique" UNIQUE("code","version"),
	CONSTRAINT "platform_pricing_rules_purpose_check" CHECK ("purpose" in ('BUYER_SERVICE_FEE', 'PROVIDER_OPPORTUNITY_ACCESS', 'PROVIDER_SUBSCRIPTION', 'PREMIUM_PLATFORM_SERVICE', 'OTHER_APPROVED_PLATFORM_FEE')),
	CONSTRAINT "platform_pricing_rules_method_check" CHECK ("method" in ('FIXED_AMOUNT', 'PERCENTAGE_OF_REFERENCE', 'TIERED_PERCENTAGE', 'SUBSCRIPTION', 'PER_QUALIFIED_OPPORTUNITY', 'PER_CONNECTION'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "platform_invoices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"invoice_number" varchar(40) NOT NULL,
	"organization_id" text NOT NULL,
	"payer_user_id" text NOT NULL,
	"purpose" varchar(64) NOT NULL,
	"status" varchar(32) DEFAULT 'draft' NOT NULL,
	"currency" varchar(3) NOT NULL,
	"subtotal" varchar(32) NOT NULL,
	"tax_total" varchar(32) DEFAULT '0.00' NOT NULL,
	"total" varchar(32) NOT NULL,
	"pricing_rule_id" uuid,
	"pricing_snapshot_json" text NOT NULL,
	"description" varchar(1000) DEFAULT '' NOT NULL,
	"due_at" timestamp with time zone,
	"issued_at" timestamp with time zone,
	"paid_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "platform_invoices_number_unique" UNIQUE("invoice_number"),
	CONSTRAINT "platform_invoices_purpose_check" CHECK ("purpose" in ('BUYER_SERVICE_FEE', 'PROVIDER_OPPORTUNITY_ACCESS', 'PROVIDER_SUBSCRIPTION', 'PREMIUM_PLATFORM_SERVICE', 'OTHER_APPROVED_PLATFORM_FEE')),
	CONSTRAINT "platform_invoices_status_check" CHECK ("status" in ('draft', 'issued', 'paid', 'void', 'refunded', 'partially_refunded'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "platform_invoice_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"invoice_id" uuid NOT NULL,
	"description" varchar(500) NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"unit_amount" varchar(32) NOT NULL,
	"line_total" varchar(32) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "payment_intents" ADD COLUMN IF NOT EXISTS "platform_invoice_id" uuid;
--> statement-breakpoint
ALTER TABLE "payment_intents" ADD COLUMN IF NOT EXISTS "purpose" varchar(64);
--> statement-breakpoint
ALTER TABLE "payment_intents" ADD COLUMN IF NOT EXISTS "public_reference" varchar(40);
--> statement-breakpoint
ALTER TABLE "payment_intents" ADD COLUMN IF NOT EXISTS "checkout_session_id" varchar(160);
--> statement-breakpoint
ALTER TABLE "payment_intents" ADD COLUMN IF NOT EXISTS "pricing_snapshot_json" text;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "platform_pricing_rules" ADD CONSTRAINT "platform_pricing_rules_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "platform_invoices" ADD CONSTRAINT "platform_invoices_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "platform_invoices" ADD CONSTRAINT "platform_invoices_payer_user_id_user_id_fk" FOREIGN KEY ("payer_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "platform_invoices" ADD CONSTRAINT "platform_invoices_pricing_rule_id_platform_pricing_rules_id_fk" FOREIGN KEY ("pricing_rule_id") REFERENCES "public"."platform_pricing_rules"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "platform_invoice_lines" ADD CONSTRAINT "platform_invoice_lines_invoice_id_platform_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."platform_invoices"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "payment_intents" ADD CONSTRAINT "payment_intents_platform_invoice_id_platform_invoices_id_fk" FOREIGN KEY ("platform_invoice_id") REFERENCES "public"."platform_invoices"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "platform_pricing_rules_purpose_active_idx" ON "platform_pricing_rules" USING btree ("purpose","active");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "platform_invoices_org_status_idx" ON "platform_invoices" USING btree ("organization_id","status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "platform_invoice_lines_invoice_idx" ON "platform_invoice_lines" USING btree ("invoice_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payment_intents_invoice_idx" ON "payment_intents" USING btree ("platform_invoice_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payment_intents_checkout_session_idx" ON "payment_intents" USING btree ("checkout_session_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "payment_intents_public_reference_unique" ON "payment_intents" USING btree ("public_reference");
--> statement-breakpoint
INSERT INTO "platform_pricing_rules" (
  "code", "purpose", "method", "currency", "fixed_amount", "description", "active", "version"
)
SELECT 'buyer_service_fee_default', 'BUYER_SERVICE_FEE', 'FIXED_AMOUNT', 'USD', '49.00',
  'Default Blinkera buyer platform service fee (configurable — not a project budget charge).', true, 1
WHERE NOT EXISTS (
  SELECT 1 FROM "platform_pricing_rules" WHERE "code" = 'buyer_service_fee_default' AND "version" = 1
);
--> statement-breakpoint
INSERT INTO "platform_pricing_rules" (
  "code", "purpose", "method", "currency", "fixed_amount", "description", "active", "version"
)
SELECT 'provider_opportunity_access_default', 'PROVIDER_OPPORTUNITY_ACCESS', 'FIXED_AMOUNT', 'USD', '29.00',
  'Default Blinkera provider qualified-opportunity access fee (configurable).', true, 1
WHERE NOT EXISTS (
  SELECT 1 FROM "platform_pricing_rules" WHERE "code" = 'provider_opportunity_access_default' AND "version" = 1
);
