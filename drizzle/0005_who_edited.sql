ALTER TABLE "history" ADD COLUMN "suggested_by" uuid;--> statement-breakpoint
ALTER TABLE "suggestions" ADD COLUMN "user_id" uuid;--> statement-breakpoint
ALTER TABLE "history" ADD CONSTRAINT "history_suggested_by_users_id_fk" FOREIGN KEY ("suggested_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "suggestions" ADD CONSTRAINT "suggestions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
UPDATE "suggestions" s SET "user_id" = u."id" FROM "users" u WHERE s."user_id" IS NULL AND s."sender_hash" = 'user:' || u."id"::text;