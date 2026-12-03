CREATE TABLE "project_analyses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"adapter" varchar(40) NOT NULL,
	"summary" varchar(1000) NOT NULL,
	"suggested_category_slug" varchar(80),
	"completeness_score" integer DEFAULT 0 NOT NULL,
	"created_by_user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "project_analyses_adapter_check" CHECK ("project_analyses"."adapter" in ('deterministic_dev', 'openai')),
	CONSTRAINT "project_analyses_completeness_check" CHECK ("project_analyses"."completeness_score" >= 0 and "project_analyses"."completeness_score" <= 100)
);
--> statement-breakpoint
CREATE TABLE "project_analysis_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"analysis_id" uuid NOT NULL,
	"kind" varchar(32) NOT NULL,
	"content" varchar(500) NOT NULL,
	"decision" varchar(32) DEFAULT 'pending' NOT NULL,
	"decided_by_user_id" text,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "project_analysis_items_kind_check" CHECK ("project_analysis_items"."kind" in ('confirmed', 'suggested', 'missing', 'question', 'risk')),
	CONSTRAINT "project_analysis_items_decision_check" CHECK ("project_analysis_items"."decision" in ('pending', 'accepted', 'rejected'))
);
--> statement-breakpoint
ALTER TABLE "project_events" DROP CONSTRAINT "project_events_type_check";--> statement-breakpoint
ALTER TABLE "projects" DROP CONSTRAINT "projects_status_check";--> statement-breakpoint
ALTER TABLE "project_analyses" ADD CONSTRAINT "project_analyses_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_analyses" ADD CONSTRAINT "project_analyses_suggested_category_slug_categories_slug_fk" FOREIGN KEY ("suggested_category_slug") REFERENCES "public"."categories"("slug") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_analyses" ADD CONSTRAINT "project_analyses_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_analysis_items" ADD CONSTRAINT "project_analysis_items_analysis_id_project_analyses_id_fk" FOREIGN KEY ("analysis_id") REFERENCES "public"."project_analyses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_analysis_items" ADD CONSTRAINT "project_analysis_items_decided_by_user_id_user_id_fk" FOREIGN KEY ("decided_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "project_analyses_project_created_idx" ON "project_analyses" USING btree ("project_id","created_at");--> statement-breakpoint
CREATE INDEX "project_analysis_items_analysis_idx" ON "project_analysis_items" USING btree ("analysis_id");--> statement-breakpoint
ALTER TABLE "project_events" ADD CONSTRAINT "project_events_type_check" CHECK ("project_events"."event_type" in ('created', 'status_changed', 'draft_attached', 'submitted', 'analysis_created', 'analysis_decision'));--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_status_check" CHECK ("projects"."status" in ('draft', 'submitted', 'under_analysis', 'awaiting_review', 'needs_clarification', 'approved', 'active', 'completed', 'cancelled'));