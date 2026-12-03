import { extractShipment, type RawDocs, type ExtractionResult } from "./extract";
import { validateShipment } from "./validators";
import { applyGuardrails, type Decision } from "./guardrails";

// Documents in, decision out. No database inside, so the eval can call it many times.
export async function decideShipment(
  docs: RawDocs
): Promise<{ decision: Decision; extraction: ExtractionResult }> {
  const extraction = await extractShipment(docs);
  const rawText = [docs.invoice, docs.packingList, docs.billOfLading].join("\n");
  const issues = validateShipment(extraction.data, rawText);

  const action = issues.length > 0 ? "escalate" : "auto_resolve";
  const reasoning =
    (extraction.error ? `Extraction problem (${extraction.error}). ` : "") +
    (issues.length === 0
      ? "All checks passed: quantities, weights, HTS codes, currency, consignee and Incoterm are consistent."
      : `Found ${issues.length} issue(s): ${issues.map((i) => i.message).join("; ")}`);

  const decision = applyGuardrails(
    { action, confidence: extraction.confidence, issues, reasoning },
    extraction.data.invoice.totalValue
  );
  return { decision, extraction };
}