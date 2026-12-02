CREATE TABLE "ai_usage_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider" varchar(32) NOT NULL,
	"model" varchar(80),
	"prompt_version" varchar(80) NOT NULL,
	"request_type" varchar(40) NOT NULL,
	"input_tokens" integer,
	"output_tokens" integer,
	"estimated_cost_usd" varchar(32),
	"duration_ms" integer NOT NULL,
	"success" boolean NOT NULL,
	"error_code" varchar(80),
	"organization_id" text,
	"project_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_usage_provider_check" CHECK ("ai_usage_records"."provider" in ('deterministic_dev', 'openai'))
);
--> statement-breakpoint
ALTER TABLE "ai_usage_records" ADD CONSTRAINT "ai_usage_records_organization_id_organization_id_fk"
FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "ai_usage_records" ADD CONSTRAINT "ai_usage_records_project_id_projects_id_fk"
FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "ai_usage_provider_created_idx"
ON "ai_usage_records" USING btree ("provider","created_at");
--> statement-breakpoint
CREATE INDEX "ai_usage_project_created_idx"
ON "ai_usage_records" USING btree ("project_id","created_at");
