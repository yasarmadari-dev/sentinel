import { readFileSync } from "node:fs";
import type { ShipmentCase } from "../types/shipment";
import { db, schema } from "../lib/db";
import { processShipment } from "../lib/process";

async function main() {
  process.env.USE_MOCK = "true"; // this script never calls Claude

  const cases: ShipmentCase[] = JSON.parse(readFileSync("data/shipments.json", "utf-8"));

  db.delete(schema.decisions).run();
  db.update(schema.shipments).set({ status: "new" }).run();

  let correct = 0;
  let autoResolved = 0;
  let escalated = 0;
  let falseConfidence = 0;
  let needlessEscalation = 0;

  for (const c of cases) {
    const d = await processShipment(c.id);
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
}

main();