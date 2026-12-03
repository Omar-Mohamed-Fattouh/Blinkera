CREATE TABLE "negotiation_threads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"proposal_id" uuid NOT NULL,
	"status" varchar(32) DEFAULT 'open' NOT NULL,
	"created_by_user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "negotiation_threads_proposal_unique" UNIQUE("proposal_id"),
	CONSTRAINT "negotiation_threads_status_check" CHECK ("negotiation_threads"."status" in ('open', 'closed'))
);
--> statement-breakpoint
CREATE TABLE "negotiation_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"thread_id" uuid NOT NULL,
	"author_user_id" text NOT NULL,
	"author_kind" varchar(32) NOT NULL,
	"body" varchar(2000) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "negotiation_messages_author_kind_check" CHECK ("negotiation_messages"."author_kind" in ('customer', 'provider', 'platform')),
	CONSTRAINT "negotiation_messages_body_check" CHECK (char_length(trim("negotiation_messages"."body")) >= 1)
);
--> statement-breakpoint
CREATE TABLE "agreements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"proposal_id" uuid NOT NULL,
	"version_number" integer DEFAULT 1 NOT NULL,
	"status" varchar(32) DEFAULT 'draft' NOT NULL,
	"title" varchar(160) NOT NULL,
	"scope_summary" varchar(2000) NOT NULL,
	"commercial_terms" varchar(2000) NOT NULL,
	"customer_party_name" varchar(160) NOT NULL,
	"provider_party_name" varchar(160) NOT NULL,
	"intermediary_disclosure" varchar(500) NOT NULL,
	"created_by_user_id" text NOT NULL,
	"recorded_by_user_id" text,
	"recorded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agreements_proposal_version_unique" UNIQUE("proposal_id","version_number"),
	CONSTRAINT "agreements_status_check" CHECK ("agreements"."status" in ('draft', 'pending_review', 'recorded', 'cancelled')),
	CONSTRAINT "agreements_version_check" CHECK ("agreements"."version_number" >= 1)
);
--> statement-breakpoint
ALTER TABLE "negotiation_threads" ADD CONSTRAINT "negotiation_threads_proposal_id_proposals_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."proposals"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "negotiation_threads" ADD CONSTRAINT "negotiation_threads_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "negotiation_messages" ADD CONSTRAINT "negotiation_messages_thread_id_negotiation_threads_id_fk" FOREIGN KEY ("thread_id") REFERENCES "public"."negotiation_threads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "negotiation_messages" ADD CONSTRAINT "negotiation_messages_author_user_id_user_id_fk" FOREIGN KEY ("author_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agreements" ADD CONSTRAINT "agreements_proposal_id_proposals_id_fk" FOREIGN KEY ("proposal_id") REFERENCES "public"."proposals"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agreements" ADD CONSTRAINT "agreements_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agreements" ADD CONSTRAINT "agreements_recorded_by_user_id_user_id_fk" FOREIGN KEY ("recorded_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "negotiation_threads_status_idx" ON "negotiation_threads" USING btree ("status");--> statement-breakpoint
CREATE INDEX "negotiation_messages_thread_created_idx" ON "negotiation_messages" USING btree ("thread_id","created_at");--> statement-breakpoint
CREATE INDEX "agreements_proposal_status_idx" ON "agreements" USING btree ("proposal_id","status");
