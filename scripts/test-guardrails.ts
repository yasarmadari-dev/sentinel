import { applyGuardrails, type Proposed } from "../lib/guardrails";

const ok: Proposed = { action: "auto_resolve", confidence: 0.95, issues: [], reasoning: "All good" };

const tests: { name: string; proposed: Proposed; value: number; expect: string }[] = [
  { name: "clean, confident, small value passes", proposed: ok, value: 1000, expect: "auto_resolve" },
  {
    name: "auto_resolve with issues is escalated",
    proposed: { ...ok, issues: [{ type: "qty_mismatch", message: "x" }] },
    value: 1000,
    expect: "escalate",
  },
  { name: "low confidence is escalated", proposed: { ...ok, confidence: 0.5 }, value: 1000, expect: "escalate" },
  { name: "high value is escalated", proposed: ok, value: 60000, expect: "escalate" },
  { name: "unknown action is escalated", proposed: { ...ok, action: "delete_everything" }, value: 1000, expect: "escalate" },
  { name: "empty reasoning fails schema, escalated", proposed: { ...ok, reasoning: "" }, value: 1000, expect: "escalate" },
];

let failed = 0;
for (const t of tests) {
  const result = applyGuardrails(t.proposed, t.value);
  const pass = result.action === t.expect;
  if (!pass) failed++;
  console.log(`${pass ? "PASS" : "FAIL"}  ${t.name}  -> ${result.action} [${result.guardrailsTriggered.join(", ")}]`);
}
console.log(failed === 0 ? "\nAll guardrail tests passed." : `\n${failed} test(s) failed.`);
process.exit(failed === 0 ? 0 : 1);