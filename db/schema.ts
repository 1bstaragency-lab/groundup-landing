import { pgTable, serial, text, timestamp, integer, jsonb, index, date } from "drizzle-orm/pg-core";

/** A client company/artist that can sign in to the campaign portal. */
export const portalClients = pgTable("portal_clients", {
  id: serial().primaryKey(),
  name: text().notNull(),
  company: text().notNull().default(""),
  email: text().notNull().unique(),
  accessCodeHash: text("access_code_hash").notNull(),
  passwordHash: text("password_hash"),
  /** Set once the client signs in with their verified website account. */
  supabaseUserId: text("supabase_user_id").unique(),
  stripeCustomerId: text("stripe_customer_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
});

export type CampaignItem = {
  kind: "influencer" | "service";
  id: string;
  name: string;
  detail?: string;
  section?: string;
};

/** A campaign a client built and submitted from their dashboard. */
export const portalCampaigns = pgTable(
  "portal_campaigns",
  {
    id: serial().primaryKey(),
    clientId: integer("client_id").notNull().references(() => portalClients.id, { onDelete: "cascade" }),
    title: text().notNull(),
    budgetCents: integer("budget_cents").notNull(),
    goals: text().notNull().default(""),
    releaseDate: date("release_date", { mode: "string" }),
    releaseLink: text("release_link").notNull().default(""),
    items: jsonb().$type<CampaignItem[]>().notNull().default([]),
    status: text().notNull().default("submitted"),
    stripeInvoiceId: text("stripe_invoice_id"),
    invoiceUrl: text("invoice_url"),
    invoiceNumber: text("invoice_number"),
    invoiceError: text("invoice_error"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("portal_campaigns_client_idx").on(t.clientId)],
);

/** Timeline entries shown to the client: system events and admin-posted updates. */
export const portalUpdates = pgTable(
  "portal_updates",
  {
    id: serial().primaryKey(),
    campaignId: integer("campaign_id").notNull().references(() => portalCampaigns.id, { onDelete: "cascade" }),
    kind: text().notNull().default("update"),
    title: text().notNull(),
    body: text().notNull().default(""),
    metricLabel: text("metric_label"),
    metricValue: text("metric_value"),
    link: text(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("portal_updates_campaign_idx").on(t.campaignId)],
);

/** Dated work items the team schedules for a campaign. */
export const portalSchedule = pgTable(
  "portal_schedule",
  {
    id: serial().primaryKey(),
    campaignId: integer("campaign_id").notNull().references(() => portalCampaigns.id, { onDelete: "cascade" }),
    /** "influencer:t36" / "service:svc-press"; null for work outside the client's selections. */
    itemKey: text("item_key"),
    title: text().notNull(),
    section: text().notNull().default("other"),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }).notNull(),
    status: text().notNull().default("scheduled"),
    link: text(),
    notes: text().notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("portal_schedule_campaign_idx").on(t.campaignId), index("portal_schedule_date_idx").on(t.scheduledAt)],
);

/** "$10,000+ custom plan — contact us" requests. */
export const portalCustomRequests = pgTable("portal_custom_requests", {
  id: serial().primaryKey(),
  clientId: integer("client_id").references(() => portalClients.id, { onDelete: "set null" }),
  name: text().notNull(),
  email: text().notNull(),
  company: text().notNull().default(""),
  budgetRange: text("budget_range").notNull().default(""),
  timeline: text().notNull().default(""),
  message: text().notNull().default(""),
  status: text().notNull().default("new"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

/** Small key/value store (holds the generated session-signing secret). */
export const portalSettings = pgTable("portal_settings", {
  key: text().primaryKey(),
  value: text().notNull(),
});
