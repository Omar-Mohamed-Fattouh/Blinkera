ALTER TABLE "project_analyses" DROP CONSTRAINT IF EXISTS "project_analyses_adapter_check";
--> statement-breakpoint
ALTER TABLE "project_analyses" ADD CONSTRAINT "project_analyses_adapter_check" CHECK ("project_analyses"."adapter" in ('deterministic_dev', 'openai', 'python_nlp', 'gemini'));
--> statement-breakpoint
ALTER TABLE "ai_usage_records" DROP CONSTRAINT IF EXISTS "ai_usage_provider_check";
--> statement-breakpoint
ALTER TABLE "ai_usage_records" ADD CONSTRAINT "ai_usage_provider_check" CHECK ("ai_usage_records"."provider" in ('deterministic_dev', 'openai', 'python_nlp', 'gemini'));
