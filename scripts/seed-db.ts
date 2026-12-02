import { readFileSync } from "node:fs";
import type { ShipmentCase } from "../types/shipment";
import { db, schema, logAudit } from "../lib/db";

const cases: ShipmentCase[] = JSON.parse(readFileSync("data/shipments.json", "utf-8"));

db.delete(schema.shipments).run();
db.delete(schema.decisions).run();
db.delete(schema.auditLog).run();

for (const c of cases) {
  db.insert(schema.shipments)
    .values({
      id: c.id,
      customer: c.customer,
      invoiceText: c.documents.invoice,
      packingText: c.documents.packingList,
      blText: c.documents.billOfLading,
      status: "new",
    })
    .run();
  logAudit(c.id, "system", "shipment_loaded", { customer: c.customer });
}

console.log(`Seeded ${cases.length} shipments into sentinel.db`);