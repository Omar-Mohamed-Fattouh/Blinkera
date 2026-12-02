CREATE TABLE "proposal_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"proposal_id" uuid NOT NULL,
	"actor_user_id" text NOT NULL,
	"event_type" varchar(40) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "proposal_events_type_check" CHECK ("proposal_events"."event_type" in ('created', 'revised', 'submitted', 'withdrawn', 'status_changed'))
);
--> statement-breakpoint
CREATE TABLE "proposal_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"proposal_id" uuid NOT NULL,
	"version_number" integer NOT NULL,
	"title" varchar(160) NOT NULL,
	"summary" varchar(1200) NOT NULL,
	"price_amount" varchar(32) NOT NULL,
	"currency" varchar(3) DEFAULT 'EGP' NOT NULL,
	"delivery_timeline" varchar(160) NOT NULL,
	"commercial_terms" varchar(1200) DEFAULT '' NOT NULL,
	"created_by_user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "proposal_versions_unique" UNIQUE("proposal_id","version_number"),
	CONSTRAINT "proposal_versions_number_check" CHECK ("proposal_versions"."version_number" >= 1),
	CONSTRAINT "proposal_versions_currency_check" CHECK ("proposal_versions"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "proposal_versions_price_check" CHECK ("proposal_versions"."price_amount" ~ '^[0-9]+(\.[0-9]{2})?$')
);
--> statement-breakpoint
CREATE TABLE "proposals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"opportunity_id" uuid NOT NULL,
	"provider_organization_id" text NOT NULL,
	"created_by_user_id" text NOT NULL,
	"status" varchar(32) DEFAULT 'draft' NOT NULL,
	"current_version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "proposals_opportunity_provider_unique" UNIQUE("opportunity_id","provider_organization_id"),
	CONSTRAINT "proposals_status_check" CHECK ("proposals"."status" in ('draft', 'submitted', 'under_review', 'shortlisted', 'rejected', 'withdrawn', 'accepted')),
	CONSTRAINT "proposals_version_check" CHECK ("proposals"."current_version" >= 1)
);
--> statement-breakpoint
ALTER TABLE "proposal_events" ADD CONSTRAINT "proposal_events_proposal_id_proposals_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."proposals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proposal_events" ADD CONSTRAINT "proposal_events_actor_user_id_user_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proposal_versions" ADD CONSTRAINT "proposal_versions_proposal_id_proposals_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."proposals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proposal_versions" ADD CONSTRAINT "proposal_versions_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proposals" ADD CONSTRAINT "proposals_opportunity_id_opportunities_id_fk" FOREIGN KEY ("opportunity_id") REFERENCES "public"."opportunities"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proposals" ADD CONSTRAINT "proposals_provider_organization_id_organization_id_fk" FOREIGN KEY ("provider_organization_id") REFERENCES "public"."organization"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proposals" ADD CONSTRAINT "proposals_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "proposal_events_proposal_created_idx" ON "proposal_events" USING btree ("proposal_id","created_at");--> statement-breakpoint
CREATE INDEX "proposal_versions_proposal_idx" ON "proposal_versions" USING btree ("proposal_id");--> statement-breakpoint
CREATE INDEX "proposals_provider_created_idx" ON "proposals" USING btree ("provider_organization_id","created_at");--> statement-breakpoint
CREATE INDEX "proposals_opportunity_status_idx" ON "proposals" USING btree ("opportunity_id","status");