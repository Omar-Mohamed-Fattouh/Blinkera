CREATE TABLE "commission_policies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(120) NOT NULL,
	"kind" varchar(32) NOT NULL,
	"percentage_rate" varchar(32),
	"fixed_amount" varchar(32),
	"minimum_fee" varchar(32),
	"maximum_fee" varchar(32),
	"currency" varchar(3) DEFAULT 'EGP' NOT NULL,
	"category_slug" varchar(80),
	"effective_from" timestamp with time zone DEFAULT now() NOT NULL,
	"effective_to" timestamp with time zone,
	"created_by_user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "commission_policies_kind_check" CHECK ("commission_policies"."kind" in ('percentage', 'fixed')),
	CONSTRAINT "commission_policies_currency_check" CHECK ("commission_policies"."currency" ~ '^[A-Z]{3}$')
);
--> statement-breakpoint
CREATE TABLE "financial_ledger_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"agreement_id" uuid NOT NULL,
	"policy_id" uuid,
	"entry_kind" varchar(40) NOT NULL,
	"amount" varchar(32) NOT NULL,
	"currency" varchar(3) NOT NULL,
	"memo" varchar(500) DEFAULT '' NOT NULL,
	"created_by_user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "financial_ledger_kind_check" CHECK ("financial_ledger_entries"."entry_kind" in ('project_value', 'provider_commission', 'customer_service_fee', 'provider_net', 'adjustment')),
	CONSTRAINT "financial_ledger_currency_check" CHECK ("financial_ledger_entries"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "financial_ledger_amount_check" CHECK ("financial_ledger_entries"."amount" ~ '^[0-9]+(\.[0-9]{2})?$')
);
--> statement-breakpoint
ALTER TABLE "commission_policies" ADD CONSTRAINT "commission_policies_category_slug_categories_slug_fk" FOREIGN KEY ("category_slug") REFERENCES "public"."categories"("slug") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commission_policies" ADD CONSTRAINT "commission_policies_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financial_ledger_entries" ADD CONSTRAINT "financial_ledger_entries_agreement_id_agreements_id_fk" FOREIGN KEY ("agreement_id") REFERENCES "public"."agreements"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financial_ledger_entries" ADD CONSTRAINT "financial_ledger_entries_policy_id_commission_policies_id_fk" FOREIGN KEY ("policy_id") REFERENCES "public"."commission_policies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "financial_ledger_entries" ADD CONSTRAINT "financial_ledger_entries_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "commission_policies_category_effective_idx" ON "commission_policies" USING btree ("category_slug","effective_from");--> statement-breakpoint
CREATE INDEX "financial_ledger_agreement_created_idx" ON "financial_ledger_entries" USING btree ("agreement_id","created_at");
