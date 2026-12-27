ALTER TABLE "project_events" DROP CONSTRAINT "project_events_type_check";--> statement-breakpoint
ALTER TABLE "project_events" ADD CONSTRAINT "project_events_type_check" CHECK ("project_events"."event_type" in ('created', 'updated', 'status_changed', 'draft_attached', 'submitted', 'analysis_created', 'analysis_decision'));
