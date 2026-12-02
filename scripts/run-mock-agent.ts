import { readFileSync } from "node:fs";
import type { ShipmentCase } from "../types/shipment";
import { db, schema } from "../lib/db";
import { processShipment } from "../lib/process";

const cases: ShipmentCase[] = JSON.parse(readFileSync("data/shipments.json", "utf-8"));

// Start fresh: remove old decisions and reset statuses (the audit log is append-only)
db.delete(schema.decisions).run();
db.update(schema.shipments).set({ status: "new" }).run();

let correct = 0;
let autoResolved = 0;
let escalated = 0;
let falseConfidence = 0; // auto-resolved but should have escalated (dangerous)
let needlessEscalation = 0; // escalated but was clean (wasteful)

for (const c of cases) {
  const d = processShipment(c.id);
  if (d.action === "auto_resolve") autoResolved++;
  else escalated++;

  if (d.action === c.truth.expectedAction) correct++;
  else if (d.action === "auto_resolve") falseConfidence++;
  else needlessEscalation++;
}

console.log("\nMOCK MODE RUN (regex extractor, NOT AI. Do not quote these numbers.)\n");
console.log(`Correct action:        ${correct}/${cases.length}`);
console.log(`Auto-resolved:         ${autoResolved}`);
console.log(`Escalated:             ${escalated}`);
console.log(`False confidence:      ${falseConfidence}  (want 0)`);
console.log(`Needless escalations:  ${needlessEscalation}`);