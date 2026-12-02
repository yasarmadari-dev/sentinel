import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";

// One row per shipment case
export const shipments = sqliteTable("shipments", {
  id: text("id").primaryKey(), // e.g. SHP-001
  customer: text("customer").notNull(),
  invoiceText: text("invoice_text").notNull(),
  packingText: text("packing_text").notNull(),
  blText: text("bl_text").notNull(),
  status: text("status").notNull().default("new"), // new | auto_resolved | needs_review | approved | rejected
});

// One row per agent decision (a shipment can be re-run)
export const decisions = sqliteTable("decisions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  shipmentId: text("shipment_id").notNull(),
  action: text("action").notNull(), // auto_resolve | escalate
  confidence: real("confidence").notNull(),
  issuesJson: text("issues_json").notNull(), // JSON list of issues
  reasoning: text("reasoning").notNull(),
  createdAt: text("created_at").notNull(),
});

// Every event, who did what and when
export const auditLog = sqliteTable("audit_log", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  shipmentId: text("shipment_id").notNull(),
  actor: text("actor").notNull(), // agent | operator | system
  event: text("event").notNull(), // e.g. decision_made, approved, rejected
  detailJson: text("detail_json").notNull(),
  createdAt: text("created_at").notNull(),
});

// Customer rules learned from operator corrections (used on Day 8)
export const customerRules = sqliteTable("customer_rules", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  customer: text("customer").notNull(),
  ruleText: text("rule_text").notNull(),
  approved: integer("approved").notNull().default(0), // 0 = proposed, 1 = approved
  createdAt: text("created_at").notNull(),
});