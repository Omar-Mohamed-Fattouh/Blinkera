CREATE TABLE IF NOT EXISTS "project_requirements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"analysis_id" uuid,
	"title" varchar(160) NOT NULL,
	"description" varchar(2000) DEFAULT '' NOT NULL,
	"category_slug" varchar(80),
	"priority" varchar(16) DEFAULT 'medium' NOT NULL,
	"origin" varchar(32) DEFAULT 'ai_inferred' NOT NULL,
	"confidence" integer DEFAULT 50 NOT NULL,
	"reason" varchar(600) NOT NULL,
	"status" varchar(32) DEFAULT 'suggested' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "project_requirements" ADD CONSTRAINT "project_requirements_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "project_requirements" ADD CONSTRAINT "project_requirements_analysis_id_project_analyses_id_fk" FOREIGN KEY ("analysis_id") REFERENCES "public"."project_analyses"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "project_requirements" ADD CONSTRAINT "project_requirements_category_slug_categories_slug_fk" FOREIGN KEY ("category_slug") REFERENCES "public"."categories"("slug") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "project_requirements_project_idx" ON "project_requirements" USING btree ("project_id","sort_order");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "project_requirements_status_idx" ON "project_requirements" USING btree ("status");
--> statement-breakpoint
ALTER TABLE "project_requirements" ADD CONSTRAINT "project_requirements_status_check" CHECK ("status" in ('suggested','needs_clarification','approved','rejected','published','cancelled'));
--> statement-breakpoint
ALTER TABLE "project_requirements" ADD CONSTRAINT "project_requirements_priority_check" CHECK ("priority" in ('critical','high','medium','low','optional'));
--> statement-breakpoint
ALTER TABLE "project_requirements" ADD CONSTRAINT "project_requirements_origin_check" CHECK ("origin" in ('customer_provided','ai_inferred','ai_assumption','ops_added'));
--> statement-breakpoint
ALTER TABLE "project_requirements" ADD CONSTRAINT "project_requirements_confidence_check" CHECK ("confidence" >= 0 and "confidence" <= 100);
--> statement-breakpoint
ALTER TABLE "opportunities" DROP CONSTRAINT IF EXISTS "opportunities_project_unique";
--> statement-breakpoint
ALTER TABLE "opportunities" ADD COLUMN IF NOT EXISTS "requirement_id" uuid;
--> statement-breakpoint
ALTER TABLE "opportunities" ADD CONSTRAINT "opportunities_requirement_id_project_requirements_id_fk" FOREIGN KEY ("requirement_id") REFERENCES "public"."project_requirements"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "opportunities_project_idx" ON "opportunities" USING btree ("project_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "opportunities_requirement_unique" ON "opportunities" USING btree ("requirement_id");
