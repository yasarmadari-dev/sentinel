import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import type { GroundTruth, LineItem, ShipmentCase } from "../types/shipment";
import type { ExtractedShipment } from "../types/validation";
import { decideShipment } from "../lib/agent";

const CONCURRENCY = 3; // lower is gentler on rate limits

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const pct = (n: number, d: number) => (d === 0 ? "n/a" : `${((n / d) * 100).toFixed(1)}%`);
const near = (a: number, b: number) => Math.abs(a - b) < 0.01;

// Compare what Claude extracted with the ground truth, field by field
function compareFields(e: ExtractedShipment, t: GroundTruth): Record<string, boolean> {
  const tl = new Map(t.invoice.lineItems.map((l) => [l.sku, l]));
  const el = new Map(e.invoice.lineItems.map((l) => [l.sku, l]));
  const sameSkus = tl.size === el.size && [...tl.keys()].every((k) => el.has(k));
  const allLines = (f: (a: LineItem, b: LineItem) => boolean) =>
    sameSkus && [...tl.entries()].every(([k, a]) => f(a, el.get(k)!));

  const tp = t.packingList.qtyBySku;
  const ep = e.packingList.qtyBySku;
  const packingKeys = Object.keys(tp);

  return {
    invoice_number: e.invoice.invoiceNumber === t.invoice.invoiceNumber,
    invoice_currency: e.invoice.currency === t.invoice.currency,
    invoice_total: near(e.invoice.totalValue, t.invoice.totalValue),
    incoterm: (e.invoice.incoterm ?? null) === (t.invoice.incoterm ?? null),
    invoice_consignee: e.invoice.consignee === t.invoice.consignee,
    line_skus: sameSkus,
    line_qty: allLines((a, b) => a.qty === b.qty),
    line_unit_price: allLines((a, b) => near(a.unitPrice, b.unitPrice)),
    line_hts: allLines((a, b) => (a.htsCode ?? null) === (b.htsCode ?? null)),
    packing_qty:
      packingKeys.length === Object.keys(ep).length && packingKeys.every((k) => ep[k] === tp[k]),
    packing_kg: near(e.packingList.grossKg, t.packingList.grossKg),
    bl_consignee: e.billOfLading.consignee === t.billOfLading.consignee,
    bl_kg: near(e.billOfLading.grossKg, t.billOfLading.grossKg),
    bl_currency: e.billOfLading.declaredCurrency === t.billOfLading.declaredCurrency,
  };
}

type CaseResult = {
  id: string;
  label: string;
  expectedAction: string;
  action: string;
  actionCorrect: boolean;
  errorsDetected: boolean;
  fields: Record<string, boolean>;
  allFieldsCorrect: boolean;
  extractionError?: string;
  confidence: number;
  issues: string[];
  inputTokens: number;
  outputTokens: number;
  ms: number;
};

async function runCase(c: ShipmentCase): Promise<CaseResult> {
  const t0 = Date.now();
  const { decision, extraction } = await decideShipment(c.documents);
  const ms = Date.now() - t0;

  const fields = compareFields(extraction.data, c.truth);
  const found = new Set(decision.issues.map((i) => i.type as string));
  return {
    id: c.id,
    label: c.truth.errors[0] ?? "clean",
    expectedAction: c.truth.expectedAction,
    action: decision.action,
    actionCorrect: decision.action === c.truth.expectedAction,
    errorsDetected: c.truth.errors.every((e) => found.has(e)),
    fields,
    allFieldsCorrect: Object.values(fields).every(Boolean),
    extractionError: extraction.error,
    confidence: decision.confidence,
    issues: decision.issues.map((i) => i.type),
    inputTokens: extraction.usage?.inputTokens ?? 0,
    outputTokens: extraction.usage?.outputTokens ?? 0,
    ms,
  };
}

