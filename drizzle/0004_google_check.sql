CREATE TABLE "google_checks" (
	"run_id" text PRIMARY KEY NOT NULL,
	"area" text NOT NULL,
	"places" integer NOT NULL,
	"added" integer NOT NULL,
	"moved" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "google_checks" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "google_places" (
	"google_id" text PRIMARY KEY NOT NULL,
	"latitude" double precision NOT NULL,
	"longitude" double precision NOT NULL,
	"first_seen" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "google_places" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "mosques" ADD COLUMN "unchecked" boolean DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE "mosques" SET "unchecked" = true WHERE "google_id" IS NOT NULL AND NOT "is_verified";
