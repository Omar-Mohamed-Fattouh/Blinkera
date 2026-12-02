ALTER TABLE "proposal_evaluations" DROP CONSTRAINT IF EXISTS "proposal_evaluations_adapter_check";
--> statement-breakpoint
ALTER TABLE "proposal_evaluations" ADD CONSTRAINT "proposal_evaluations_adapter_check"
  CHECK ("adapter" in ('deterministic_dev', 'openai'));
