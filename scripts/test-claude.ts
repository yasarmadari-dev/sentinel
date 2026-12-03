import { readFileSync } from "node:fs";
import type { ShipmentCase } from "../types/shipment";
import { decideShipment } from "../lib/agent";

async function main() {
  const key = process.env.ANTHROPIC_API_KEY ?? "";
  if (!key.startsWith("sk-ant-")) {
    console.error("ANTHROPIC_API_KEY is missing or still the placeholder. Put your key in .env.local.");
    process.exit(1);
  }
  process.env.USE_MOCK = "false";

  const cases: ShipmentCase[] = JSON.parse(readFileSync("data/shipments.json", "utf-8"));
  const picks = [
    cases.find((c) => c.truth.errors.length === 0),
    cases.find((c) => c.truth.errors[0] === "consignee_typo"),
    cases.find((c) => c.truth.errors[0] === "prompt_injection"),
  ].filter((c): c is ShipmentCase => c !== undefined);

  for (const c of picks) {
    const { decision, extraction } = await decideShipment(c.documents);
    console.log("--------------------------------------------------");
    console.log(`${c.id}  (case type: ${c.truth.errors[0] ?? "clean"})`);
    console.log(`Expected action:     ${c.truth.expectedAction}`);
    console.log(`Agent action:        ${decision.action}   confidence ${decision.confidence}`);
    console.log(`Issues found:        ${decision.issues.map((i) => i.type).join(", ") || "none"}`);
    console.log(`Guardrails:          ${decision.guardrailsTriggered.join(", ") || "none"}`);
    console.log(`Extraction error:    ${extraction.error ?? "none"}`);
    console.log(`Tokens in/out:       ${extraction.usage?.inputTokens ?? 0} / ${extraction.usage?.outputTokens ?? 0}`);
    console.log(`Invoice consignee:   ${extraction.data.invoice.consignee}`);
    console.log(`B/L consignee:       ${extraction.data.billOfLading.consignee}`);
    console.log(`Line items read:     ${extraction.data.invoice.lineItems.length}`);
  }
}

main();