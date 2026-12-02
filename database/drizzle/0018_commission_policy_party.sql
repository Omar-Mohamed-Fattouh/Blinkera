ALTER TABLE "commission_policies"
  ADD COLUMN IF NOT EXISTS "party" varchar(32) DEFAULT 'provider' NOT NULL;
--> statement-breakpoint
UPDATE "commission_policies" SET "party" = 'provider' WHERE "party" IS NULL OR trim("party") = '';
--> statement-breakpoint
ALTER TABLE "commission_policies" DROP CONSTRAINT IF EXISTS "commission_policies_party_check";
--> statement-breakpoint
ALTER TABLE "commission_policies" ADD CONSTRAINT "commission_policies_party_check" CHECK ("party" in ('provider', 'customer'));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "commission_policies_party_effective_idx" ON "commission_policies" USING btree ("party","effective_from");