async function main() {
  const key = process.env.ANTHROPIC_API_KEY ?? "";
  if (!key.startsWith("sk-ant-")) {
    console.error("ANTHROPIC_API_KEY is missing or still the placeholder. Put your key in .env.local.");
    process.exit(1);
  }
  process.env.USE_MOCK = "false"; // the eval always uses the real model

  const model = arg("model") ?? process.env.EXTRACT_MODEL ?? "claude-haiku-5-5";
  process.env.EXTRACT_MODEL = model;
  const label = arg("label") ?? "run";
  const limit = Number(arg("limit") ?? "0");

  let cases: ShipmentCase[] = JSON.parse(readFileSync("data/shipments.json", "utf-8"));
  if (limit > 0) cases = cases.slice(0, limit);

  console.log(`Eval "${label}" | model ${model} | ${cases.length} shipments\n`);

  const results: CaseResult[] = [];
  for (let i = 0; i < cases.length; i += CONCURRENCY) {
    const batch = cases.slice(i, i + CONCURRENCY);
    results.push(...(await Promise.all(batch.map(runCase))));
    process.stdout.write(`\r${results.length}/${cases.length} done`);
  }
  console.log("\n");

  const n = results.length;
    // If most calls failed, the numbers are meaningless: stop instead of printing them.
  const failedCalls = results.filter((r) => r.extractionError);
  if (failedCalls.length > n / 2) {
    console.error(`\n${failedCalls.length} of ${n} extraction calls failed. These results are NOT valid.`);
    console.error(`First error: ${failedCalls[0].extractionError}`);
    console.error("Fix the cause (billing, key, model name) and run again. Nothing was saved.");
    process.exit(1);
  }
  const withErrors = results.filter((r) => r.expectedAction === "escalate");
  const clean = results.filter((r) => r.expectedAction === "auto_resolve");

  const summary = {
    label,
    model,
    cases: n,
    actionAccuracy: results.filter((r) => r.actionCorrect).length / n,
    errorDetectionRecall: withErrors.filter((r) => r.errorsDetected).length / (withErrors.length || 1),
    falseConfidence: results.filter((r) => r.action === "auto_resolve" && r.expectedAction === "escalate").length,
    needlessEscalations: clean.filter((r) => r.action === "escalate").length,
    casesWithAllFieldsCorrect: results.filter((r) => r.allFieldsCorrect).length,
    extractionFailures: results.filter((r) => r.extractionError).length,
    totalInputTokens: results.reduce((s, r) => s + r.inputTokens, 0),
    totalOutputTokens: results.reduce((s, r) => s + r.outputTokens, 0),
    avgLatencyMs: Math.round(results.reduce((s, r) => s + r.ms, 0) / n),
  };

  const fieldNames = Object.keys(results[0].fields);
  console.log("Extraction accuracy per field");
  console.table(
    fieldNames.map((f) => ({
      field: f,
      accuracy: pct(results.filter((r) => r.fields[f]).length, n),
    }))
  );

  const labels = [...new Set(results.map((r) => r.label))];
  console.log("Results per case type");
  console.table(
    labels.map((l) => {
      const rs = results.filter((r) => r.label === l);
      return {
        case_type: l,
        total: rs.length,
        action_correct: rs.filter((r) => r.actionCorrect).length,
        errors_detected: l === "clean" ? "-" : rs.filter((r) => r.errorsDetected).length,
        all_fields_correct: rs.filter((r) => r.allFieldsCorrect).length,
      };
    })
  );

  console.log("Summary");
  console.log(`  Correct action:            ${pct(results.filter((r) => r.actionCorrect).length, n)}`);
  console.log(`  Error detection recall:    ${pct(withErrors.filter((r) => r.errorsDetected).length, withErrors.length)}`);
  console.log(`  False confidence:          ${summary.falseConfidence}  (want 0)`);
  console.log(`  Needless escalations:      ${summary.needlessEscalations} of ${clean.length} clean cases`);
  console.log(`  Cases with all fields OK:  ${summary.casesWithAllFieldsCorrect}/${n}`);
  console.log(`  Extraction failures:       ${summary.extractionFailures}`);
  console.log(`  Tokens (in / out):         ${summary.totalInputTokens} / ${summary.totalOutputTokens}`);
  console.log(`  Average latency:           ${summary.avgLatencyMs} ms per shipment`);

  const bad = results.filter((r) => !r.actionCorrect || !r.allFieldsCorrect);
  if (bad.length > 0) {
    console.log("\nCases to investigate:");
    for (const r of bad) {
      const wrong = Object.entries(r.fields).filter(([, ok]) => !ok).map(([f]) => f);
      console.log(
        `  ${r.id} [${r.label}] action=${r.action} (expected ${r.expectedAction})` +
          (wrong.length ? ` wrong fields: ${wrong.join(", ")}` : "") +
          (r.extractionError ? ` ERROR: ${r.extractionError}` : "")
      );
    }
  }

  mkdirSync("evals", { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const file = `evals/${label}-${model}-${stamp}.json`;
  writeFileSync(file, JSON.stringify({ summary, results }, null, 2));
  console.log(`\nSaved to ${file}`);
}

main();