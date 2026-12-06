CREATE TABLE "project_requirement_dependencies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"requirement_id" uuid NOT NULL,
	"depends_on_requirement_id" uuid NOT NULL,
	"source" varchar(40) DEFAULT 'blueprint' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "project_requirement_dependencies" ADD CONSTRAINT "project_requirement_dependencies_requirement_id_project_requirements_id_fk" FOREIGN KEY ("requirement_id") REFERENCES "public"."project_requirements"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "project_requirement_dependencies" ADD CONSTRAINT "project_requirement_dependencies_depends_on_requirement_id_project_requirements_id_fk" FOREIGN KEY ("depends_on_requirement_id") REFERENCES "public"."project_requirements"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "project_requirement_dependencies_edge_unique" ON "project_requirement_dependencies" USING btree ("requirement_id","depends_on_requirement_id");
--> statement-breakpoint
CREATE INDEX "project_requirement_dependencies_requirement_idx" ON "project_requirement_dependencies" USING btree ("requirement_id");
--> statement-breakpoint
CREATE INDEX "project_requirement_dependencies_depends_idx" ON "project_requirement_dependencies" USING btree ("depends_on_requirement_id");
--> statement-breakpoint
ALTER TABLE "project_requirement_dependencies" ADD CONSTRAINT "project_requirement_dependencies_source_check" CHECK ("source" in ('blueprint', 'ops', 'system'));
--> statement-breakpoint
ALTER TABLE "project_requirement_dependencies" ADD CONSTRAINT "project_requirement_dependencies_not_self_check" CHECK ("requirement_id" <> "depends_on_requirement_id");
