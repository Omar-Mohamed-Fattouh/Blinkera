ALTER TABLE "member" DROP CONSTRAINT IF EXISTS "member_role_check";
--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_role_check" CHECK ("role" ~ '^(owner|admin|member|support|finance)(,(owner|admin|member|support|finance))*$');
--> statement-breakpoint
ALTER TABLE "invitation" DROP CONSTRAINT IF EXISTS "invitation_role_check";
--> statement-breakpoint
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_role_check" CHECK ("role" is null or "role" ~ '^(owner|admin|member|support|finance)(,(owner|admin|member|support|finance))*$');
--> statement-breakpoint
ALTER TABLE "commission_policies" DROP CONSTRAINT IF EXISTS "commission_policies_kind_check";
--> statement-breakpoint
ALTER TABLE "commission_policies" ADD CONSTRAINT "commission_policies_kind_check" CHECK ("kind" in ('percentage','fixed','FLAT_PERCENTAGE','PROGRESSIVE_TIERS','FIXED_FEE','HYBRID','NEGOTIATED_RATE'));
--> statement-breakpoint
ALTER TABLE "financial_ledger_entries" DROP CONSTRAINT IF EXISTS "financial_ledger_kind_check";
--> statement-breakpoint
ALTER TABLE "financial_ledger_entries" ADD CONSTRAINT "financial_ledger_kind_check" CHECK ("entry_kind" in ('project_value','provider_commission','customer_service_fee','provider_net','adjustment','payment_receipt','payment_processing_fee','refund','payout','tax','reversal'));
--> statement-breakpoint
ALTER TABLE "notifications" DROP CONSTRAINT IF EXISTS "notifications_kind_check";
--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_kind_check" CHECK ("kind" in (
  'opportunity_matched','opportunity_published','proposal_submitted','proposal_shortlisted',
  'negotiation_message','negotiation_closed','requirement_clarification',
  'conversation_message','support_ticket_created','support_ticket_assigned','support_ticket_updated',
  'chat_unlocked','payment_updated','payout_updated','dispute_updated','transaction_updated'
));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "conversations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "type" varchar(40) NOT NULL,
  "status" varchar(32) DEFAULT 'open' NOT NULL,
  "subject" varchar(200) DEFAULT '' NOT NULL,
  "organization_id" text,
  "counterparty_organization_id" text,
  "project_id" uuid,
  "opportunity_id" uuid,
  "proposal_id" uuid,
  "agreement_id" uuid,
  "source_negotiation_thread_id" uuid,
  "unlock_stage" varchar(40),
  "unlock_allowed" boolean DEFAULT false NOT NULL,
  "unlock_can_post" boolean DEFAULT false NOT NULL,
  "unlock_reason" varchar(500),
  "unlock_policy_version" varchar(40),
  "unlock_approved_by_user_id" text,
  "unlock_approved_at" timestamptz,
  "shortlist_clarification_enabled" boolean DEFAULT false NOT NULL,
  "created_by_user_id" text NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "conversations_type_check" CHECK ("type" in ('SUPPORT_TICKET','PROJECT_BUYER_OPERATIONS','PROJECT_PROVIDER_OPERATIONS','BUYER_PROVIDER_TRANSACTION','INTERNAL_OPERATIONS','DISPUTE_CASE')),
  CONSTRAINT "conversations_status_check" CHECK ("status" in ('open','locked','read_only','archived','closed'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "conversation_participants" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "conversation_id" uuid NOT NULL,
  "user_id" text,
  "organization_id" text,
  "participant_role" varchar(32) NOT NULL,
  "archived_at" timestamptz,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "conversation_participants_role_check" CHECK ("participant_role" in ('buyer','provider','ops','support','finance','system')),
  CONSTRAINT "conversation_participants_actor_check" CHECK ("user_id" is not null or "organization_id" is not null)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "conversation_messages" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "conversation_id" uuid NOT NULL,
  "author_user_id" text NOT NULL,
  "visibility" varchar(32) DEFAULT 'customer_visible' NOT NULL,
  "body" varchar(4000) NOT NULL,
  "is_system_event" boolean DEFAULT false NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "conversation_messages_visibility_check" CHECK ("visibility" in ('customer_visible','internal'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "message_attachments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "message_id" uuid NOT NULL,
  "storage_key" varchar(500) NOT NULL,
  "file_name" varchar(200) NOT NULL,
  "mime_type" varchar(120) NOT NULL,
  "size_bytes" integer NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "message_attachments_size_check" CHECK ("size_bytes" > 0 and "size_bytes" <= 10485760)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "message_reads" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "message_id" uuid NOT NULL,
  "user_id" text NOT NULL,
  "read_at" timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "ticket_categories" (
  "slug" varchar(80) PRIMARY KEY NOT NULL,
  "label" varchar(120) NOT NULL,
  "parent_slug" varchar(80),
  "active" boolean DEFAULT true NOT NULL,
  "sort_order" integer DEFAULT 100 NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "support_tickets" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "conversation_id" uuid NOT NULL,
  "title" varchar(200) NOT NULL,
  "category_slug" varchar(80) NOT NULL,
  "subcategory_slug" varchar(80),
  "description" varchar(4000) NOT NULL,
  "status" varchar(40) DEFAULT 'NEW' NOT NULL,
  "priority" varchar(16) DEFAULT 'NORMAL' NOT NULL,
  "team" varchar(40),
  "requester_user_id" text NOT NULL,
  "requester_organization_id" text NOT NULL,
  "assignee_user_id" text,
  "project_id" uuid,
  "opportunity_id" uuid,
  "proposal_id" uuid,
  "agreement_id" uuid,
  "preferred_contact_method" varchar(40) DEFAULT 'in_app' NOT NULL,
  "first_response_at" timestamptz,
  "resolved_at" timestamptz,
  "closed_at" timestamptz,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "support_tickets_status_check" CHECK ("status" in ('NEW','OPEN','ASSIGNED','IN_PROGRESS','WAITING_FOR_CUSTOMER','WAITING_FOR_PROVIDER','WAITING_FOR_FINANCE','ESCALATED','RESOLVED','CLOSED','REOPENED')),
  CONSTRAINT "support_tickets_priority_check" CHECK ("priority" in ('LOW','NORMAL','HIGH','URGENT')),
  CONSTRAINT "support_tickets_team_check" CHECK ("team" is null or "team" in ('customer_support','provider_support','technical_support','finance_support','operations','dispute_resolution'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "support_ticket_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "ticket_id" uuid NOT NULL,
  "actor_user_id" text NOT NULL,
  "previous_status" varchar(40),
  "new_status" varchar(40) NOT NULL,
  "reason" varchar(1000),
  "visibility" varchar(32) DEFAULT 'customer_visible' NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "support_ticket_events_visibility_check" CHECK ("visibility" in ('customer_visible','internal'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "commission_policy_versions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "policy_id" uuid NOT NULL,
  "version_number" integer NOT NULL,
  "kind" varchar(32) NOT NULL,
  "percentage_rate" varchar(32),
  "fixed_amount" varchar(32),
  "minimum_fee" varchar(32),
  "maximum_fee" varchar(32),
  "currency" varchar(3) NOT NULL,
  "tiers_json" text DEFAULT '[]' NOT NULL,
  "notes" varchar(1000) DEFAULT '' NOT NULL,
  "created_by_user_id" text NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "commission_policy_versions_kind_check" CHECK ("kind" in ('percentage','fixed','FLAT_PERCENTAGE','PROGRESSIVE_TIERS','FIXED_FEE','HYBRID','NEGOTIATED_RATE'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "commission_overrides" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "policy_id" uuid NOT NULL,
  "agreement_id" uuid,
  "kind" varchar(32) NOT NULL,
  "percentage_rate" varchar(32),
  "fixed_amount" varchar(32),
  "reason" varchar(1000) NOT NULL,
  "approved_by_user_id" text NOT NULL,
  "effective_from" timestamptz DEFAULT now() NOT NULL,
  "effective_to" timestamptz,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "commission_overrides_kind_check" CHECK ("kind" in ('percentage','fixed','FLAT_PERCENTAGE','PROGRESSIVE_TIERS','FIXED_FEE','HYBRID','NEGOTIATED_RATE'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "commission_calculations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "agreement_id" uuid,
  "commerce_transaction_id" uuid,
  "policy_id" uuid,
  "policy_version_id" uuid,
  "override_id" uuid,
  "party" varchar(32) NOT NULL,
  "project_value" varchar(32) NOT NULL,
  "commission_amount" varchar(32) NOT NULL,
  "provider_net_amount" varchar(32),
  "currency" varchar(3) NOT NULL,
  "breakdown_json" text NOT NULL,
  "created_by_user_id" text NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "commission_calculations_party_check" CHECK ("party" in ('provider','customer'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "commerce_transactions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "agreement_id" uuid NOT NULL,
  "proposal_id" uuid NOT NULL,
  "project_id" uuid NOT NULL,
  "opportunity_id" uuid,
  "buyer_organization_id" text NOT NULL,
  "provider_organization_id" text NOT NULL,
  "conversation_id" uuid,
  "status" varchar(40) DEFAULT 'DRAFT' NOT NULL,
  "currency" varchar(3) DEFAULT 'EGP' NOT NULL,
  "agreed_amount" varchar(32) NOT NULL,
  "commission_calculation_id" uuid,
  "created_by_user_id" text NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "commerce_transactions_status_check" CHECK ("status" in ('DRAFT','PENDING_AGREEMENT','AWAITING_INITIAL_PAYMENT','ACTIVE','IN_PROGRESS','AWAITING_MILESTONE_APPROVAL','COMPLETED','CANCEL_REQUESTED','CANCELLED','DISPUTED','ON_HOLD','EXPIRED')),
  CONSTRAINT "commerce_transactions_currency_check" CHECK ("currency" ~ '^[A-Z]{3}$'),
  CONSTRAINT "commerce_transactions_amount_check" CHECK ("agreed_amount" ~ '^[0-9]+(\.[0-9]{2})?$')
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "transaction_milestones" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "commerce_transaction_id" uuid NOT NULL,
  "title" varchar(160) NOT NULL,
  "description" varchar(2000) DEFAULT '' NOT NULL,
  "amount" varchar(32) NOT NULL,
  "due_date" timestamptz,
  "completion_criteria" varchar(1000) DEFAULT '' NOT NULL,
  "status" varchar(32) DEFAULT 'pending' NOT NULL,
  "sort_order" integer DEFAULT 100 NOT NULL,
  "submitted_by_user_id" text,
  "approved_by_user_id" text,
  "payment_intent_id" uuid,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "transaction_milestones_status_check" CHECK ("status" in ('pending','submitted','approved','rejected','paid','cancelled')),
  CONSTRAINT "transaction_milestones_amount_check" CHECK ("amount" ~ '^[0-9]+(\.[0-9]{2})?$')
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "transaction_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "commerce_transaction_id" uuid NOT NULL,
  "actor_user_id" text NOT NULL,
  "previous_status" varchar(40),
  "new_status" varchar(40) NOT NULL,
  "reason" varchar(1000),
  "created_at" timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "payment_intents" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "commerce_transaction_id" uuid,
  "milestone_id" uuid,
  "payer_organization_id" text NOT NULL,
  "provider_id" varchar(32) DEFAULT 'sandbox' NOT NULL,
  "provider_reference" varchar(120),
  "amount" varchar(32) NOT NULL,
  "currency" varchar(3) NOT NULL,
  "method" varchar(40) NOT NULL,
  "status" varchar(40) DEFAULT 'CREATED' NOT NULL,
  "failure_reason" varchar(500),
  "confirmed_at" timestamptz,
  "created_by_user_id" text NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "payment_intents_status_check" CHECK ("status" in ('CREATED','PENDING','REQUIRES_ACTION','AUTHORIZED','PROCESSING','SUCCEEDED','FAILED','CANCELLED','EXPIRED','PARTIALLY_REFUNDED','REFUNDED','DISPUTED')),
  CONSTRAINT "payment_intents_provider_check" CHECK ("provider_id" in ('sandbox','paymob')),
  CONSTRAINT "payment_intents_amount_check" CHECK ("amount" ~ '^[0-9]+(\.[0-9]{2})?$')
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "payment_webhook_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "provider_id" varchar(32) NOT NULL,
  "idempotency_key" varchar(160) NOT NULL,
  "payment_intent_id" uuid,
  "event_type" varchar(80) NOT NULL,
  "payload_json" text NOT NULL,
  "processed_at" timestamptz,
  "created_at" timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "refunds" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "payment_intent_id" uuid NOT NULL,
  "amount" varchar(32) NOT NULL,
  "currency" varchar(3) NOT NULL,
  "status" varchar(32) DEFAULT 'requested' NOT NULL,
  "reason" varchar(1000) NOT NULL,
  "provider_reference" varchar(120),
  "requested_by_user_id" text NOT NULL,
  "approved_by_user_id" text,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "refunds_status_check" CHECK ("status" in ('requested','approved','processing','succeeded','failed','rejected'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "payouts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "provider_organization_id" text NOT NULL,
  "commerce_transaction_id" uuid,
  "gross_amount" varchar(32) NOT NULL,
  "commission_amount" varchar(32) NOT NULL,
  "net_amount" varchar(32) NOT NULL,
  "currency" varchar(3) NOT NULL,
  "status" varchar(32) DEFAULT 'PENDING' NOT NULL,
  "evidence_reference" varchar(200),
  "failure_reason" varchar(500),
  "approved_by_user_id" text,
  "paid_at" timestamptz,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "payouts_status_check" CHECK ("status" in ('PENDING','APPROVED','PROCESSING','PAID','FAILED','CANCELLED','REVERSED'))
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "payout_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "payout_id" uuid NOT NULL,
  "actor_user_id" text NOT NULL,
  "previous_status" varchar(32),
  "new_status" varchar(32) NOT NULL,
  "reason" varchar(1000),
  "created_at" timestamptz DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "disputes" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "support_ticket_id" uuid,
  "conversation_id" uuid,
  "commerce_transaction_id" uuid,
  "category" varchar(40) NOT NULL,
  "status" varchar(40) DEFAULT 'OPEN' NOT NULL,
  "description" varchar(4000) NOT NULL,
  "requested_resolution" varchar(2000) DEFAULT '' NOT NULL,
  "resolution" varchar(2000),
  "financial_impact_amount" varchar(32),
  "assigned_reviewer_user_id" text,
  "opened_by_user_id" text NOT NULL,
  "buyer_organization_id" text,
  "provider_organization_id" text,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "disputes_category_check" CHECK ("category" in ('general_complaint','quality_dispute','delivery_dispute','scope_dispute','payment_dispute','cancellation_dispute','misrepresentation','fraud_concern')),
  CONSTRAINT "disputes_status_check" CHECK ("status" in ('OPEN','UNDER_REVIEW','EVIDENCE_REQUESTED','MEDIATION','DECISION_PENDING','RESOLVED','REJECTED','APPEALED','CLOSED'))
);
--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_counterparty_organization_id_organization_id_fk" FOREIGN KEY ("counterparty_organization_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_opportunity_id_opportunities_id_fk" FOREIGN KEY ("opportunity_id") REFERENCES "public"."opportunities"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_proposal_id_proposals_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."proposals"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_agreement_id_agreements_id_fk" FOREIGN KEY ("agreement_id") REFERENCES "public"."agreements"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_source_negotiation_thread_id_negotiation_threads_id_fk" FOREIGN KEY ("source_negotiation_thread_id") REFERENCES "public"."negotiation_threads"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_unlock_approved_by_user_id_user_id_fk" FOREIGN KEY ("unlock_approved_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "conversations_negotiation_bridge_unique" ON "conversations" ("source_negotiation_thread_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "conversations_type_status_idx" ON "conversations" ("type","status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "conversations_org_updated_idx" ON "conversations" ("organization_id","updated_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "conversations_project_idx" ON "conversations" ("project_id");
--> statement-breakpoint
ALTER TABLE "conversation_participants" ADD CONSTRAINT "conversation_participants_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "conversation_participants" ADD CONSTRAINT "conversation_participants_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "conversation_participants" ADD CONSTRAINT "conversation_participants_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "conversation_participants_conversation_idx" ON "conversation_participants" ("conversation_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "conversation_participants_user_idx" ON "conversation_participants" ("user_id");
--> statement-breakpoint
ALTER TABLE "conversation_messages" ADD CONSTRAINT "conversation_messages_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "conversation_messages" ADD CONSTRAINT "conversation_messages_author_user_id_user_id_fk" FOREIGN KEY ("author_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "conversation_messages_conversation_created_idx" ON "conversation_messages" ("conversation_id","created_at");
--> statement-breakpoint
ALTER TABLE "message_attachments" ADD CONSTRAINT "message_attachments_message_id_conversation_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."conversation_messages"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "message_attachments_message_idx" ON "message_attachments" ("message_id");
--> statement-breakpoint
ALTER TABLE "message_reads" ADD CONSTRAINT "message_reads_message_id_conversation_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."conversation_messages"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "message_reads" ADD CONSTRAINT "message_reads_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "message_reads_message_user_unique" ON "message_reads" ("message_id","user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "message_reads_user_idx" ON "message_reads" ("user_id");
--> statement-breakpoint
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_category_slug_ticket_categories_slug_fk" FOREIGN KEY ("category_slug") REFERENCES "public"."ticket_categories"("slug") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_subcategory_slug_ticket_categories_slug_fk" FOREIGN KEY ("subcategory_slug") REFERENCES "public"."ticket_categories"("slug") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_requester_user_id_user_id_fk" FOREIGN KEY ("requester_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_requester_organization_id_organization_id_fk" FOREIGN KEY ("requester_organization_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_assignee_user_id_user_id_fk" FOREIGN KEY ("assignee_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_opportunity_id_opportunities_id_fk" FOREIGN KEY ("opportunity_id") REFERENCES "public"."opportunities"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_proposal_id_proposals_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."proposals"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_agreement_id_agreements_id_fk" FOREIGN KEY ("agreement_id") REFERENCES "public"."agreements"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "support_tickets_conversation_unique" ON "support_tickets" ("conversation_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "support_tickets_status_priority_idx" ON "support_tickets" ("status","priority");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "support_tickets_requester_org_idx" ON "support_tickets" ("requester_organization_id","updated_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "support_tickets_assignee_idx" ON "support_tickets" ("assignee_user_id","status");
--> statement-breakpoint
ALTER TABLE "support_ticket_events" ADD CONSTRAINT "support_ticket_events_ticket_id_support_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."support_tickets"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "support_ticket_events" ADD CONSTRAINT "support_ticket_events_actor_user_id_user_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "support_ticket_events_ticket_created_idx" ON "support_ticket_events" ("ticket_id","created_at");
--> statement-breakpoint
ALTER TABLE "commission_policy_versions" ADD CONSTRAINT "commission_policy_versions_policy_id_commission_policies_id_fk" FOREIGN KEY ("policy_id") REFERENCES "public"."commission_policies"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "commission_policy_versions" ADD CONSTRAINT "commission_policy_versions_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "commission_policy_versions_policy_version_unique" ON "commission_policy_versions" ("policy_id","version_number");
--> statement-breakpoint
ALTER TABLE "commission_overrides" ADD CONSTRAINT "commission_overrides_policy_id_commission_policies_id_fk" FOREIGN KEY ("policy_id") REFERENCES "public"."commission_policies"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "commission_overrides" ADD CONSTRAINT "commission_overrides_agreement_id_agreements_id_fk" FOREIGN KEY ("agreement_id") REFERENCES "public"."agreements"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "commission_overrides" ADD CONSTRAINT "commission_overrides_approved_by_user_id_user_id_fk" FOREIGN KEY ("approved_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "commission_calculations" ADD CONSTRAINT "commission_calculations_agreement_id_agreements_id_fk" FOREIGN KEY ("agreement_id") REFERENCES "public"."agreements"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "commission_calculations" ADD CONSTRAINT "commission_calculations_policy_id_commission_policies_id_fk" FOREIGN KEY ("policy_id") REFERENCES "public"."commission_policies"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "commission_calculations" ADD CONSTRAINT "commission_calculations_policy_version_id_commission_policy_versions_id_fk" FOREIGN KEY ("policy_version_id") REFERENCES "public"."commission_policy_versions"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "commission_calculations" ADD CONSTRAINT "commission_calculations_override_id_commission_overrides_id_fk" FOREIGN KEY ("override_id") REFERENCES "public"."commission_overrides"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "commission_calculations" ADD CONSTRAINT "commission_calculations_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "commission_calculations_agreement_idx" ON "commission_calculations" ("agreement_id");
--> statement-breakpoint
ALTER TABLE "commerce_transactions" ADD CONSTRAINT "commerce_transactions_agreement_id_agreements_id_fk" FOREIGN KEY ("agreement_id") REFERENCES "public"."agreements"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "commerce_transactions" ADD CONSTRAINT "commerce_transactions_proposal_id_proposals_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."proposals"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "commerce_transactions" ADD CONSTRAINT "commerce_transactions_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "commerce_transactions" ADD CONSTRAINT "commerce_transactions_opportunity_id_opportunities_id_fk" FOREIGN KEY ("opportunity_id") REFERENCES "public"."opportunities"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "commerce_transactions" ADD CONSTRAINT "commerce_transactions_buyer_organization_id_organization_id_fk" FOREIGN KEY ("buyer_organization_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "commerce_transactions" ADD CONSTRAINT "commerce_transactions_provider_organization_id_organization_id_fk" FOREIGN KEY ("provider_organization_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "commerce_transactions" ADD CONSTRAINT "commerce_transactions_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "commerce_transactions" ADD CONSTRAINT "commerce_transactions_commission_calculation_id_commission_calculations_id_fk" FOREIGN KEY ("commission_calculation_id") REFERENCES "public"."commission_calculations"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "commerce_transactions" ADD CONSTRAINT "commerce_transactions_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "commerce_transactions_agreement_unique" ON "commerce_transactions" ("agreement_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "commerce_transactions_buyer_status_idx" ON "commerce_transactions" ("buyer_organization_id","status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "commerce_transactions_provider_status_idx" ON "commerce_transactions" ("provider_organization_id","status");
--> statement-breakpoint
ALTER TABLE "transaction_milestones" ADD CONSTRAINT "transaction_milestones_commerce_transaction_id_commerce_transactions_id_fk" FOREIGN KEY ("commerce_transaction_id") REFERENCES "public"."commerce_transactions"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "transaction_milestones" ADD CONSTRAINT "transaction_milestones_submitted_by_user_id_user_id_fk" FOREIGN KEY ("submitted_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "transaction_milestones" ADD CONSTRAINT "transaction_milestones_approved_by_user_id_user_id_fk" FOREIGN KEY ("approved_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "transaction_milestones_tx_idx" ON "transaction_milestones" ("commerce_transaction_id","sort_order");
--> statement-breakpoint
ALTER TABLE "transaction_events" ADD CONSTRAINT "transaction_events_commerce_transaction_id_commerce_transactions_id_fk" FOREIGN KEY ("commerce_transaction_id") REFERENCES "public"."commerce_transactions"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "transaction_events" ADD CONSTRAINT "transaction_events_actor_user_id_user_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "transaction_events_tx_created_idx" ON "transaction_events" ("commerce_transaction_id","created_at");
--> statement-breakpoint
ALTER TABLE "payment_intents" ADD CONSTRAINT "payment_intents_commerce_transaction_id_commerce_transactions_id_fk" FOREIGN KEY ("commerce_transaction_id") REFERENCES "public"."commerce_transactions"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "payment_intents" ADD CONSTRAINT "payment_intents_milestone_id_transaction_milestones_id_fk" FOREIGN KEY ("milestone_id") REFERENCES "public"."transaction_milestones"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "payment_intents" ADD CONSTRAINT "payment_intents_payer_organization_id_organization_id_fk" FOREIGN KEY ("payer_organization_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "payment_intents" ADD CONSTRAINT "payment_intents_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payment_intents_tx_status_idx" ON "payment_intents" ("commerce_transaction_id","status");
--> statement-breakpoint
ALTER TABLE "payment_webhook_events" ADD CONSTRAINT "payment_webhook_events_payment_intent_id_payment_intents_id_fk" FOREIGN KEY ("payment_intent_id") REFERENCES "public"."payment_intents"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "payment_webhook_events_provider_idempotency_unique" ON "payment_webhook_events" ("provider_id","idempotency_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payment_webhook_events_payment_idx" ON "payment_webhook_events" ("payment_intent_id");
--> statement-breakpoint
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_payment_intent_id_payment_intents_id_fk" FOREIGN KEY ("payment_intent_id") REFERENCES "public"."payment_intents"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_requested_by_user_id_user_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_approved_by_user_id_user_id_fk" FOREIGN KEY ("approved_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "refunds_payment_idx" ON "refunds" ("payment_intent_id");
--> statement-breakpoint
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_provider_organization_id_organization_id_fk" FOREIGN KEY ("provider_organization_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_commerce_transaction_id_commerce_transactions_id_fk" FOREIGN KEY ("commerce_transaction_id") REFERENCES "public"."commerce_transactions"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_approved_by_user_id_user_id_fk" FOREIGN KEY ("approved_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payouts_provider_status_idx" ON "payouts" ("provider_organization_id","status");
--> statement-breakpoint
ALTER TABLE "payout_events" ADD CONSTRAINT "payout_events_payout_id_payouts_id_fk" FOREIGN KEY ("payout_id") REFERENCES "public"."payouts"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "payout_events" ADD CONSTRAINT "payout_events_actor_user_id_user_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "payout_events_payout_created_idx" ON "payout_events" ("payout_id","created_at");
--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_support_ticket_id_support_tickets_id_fk" FOREIGN KEY ("support_ticket_id") REFERENCES "public"."support_tickets"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_commerce_transaction_id_commerce_transactions_id_fk" FOREIGN KEY ("commerce_transaction_id") REFERENCES "public"."commerce_transactions"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_assigned_reviewer_user_id_user_id_fk" FOREIGN KEY ("assigned_reviewer_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_opened_by_user_id_user_id_fk" FOREIGN KEY ("opened_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_buyer_organization_id_organization_id_fk" FOREIGN KEY ("buyer_organization_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_provider_organization_id_organization_id_fk" FOREIGN KEY ("provider_organization_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "disputes_status_idx" ON "disputes" ("status");
--> statement-breakpoint
INSERT INTO "ticket_categories" ("slug", "label", "parent_slug", "active", "sort_order")
VALUES
  ('general_inquiry', 'General Inquiry', NULL, true, 10),
  ('technical_issue', 'Technical Issue', NULL, true, 20),
  ('account_issue', 'Account Issue', NULL, true, 30),
  ('project_inquiry', 'Project Inquiry', NULL, true, 40),
  ('project_modification', 'Project Modification', NULL, true, 50),
  ('provider_inquiry', 'Provider Inquiry', NULL, true, 60),
  ('buyer_complaint', 'Buyer Complaint', NULL, true, 70),
  ('provider_complaint', 'Provider Complaint', NULL, true, 80),
  ('payment_issue', 'Payment Issue', NULL, true, 90),
  ('commission_issue', 'Commission Issue', NULL, true, 100),
  ('payout_issue', 'Payout Issue', NULL, true, 110),
  ('proposal_issue', 'Proposal Issue', NULL, true, 120),
  ('transaction_issue', 'Transaction Issue', NULL, true, 130),
  ('delivery_issue', 'Delivery Issue', NULL, true, 140),
  ('quality_issue', 'Quality Issue', NULL, true, 150),
  ('verification_issue', 'Verification Issue', NULL, true, 160),
  ('fraud_or_suspicious', 'Fraud or Suspicious Activity', NULL, true, 170),
  ('feature_request', 'Feature Request', NULL, true, 180),
  ('other', 'Other', NULL, true, 190)
ON CONFLICT ("slug") DO NOTHING;
