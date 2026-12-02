CREATE TABLE IF NOT EXISTS "chat_unlock_policies" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "version" varchar(40) NOT NULL,
  "name" varchar(120) NOT NULL,
  "require_provider_selected" boolean DEFAULT true NOT NULL,
  "require_proposal_accepted" boolean DEFAULT false NOT NULL,
  "require_agreement_recorded" boolean DEFAULT true NOT NULL,
  "require_initial_payment" boolean DEFAULT false NOT NULL,
  "require_ops_approval" boolean DEFAULT true NOT NULL,
  "allow_shortlist_clarification" boolean DEFAULT true NOT NULL,
  "completed_read_only" boolean DEFAULT true NOT NULL,
  "active" boolean DEFAULT true NOT NULL,
  "created_by_user_id" text NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "sla_targets" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "priority" varchar(16) NOT NULL,
  "first_response_hours" integer NOT NULL,
  "resolution_hours" integer NOT NULL,
  "active" boolean DEFAULT true NOT NULL,
  "updated_by_user_id" text NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "sla_targets_priority_unique" UNIQUE("priority")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "commercial_audit_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "event_kind" varchar(60) NOT NULL,
  "conversation_id" uuid,
  "agreement_id" uuid,
  "commerce_transaction_id" uuid,
  "proposal_id" uuid,
  "actor_user_id" text NOT NULL,
  "summary" varchar(500) NOT NULL,
  "payload_json" text DEFAULT '{}' NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "message_reports" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "message_id" uuid NOT NULL,
  "reporter_user_id" text NOT NULL,
  "reason" varchar(1000) NOT NULL,
  "status" varchar(32) DEFAULT 'open' NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "fee_term_acceptances" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "agreement_id" uuid NOT NULL,
  "organization_id" text NOT NULL,
  "user_id" text NOT NULL,
  "fee_summary" varchar(2000) NOT NULL,
  "accepted_at" timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "notification_preferences" (
  "user_id" text PRIMARY KEY NOT NULL,
  "in_app_enabled" boolean DEFAULT true NOT NULL,
  "email_enabled" boolean DEFAULT false NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "reconciliation_records" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "source" varchar(40) NOT NULL,
  "external_reference" varchar(160) NOT NULL,
  "internal_payment_intent_id" uuid,
  "amount" varchar(32) NOT NULL,
  "currency" varchar(3) NOT NULL,
  "status" varchar(32) DEFAULT 'unmatched' NOT NULL,
  "notes" varchar(1000) DEFAULT '' NOT NULL,
  "created_by_user_id" text NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "buyer_profiles" (
  "organization_id" text PRIMARY KEY NOT NULL,
  "display_name" varchar(160) NOT NULL DEFAULT '',
  "industry" varchar(120) NOT NULL DEFAULT '',
  "location" varchar(160) NOT NULL DEFAULT '',
  "business_description" varchar(2000) NOT NULL DEFAULT '',
  "image_url" varchar(500),
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "provider_reviews" ADD COLUMN IF NOT EXISTS "quality_rating" integer;
--> statement-breakpoint
ALTER TABLE "provider_reviews" ADD COLUMN IF NOT EXISTS "communication_rating" integer;
--> statement-breakpoint
ALTER TABLE "provider_reviews" ADD COLUMN IF NOT EXISTS "professionalism_rating" integer;
--> statement-breakpoint
ALTER TABLE "provider_reviews" ADD COLUMN IF NOT EXISTS "timeliness_rating" integer;
--> statement-breakpoint
ALTER TABLE "provider_reviews" ADD COLUMN IF NOT EXISTS "value_rating" integer;
--> statement-breakpoint
ALTER TABLE "provider_reviews" ADD COLUMN IF NOT EXISTS "provider_response" varchar(1000);
--> statement-breakpoint
INSERT INTO "sla_targets" ("priority", "first_response_hours", "resolution_hours", "active", "updated_by_user_id")
VALUES
  ('LOW', 48, 168, true, 'system'),
  ('NORMAL', 24, 72, true, 'system'),
  ('HIGH', 8, 48, true, 'system'),
  ('URGENT', 2, 24, true, 'system')
ON CONFLICT ("priority") DO NOTHING;
--> statement-breakpoint
INSERT INTO "chat_unlock_policies" (
  "version", "name", "require_provider_selected", "require_proposal_accepted",
  "require_agreement_recorded", "require_initial_payment", "require_ops_approval",
  "allow_shortlist_clarification", "completed_read_only", "active", "created_by_user_id"
) VALUES (
  'cfm-unlock-v1', 'Default CFM unlock policy', true, false, true, false, true, true, true, true, 'system'
);
