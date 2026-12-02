import { extractShipment, type RawDocs } from "./extract";
import { validateShipment } from "./validators";
import { applyGuardrails, type Decision } from "./guardrails";

// Pure function: documents in, decision out. No database, easy to test and eval.
export function decideShipment(docs: RawDocs): { decision: Decision; source: string } {
  const extraction = extractShipment(docs);
  const rawText = [docs.invoice, docs.packingList, docs.billOfLading].join("\n");
  const issues = validateShipment(extraction.data, rawText);

  const action = issues.length > 0 ? "escalate" : "auto_resolve";
  const reasoning =
    issues.length === 0
      ? "All checks passed: quantities, weights, HTS codes, currency, consignee and Incoterm are consistent."
      : `Found ${issues.length} issue(s): ${issues.map((i) => i.message).join("; ")}`;

  const decision = applyGuardrails(
    { action, confidence: extraction.confidence, issues, reasoning },
    extraction.data.invoice.totalValue
  );
  return { decision, source: extraction.source };
}