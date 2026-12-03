CREATE TABLE "project_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"actor_user_id" text NOT NULL,
	"event_type" varchar(40) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "project_events_type_check" CHECK ("project_events"."event_type" in ('created', 'status_changed', 'draft_attached'))
);
--> statement-breakpoint
CREATE TABLE "projects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" text NOT NULL,
	"created_by_user_id" text NOT NULL,
	"name" varchar(120) NOT NULL,
	"objective" varchar(500) NOT NULL,
	"budget" varchar(80) DEFAULT '' NOT NULL,
	"deadline" varchar(80) DEFAULT '' NOT NULL,
	"status" varchar(32) DEFAULT 'draft' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "projects_status_check" CHECK ("projects"."status" in ('draft', 'active', 'completed', 'cancelled'))
);
--> statement-breakpoint
CREATE TABLE "provider_profile_capabilities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" text NOT NULL,
	"capability" varchar(80) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "provider_profile_capabilities_unique" UNIQUE("organization_id","capability")
);
--> statement-breakpoint
CREATE TABLE "provider_profile_categories" (
	"organization_id" text NOT NULL,
	"category_slug" varchar(80) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "provider_profile_categories_unique" UNIQUE("organization_id","category_slug")
);
--> statement-breakpoint
CREATE TABLE "provider_profiles" (
	"organization_id" text PRIMARY KEY NOT NULL,
	"summary" varchar(800) DEFAULT '' NOT NULL,
	"service_area" varchar(160) DEFAULT '' NOT NULL,
	"status" varchar(32) DEFAULT 'draft' NOT NULL,
	"updated_by_user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "provider_profiles_status_check" CHECK ("provider_profiles"."status" in ('draft', 'listed'))
);
--> statement-breakpoint
ALTER TABLE "request_drafts" DROP CONSTRAINT "request_drafts_owner_check";--> statement-breakpoint
ALTER TABLE "request_drafts" ADD COLUMN "project_id" uuid;--> statement-breakpoint
ALTER TABLE "project_events" ADD CONSTRAINT "project_events_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project_events" ADD CONSTRAINT "project_events_actor_user_id_user_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "provider_profile_capabilities" ADD CONSTRAINT "provider_profile_capabilities_organization_id_provider_profiles_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."provider_profiles"("organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "provider_profile_categories" ADD CONSTRAINT "provider_profile_categories_organization_id_provider_profiles_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."provider_profiles"("organization_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "provider_profile_categories" ADD CONSTRAINT "provider_profile_categories_category_slug_categories_slug_fk" FOREIGN KEY ("category_slug") REFERENCES "public"."categories"("slug") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "provider_profiles" ADD CONSTRAINT "provider_profiles_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "provider_profiles" ADD CONSTRAINT "provider_profiles_updated_by_user_id_user_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "project_events_project_created_idx" ON "project_events" USING btree ("project_id","created_at");--> statement-breakpoint
CREATE INDEX "projects_organization_created_idx" ON "projects" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE INDEX "provider_profile_capabilities_capability_idx" ON "provider_profile_capabilities" USING btree ("capability");--> statement-breakpoint
CREATE INDEX "provider_profile_categories_category_idx" ON "provider_profile_categories" USING btree ("category_slug");--> statement-breakpoint
CREATE INDEX "provider_profiles_status_idx" ON "provider_profiles" USING btree ("status");--> statement-breakpoint
ALTER TABLE "request_drafts" ADD CONSTRAINT "request_drafts_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "request_drafts_project_idx" ON "request_drafts" USING btree ("project_id");--> statement-breakpoint
ALTER TABLE "request_drafts" ADD CONSTRAINT "request_drafts_owner_check" CHECK ((
    "request_drafts"."owner_session_id" is not null and "request_drafts"."organization_id" is null and "request_drafts"."created_by_user_id" is null and "request_drafts"."project_id" is null
  ) or (
    "request_drafts"."owner_session_id" is null and "request_drafts"."organization_id" is not null and "request_drafts"."created_by_user_id" is not null
  ));