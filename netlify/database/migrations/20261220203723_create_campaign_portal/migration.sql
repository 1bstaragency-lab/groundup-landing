CREATE TABLE "portal_campaigns" (
	"id" serial PRIMARY KEY,
	"client_id" integer NOT NULL,
	"title" text NOT NULL,
	"budget_cents" integer NOT NULL,
	"goals" text DEFAULT '' NOT NULL,
	"release_link" text DEFAULT '' NOT NULL,
	"items" jsonb DEFAULT '[]' NOT NULL,
	"status" text DEFAULT 'submitted' NOT NULL,
	"stripe_invoice_id" text,
	"invoice_url" text,
	"invoice_number" text,
	"invoice_error" text,
	"paid_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "portal_clients" (
	"id" serial PRIMARY KEY,
	"name" text NOT NULL,
	"company" text DEFAULT '' NOT NULL,
	"email" text NOT NULL UNIQUE,
	"access_code_hash" text NOT NULL,
	"stripe_customer_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_login_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "portal_custom_requests" (
	"id" serial PRIMARY KEY,
	"client_id" integer,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"company" text DEFAULT '' NOT NULL,
	"budget_range" text DEFAULT '' NOT NULL,
	"timeline" text DEFAULT '' NOT NULL,
	"message" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'new' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "portal_settings" (
	"key" text PRIMARY KEY,
	"value" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "portal_updates" (
	"id" serial PRIMARY KEY,
	"campaign_id" integer NOT NULL,
	"kind" text DEFAULT 'update' NOT NULL,
	"title" text NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"metric_label" text,
	"metric_value" text,
	"link" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "portal_campaigns_client_idx" ON "portal_campaigns" ("client_id");--> statement-breakpoint
CREATE INDEX "portal_updates_campaign_idx" ON "portal_updates" ("campaign_id");--> statement-breakpoint
ALTER TABLE "portal_campaigns" ADD CONSTRAINT "portal_campaigns_client_id_portal_clients_id_fkey" FOREIGN KEY ("client_id") REFERENCES "portal_clients"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "portal_custom_requests" ADD CONSTRAINT "portal_custom_requests_client_id_portal_clients_id_fkey" FOREIGN KEY ("client_id") REFERENCES "portal_clients"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "portal_updates" ADD CONSTRAINT "portal_updates_campaign_id_portal_campaigns_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "portal_campaigns"("id") ON DELETE CASCADE;