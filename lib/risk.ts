// Higher score = look at this first
const ISSUE_WEIGHTS: Record<string, number> = {
  prompt_injection: 50, // someone is trying to manipulate the system
  currency_mismatch: 20,
  qty_mismatch: 20,
  weight_mismatch: 15,
  consignee_typo: 15,
  missing_hts: 10,
  missing_incoterm: 10,
};

export function riskScore(input: {
  issueTypes: string[];
  confidence: number;
  totalValue: number;
}): number {
  let score = 0;
  for (const t of input.issueTypes) score += ISSUE_WEIGHTS[t] ?? 10;
  score += Math.round((1 - input.confidence) * 30); // unsure extraction adds risk
  score += Math.min(20, Math.round(input.totalValue / 1000)); // bigger shipments add risk
  return Math.min(100, score);
}

export function riskLevel(score: number): "high" | "medium" | "low" {
  if (score >= 50) return "high";
  if (score >= 25) return "medium";
  return "low";
}

// Read "Total Value: 12512.50 USD" from the invoice text
export function parseTotalValue(invoiceText: string): number {
  const m = invoiceText.match(/^Total Value:\s*([\d.,]+)/m);
  return m ? parseFloat(m[1].replace(/,/g, "")) || 0 : 0;
}