CREATE TABLE "stored_attachments" (
	"storage_key" varchar(480) PRIMARY KEY NOT NULL,
	"mime_type" varchar(160) NOT NULL,
	"file_name" varchar(260) NOT NULL,
	"size_bytes" integer NOT NULL,
	"content" bytea NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stored_attachments_size_bytes_check" CHECK ("size_bytes" > 0 AND "size_bytes" <= 10485760)
);
