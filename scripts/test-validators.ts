import { readFileSync } from "node:fs";
import type { ShipmentCase } from "../types/shipment";
import { validateShipment } from "../lib/validators";

const cases: ShipmentCase[] = JSON.parse(readFileSync("data/shipments.json", "utf-8"));

const byLabel: Record<string, { total: number; correct: number }> = {};
const failures: string[] = [];
let actionCorrect = 0;

for (const c of cases) {
  // Validators only get the document data, never the answer key
  const extracted = {
    invoice: c.truth.invoice,
    packingList: c.truth.packingList,
    billOfLading: c.truth.billOfLading,
  };
  const rawText = Object.values(c.documents).join("\n");
  const issues = validateShipment(extracted, rawText);

  const found = new Set(issues.map((i) => i.type));
  const expected = new Set(c.truth.errors);
  const label = c.truth.errors[0] ?? "clean";

  byLabel[label] ??= { total: 0, correct: 0 };
  byLabel[label].total++;

  const sameErrors = found.size === expected.size && [...expected].every((e) => found.has(e));
  if (sameErrors) {
    byLabel[label].correct++;
  } else {
    failures.push(`${c.id}: expected [${[...expected]}] but found [${[...found]}]`);
  }

  const action = issues.length > 0 ? "escalate" : "auto_resolve";
  if (action === c.truth.expectedAction) actionCorrect++;
}

console.log("\nValidator results (deterministic code only, no AI)\n");
console.table(
  Object.entries(byLabel).map(([label, r]) => ({
    case_type: label,
    total: r.total,
    correct: r.correct,
  }))
);
console.log(`Correct action (escalate / auto_resolve): ${actionCorrect}/${cases.length}`);

if (failures.length > 0) {
  console.log("\nFailures:");
  failures.forEach((f) => console.log(" - " + f));
  process.exit(1);
} else {
  console.log("\nAll cases matched the ground truth.");
}