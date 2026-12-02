ALTER TABLE "projects" ALTER COLUMN "objective" SET DATA TYPE varchar(4000);
--> statement-breakpoint
ALTER TABLE "projects" ALTER COLUMN "budget" SET DATA TYPE varchar(120);
--> statement-breakpoint
ALTER TABLE "projects" ALTER COLUMN "deadline" SET DATA TYPE varchar(120);
