import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";

const sqlite = new Database("sentinel.db");

// Create tables if they don't exist yet
sqlite.exec(`
CREATE TABLE IF NOT EXISTS shipments (
  id TEXT PRIMARY KEY,
  customer TEXT NOT NULL,
  invoice_text TEXT NOT NULL,
  packing_text TEXT NOT NULL,
  bl_text TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new'
);
CREATE TABLE IF NOT EXISTS decisions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shipment_id TEXT NOT NULL,
  action TEXT NOT NULL,
  confidence REAL NOT NULL,
  issues_json TEXT NOT NULL,
  reasoning TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  shipment_id TEXT NOT NULL,
  actor TEXT NOT NULL,
  event TEXT NOT NULL,
  detail_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS customer_rules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer TEXT NOT NULL,
  rule_text TEXT NOT NULL,
  approved INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
`);

export const db = drizzle(sqlite, { schema });
export { schema };

// Helper used everywhere: write one audit entry
export function logAudit(
  shipmentId: string,
  actor: "agent" | "operator" | "system",
  event: string,
  detail: unknown
) {
  db.insert(schema.auditLog)
    .values({
      shipmentId,
      actor,
      event,
      detailJson: JSON.stringify(detail),
      createdAt: new Date().toISOString(),
    })
    .run();
}