ALTER TABLE "proposal_events" DROP CONSTRAINT "proposal_events_type_check";--> statement-breakpoint
ALTER TABLE "proposal_events" ADD CONSTRAINT "proposal_events_type_check" CHECK ("proposal_events"."event_type" in ('created', 'revised', 'submitted', 'withdrawn', 'status_changed', 'evaluated', 'shortlisted'));--> statement-breakpoint
CREATE TABLE "proposal_evaluations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"proposal_id" uuid NOT NULL,
	"proposal_version" integer NOT NULL,
	"adapter" varchar(40) NOT NULL,
	"total_score" integer NOT NULL,
	"criteria_json" text NOT NULL,
	"risks_json" text NOT NULL,
	"summary" varchar(1000) NOT NULL,
	"created_by_user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "proposal_evaluations_adapter_check" CHECK ("proposal_evaluations"."adapter" in ('deterministic_dev')),
	CONSTRAINT "proposal_evaluations_score_check" CHECK ("proposal_evaluations"."total_score" >= 0 and "proposal_evaluations"."total_score" <= 100),
	CONSTRAINT "proposal_evaluations_version_check" CHECK ("proposal_evaluations"."proposal_version" >= 1)
);
--> statement-breakpoint
CREATE TABLE "proposal_shortlists" (
	"proposal_id" uuid PRIMARY KEY NOT NULL,
	"evaluation_id" uuid,
	"reason" varchar(500) NOT NULL,
	"decided_by_user_id" text NOT NULL,
	"decided_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "proposal_shortlists_reason_check" CHECK (char_length(trim("proposal_shortlists"."reason")) >= 8)
);
--> statement-breakpoint
ALTER TABLE "proposal_evaluations" ADD CONSTRAINT "proposal_evaluations_proposal_id_proposals_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."proposals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proposal_evaluations" ADD CONSTRAINT "proposal_evaluations_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proposal_shortlists" ADD CONSTRAINT "proposal_shortlists_proposal_id_proposals_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."proposals"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proposal_shortlists" ADD CONSTRAINT "proposal_shortlists_evaluation_id_proposal_evaluations_id_fk" FOREIGN KEY ("evaluation_id") REFERENCES "public"."proposal_evaluations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "proposal_shortlists" ADD CONSTRAINT "proposal_shortlists_decided_by_user_id_user_id_fk" FOREIGN KEY ("decided_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "proposal_evaluations_proposal_created_idx" ON "proposal_evaluations" USING btree ("proposal_id","created_at");
