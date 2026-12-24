-- Upgrade messaging & notifications to full production feature set
-- 1. Structured replies, forwarding, editing, soft-delete, pinning, voice duration on conversation_messages
ALTER TABLE "conversation_messages" ADD COLUMN IF NOT EXISTS "reply_to_message_id" uuid;--> statement-breakpoint
ALTER TABLE "conversation_messages" ADD COLUMN IF NOT EXISTS "forwarded_from_message_id" uuid;--> statement-breakpoint
ALTER TABLE "conversation_messages" ADD COLUMN IF NOT EXISTS "edited_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "conversation_messages" ADD COLUMN IF NOT EXISTS "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "conversation_messages" ADD COLUMN IF NOT EXISTS "pinned_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "conversation_messages" ADD COLUMN IF NOT EXISTS "pinned_by_user_id" text;--> statement-breakpoint
ALTER TABLE "conversation_messages" ADD COLUMN IF NOT EXISTS "duration_ms" integer;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "conversation_messages" ADD CONSTRAINT "conversation_messages_reply_to_fk"
    FOREIGN KEY ("reply_to_message_id") REFERENCES "public"."conversation_messages"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "conversation_messages" ADD CONSTRAINT "conversation_messages_forwarded_from_fk"
    FOREIGN KEY ("forwarded_from_message_id") REFERENCES "public"."conversation_messages"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "conversation_messages" ADD CONSTRAINT "conversation_messages_pinned_by_fk"
    FOREIGN KEY ("pinned_by_user_id") REFERENCES "public"."user"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "conversation_messages_pinned_idx" ON "conversation_messages" ("conversation_id", "pinned_at");--> statement-breakpoint

-- 2. Emoji reactions on messages
CREATE TABLE IF NOT EXISTS "message_reactions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "message_id" uuid NOT NULL REFERENCES "public"."conversation_messages"("id") ON DELETE CASCADE,
  "user_id" text NOT NULL REFERENCES "public"."user"("id") ON DELETE CASCADE,
  "emoji" varchar(16) NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "message_reactions_unique" UNIQUE ("message_id", "user_id", "emoji")
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "message_reactions_message_idx" ON "message_reactions" ("message_id");--> statement-breakpoint

-- 3. Per-user starred / bookmarked messages
CREATE TABLE IF NOT EXISTS "message_stars" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "message_id" uuid NOT NULL REFERENCES "public"."conversation_messages"("id") ON DELETE CASCADE,
  "user_id" text NOT NULL REFERENCES "public"."user"("id") ON DELETE CASCADE,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "message_stars_unique" UNIQUE ("message_id", "user_id")
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "message_stars_user_idx" ON "message_stars" ("user_id");--> statement-breakpoint

-- 4. Per-user conversation state (pin, mute, archive, mark-as-unread)
CREATE TABLE IF NOT EXISTS "conversation_user_states" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "conversation_id" uuid NOT NULL REFERENCES "public"."conversations"("id") ON DELETE CASCADE,
  "user_id" text NOT NULL REFERENCES "public"."user"("id") ON DELETE CASCADE,
  "pinned_at" timestamp with time zone,
  "muted_until" timestamp with time zone,
  "archived_at" timestamp with time zone,
  "marked_unread" boolean DEFAULT false NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "conversation_user_states_unique" UNIQUE ("conversation_id", "user_id")
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "conversation_user_states_user_idx" ON "conversation_user_states" ("user_id");--> statement-breakpoint

-- 5. Live user presence & typing state
CREATE TABLE IF NOT EXISTS "user_presence" (
  "user_id" text PRIMARY KEY NOT NULL REFERENCES "public"."user"("id") ON DELETE CASCADE,
  "last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
  "typing_conversation_id" uuid REFERENCES "public"."conversations"("id") ON DELETE SET NULL,
  "typing_until" timestamp with time zone
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "user_presence_typing_idx" ON "user_presence" ("typing_conversation_id", "typing_until");--> statement-breakpoint

-- 6. Rich notifications columns (priority, actor, archive, snooze, pin, soft-delete, grouping, metadata)
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "priority" varchar(16) DEFAULT 'normal' NOT NULL;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "actor_user_id" text;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "snoozed_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "pinned_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "group_key" varchar(120);--> statement-breakpoint
ALTER TABLE "notifications" ADD COLUMN IF NOT EXISTS "metadata_json" text;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "notifications" ADD CONSTRAINT "notifications_actor_user_fk"
    FOREIGN KEY ("actor_user_id") REFERENCES "public"."user"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "notifications" ADD CONSTRAINT "notifications_priority_check"
    CHECK ("priority" IN ('urgent', 'high', 'normal', 'low'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "notifications_recipient_state_idx"
  ON "notifications" ("recipient_user_id", "deleted_at", "archived_at", "snoozed_until");--> statement-breakpoint

-- 7. Per-user notification delivery preferences matrix & quiet hours
CREATE TABLE IF NOT EXISTS "notification_preferences" (
  "user_id" text PRIMARY KEY NOT NULL REFERENCES "public"."user"("id") ON DELETE CASCADE,
  "matrix_json" text NOT NULL,
  "quiet_hours_enabled" boolean DEFAULT false NOT NULL,
  "quiet_hours_start" varchar(5) DEFAULT '22:00' NOT NULL,
  "quiet_hours_end" varchar(5) DEFAULT '08:00' NOT NULL,
  "sound_enabled" boolean DEFAULT true NOT NULL,
  "browser_push_enabled" boolean DEFAULT false NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
