ALTER TABLE "project_requirements" ADD COLUMN "requiredness" varchar(16) DEFAULT 'required' NOT NULL;
--> statement-breakpoint
ALTER TABLE "project_requirements" ADD COLUMN "missing_information" varchar(600) DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE "project_requirements" ADD COLUMN "buyer_decision" varchar(16) DEFAULT 'pending' NOT NULL;
--> statement-breakpoint
ALTER TABLE "project_requirements" ADD CONSTRAINT "project_requirements_requiredness_check" CHECK ("requiredness" in ('required', 'recommended', 'optional', 'conditional'));
--> statement-breakpoint
ALTER TABLE "project_requirements" ADD CONSTRAINT "project_requirements_buyer_decision_check" CHECK ("buyer_decision" in ('pending', 'confirmed', 'rejected', 'postponed'));
