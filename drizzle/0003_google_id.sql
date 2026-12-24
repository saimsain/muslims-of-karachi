ALTER TABLE "mosques" ADD COLUMN "google_id" text;--> statement-breakpoint
ALTER TABLE "mosques" ADD CONSTRAINT "mosques_google_id_unique" UNIQUE("google_id");