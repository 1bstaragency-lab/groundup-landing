CREATE TABLE "portal_schedule" (
	"id" serial PRIMARY KEY,
	"campaign_id" integer NOT NULL,
	"item_key" text,
	"title" text NOT NULL,
	"section" text DEFAULT 'other' NOT NULL,
	"scheduled_at" timestamp with time zone NOT NULL,
	"status" text DEFAULT 'scheduled' NOT NULL,
	"link" text,
	"notes" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "portal_clients" ADD COLUMN "supabase_user_id" text;--> statement-breakpoint
ALTER TABLE "portal_clients" ADD CONSTRAINT "portal_clients_supabase_user_id_key" UNIQUE("supabase_user_id");--> statement-breakpoint
CREATE INDEX "portal_schedule_campaign_idx" ON "portal_schedule" ("campaign_id");--> statement-breakpoint
CREATE INDEX "portal_schedule_date_idx" ON "portal_schedule" ("scheduled_at");--> statement-breakpoint
ALTER TABLE "portal_schedule" ADD CONSTRAINT "portal_schedule_campaign_id_portal_campaigns_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "portal_campaigns"("id") ON DELETE CASCADE;