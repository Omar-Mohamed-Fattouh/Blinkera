CREATE TABLE "user_profiles" (
	"user_id" text PRIMARY KEY NOT NULL,
	"phone" varchar(40) DEFAULT '' NOT NULL,
	"phone_secondary" varchar(40) DEFAULT '' NOT NULL,
	"address_line1" varchar(200) DEFAULT '' NOT NULL,
	"address_line2" varchar(200) DEFAULT '' NOT NULL,
	"city" varchar(120) DEFAULT '' NOT NULL,
	"region" varchar(120) DEFAULT '' NOT NULL,
	"postal_code" varchar(32) DEFAULT '' NOT NULL,
	"country" varchar(120) DEFAULT '' NOT NULL,
	"job_title" varchar(160) DEFAULT '' NOT NULL,
	"bio" varchar(2000) DEFAULT '' NOT NULL,
	"avatar_storage_key" varchar(260),
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "user_profiles" ADD CONSTRAINT "user_profiles_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
