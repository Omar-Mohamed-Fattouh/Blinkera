CREATE TABLE "categories" (
	"slug" varchar(80) PRIMARY KEY NOT NULL,
	"label" varchar(120) NOT NULL,
	"parent_slug" varchar(80),
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "categories_label_unique" UNIQUE("label"),
	CONSTRAINT "categories_parent_not_self_check" CHECK ("categories"."parent_slug" is null or "categories"."parent_slug" <> "categories"."slug")
);
--> statement-breakpoint
CREATE TABLE "draft_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"token_hash" varchar(64) NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "draft_sessions_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "request_draft_capabilities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"request_draft_id" uuid NOT NULL,
	"capability" varchar(80) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "request_draft_capabilities_request_capability_unique" UNIQUE("request_draft_id","capability")
);
--> statement-breakpoint
CREATE TABLE "request_draft_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"request_draft_id" uuid NOT NULL,
	"actor_session_id" uuid NOT NULL,
	"event_type" varchar(40) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "request_draft_events_type_check" CHECK ("request_draft_events"."event_type" in ('created', 'updated', 'submitted_for_approval', 'published', 'cancelled'))
);
--> statement-breakpoint
CREATE TABLE "request_drafts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_session_id" uuid NOT NULL,
	"category_slug" varchar(80) NOT NULL,
	"customer_objective" varchar(500) NOT NULL,
	"business_context" varchar(800) DEFAULT '' NOT NULL,
	"budget_range" varchar(80) DEFAULT '' NOT NULL,
	"timeline" varchar(80) DEFAULT '' NOT NULL,
	"status" varchar(32) DEFAULT 'draft' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "request_drafts_status_check" CHECK ("request_drafts"."status" in ('draft', 'pending_approval', 'published', 'open', 'receiving_offers', 'under_review', 'awarded', 'in_progress', 'completed', 'cancelled', 'expired'))
);
--> statement-breakpoint
ALTER TABLE "categories" ADD CONSTRAINT "categories_parent_slug_categories_slug_fk" FOREIGN KEY ("parent_slug") REFERENCES "public"."categories"("slug") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "request_draft_capabilities" ADD CONSTRAINT "request_draft_capabilities_request_draft_id_request_drafts_id_fk" FOREIGN KEY ("request_draft_id") REFERENCES "public"."request_drafts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "request_draft_events" ADD CONSTRAINT "request_draft_events_request_draft_id_request_drafts_id_fk" FOREIGN KEY ("request_draft_id") REFERENCES "public"."request_drafts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "request_draft_events" ADD CONSTRAINT "request_draft_events_actor_session_id_draft_sessions_id_fk" FOREIGN KEY ("actor_session_id") REFERENCES "public"."draft_sessions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "request_drafts" ADD CONSTRAINT "request_drafts_owner_session_id_draft_sessions_id_fk" FOREIGN KEY ("owner_session_id") REFERENCES "public"."draft_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "request_drafts" ADD CONSTRAINT "request_drafts_category_slug_categories_slug_fk" FOREIGN KEY ("category_slug") REFERENCES "public"."categories"("slug") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "categories_parent_slug_idx" ON "categories" USING btree ("parent_slug");--> statement-breakpoint
CREATE INDEX "draft_sessions_expires_at_idx" ON "draft_sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "request_draft_capabilities_capability_idx" ON "request_draft_capabilities" USING btree ("capability");--> statement-breakpoint
CREATE INDEX "request_draft_events_request_created_idx" ON "request_draft_events" USING btree ("request_draft_id","created_at");--> statement-breakpoint
CREATE INDEX "request_drafts_owner_created_idx" ON "request_drafts" USING btree ("owner_session_id","created_at");--> statement-breakpoint
CREATE INDEX "request_drafts_category_status_idx" ON "request_drafts" USING btree ("category_slug","status");