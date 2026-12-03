CREATE TABLE IF NOT EXISTS "requirement_clarification_messages" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "requirement_id" uuid NOT NULL,
  "author_user_id" text NOT NULL,
  "author_kind" varchar(32) NOT NULL,
  "body" varchar(2000) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "requirement_clarification_messages"
    ADD CONSTRAINT "requirement_clarification_messages_requirement_id_project_requirements_id_fk"
    FOREIGN KEY ("requirement_id") REFERENCES "public"."project_requirements"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "requirement_clarification_messages"
    ADD CONSTRAINT "requirement_clarification_messages_author_user_id_user_id_fk"
    FOREIGN KEY ("author_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "requirement_clarification_messages_requirement_created_idx"
  ON "requirement_clarification_messages" ("requirement_id", "created_at");
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "requirement_clarification_messages"
    ADD CONSTRAINT "requirement_clarification_messages_author_kind_check"
    CHECK ("author_kind" in ('ops', 'customer'));
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "requirement_clarification_messages"
    ADD CONSTRAINT "requirement_clarification_messages_body_check"
    CHECK (char_length(trim("body")) >= 1);
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
INSERT INTO "requirement_clarification_messages" (
  "requirement_id",
  "author_user_id",
  "author_kind",
  "body",
  "created_at"
)
SELECT
  pr."id",
  COALESCE(pr."clarification_asked_by_user_id", p."created_by_user_id"),
  'ops',
  pr."clarification_question",
  COALESCE(pr."clarification_asked_at", pr."updated_at", pr."created_at")
FROM "project_requirements" pr
INNER JOIN "projects" p ON p."id" = pr."project_id"
WHERE pr."clarification_question" IS NOT NULL
  AND char_length(trim(pr."clarification_question")) >= 1
  AND COALESCE(pr."clarification_asked_by_user_id", p."created_by_user_id") IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM "requirement_clarification_messages" existing
    WHERE existing."requirement_id" = pr."id"
      AND existing."author_kind" = 'ops'
      AND existing."body" = pr."clarification_question"
  );
--> statement-breakpoint
INSERT INTO "requirement_clarification_messages" (
  "requirement_id",
  "author_user_id",
  "author_kind",
  "body",
  "created_at"
)
SELECT
  pr."id",
  COALESCE(pr."clarification_answered_by_user_id", p."created_by_user_id"),
  'customer',
  pr."clarification_answer",
  COALESCE(pr."clarification_answered_at", pr."updated_at", pr."created_at")
FROM "project_requirements" pr
INNER JOIN "projects" p ON p."id" = pr."project_id"
WHERE pr."clarification_answer" IS NOT NULL
  AND char_length(trim(pr."clarification_answer")) >= 1
  AND COALESCE(pr."clarification_answered_by_user_id", p."created_by_user_id") IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM "requirement_clarification_messages" existing
    WHERE existing."requirement_id" = pr."id"
      AND existing."author_kind" = 'customer'
      AND existing."body" = pr."clarification_answer"
  );
