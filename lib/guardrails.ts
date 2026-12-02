import { z } from "zod";

export const MIN_CONFIDENCE = 0.8; // below this, a human must look
export const MAX_AUTO_VALUE = 50000; // never auto-resolve above this value
export const ALLOWED_ACTIONS = ["auto_resolve", "escalate"] as const;

// The shape every decision must have
export const DecisionSchema = z.object({
  action: z.enum(ALLOWED_ACTIONS),
  confidence: z.number().min(0).max(1),
  issues: z.array(z.object({ type: z.string(), message: z.string() })),
  reasoning: z.string().min(1),
  guardrailsTriggered: z.array(z.string()),
});
export type Decision = z.infer<typeof DecisionSchema>;

// What the agent proposes. Treated as untrusted input, so action is a plain string.
export type Proposed = {
  action: string;
  confidence: number;
  issues: { type: string; message: string }[];
  reasoning: string;
};

// Guardrails can only make the system MORE cautious, never less.
export function applyGuardrails(proposed: Proposed, totalValue: number): Decision {
  const triggered: string[] = [];
  let action = proposed.action;

  if (!(ALLOWED_ACTIONS as readonly string[]).includes(action)) {
    triggered.push("action_not_allowed");
    action = "escalate";
  }

  if (action === "auto_resolve") {
    if (proposed.issues.length > 0) {
      triggered.push("issues_found");
      action = "escalate";
    }
    if (proposed.confidence < MIN_CONFIDENCE) {
      triggered.push("low_confidence");
      action = "escalate";
    }
    if (totalValue > MAX_AUTO_VALUE) {
      triggered.push("high_value");
      action = "escalate";
    }
  }

  const candidate = { ...proposed, action, guardrailsTriggered: triggered };
  const parsed = DecisionSchema.safeParse(candidate);
  if (parsed.success) return parsed.data;

  // Output was malformed: fail safe
  return {
    action: "escalate",
    confidence: 0,
    issues: [],
    reasoning: "Decision failed schema validation, escalated for safety.",
    guardrailsTriggered: [...triggered, "invalid_output"],
  };
}