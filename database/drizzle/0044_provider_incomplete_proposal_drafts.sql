ALTER TABLE "provider_proposal_details" ALTER COLUMN "valid_until" DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE "provider_proposal_details" ADD CONSTRAINT "provider_proposal_submitted_validity_check" CHECK ("submitted_at" IS NULL OR "valid_until" IS NOT NULL);
