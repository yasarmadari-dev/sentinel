import { NextResponse, connection } from "next/server";
import { desc } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { parseTotalValue, riskLevel, riskScore } from "@/lib/risk";
import type { Issue, QueueRow } from "@/types/api";

const STATUS_ORDER: Record<string, number> = {
  needs_review: 0,
  new: 1,
  auto_resolved: 2,
  approved: 3,
  rejected: 4,
};

function parseIssues(text: string): Issue[] {
  try {
    const v = JSON.parse(text);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export async function GET() {
  await connection(); // always read fresh data, never a cached copy

  const shipments = db.select().from(schema.shipments).all();
  const decisions = db.select().from(schema.decisions).orderBy(desc(schema.decisions.id)).all();

  // Newest decision per shipment (the list is sorted newest first)
  const latest = new Map<string, (typeof decisions)[number]>();
  for (const d of decisions) if (!latest.has(d.shipmentId)) latest.set(d.shipmentId, d);

  const rows: QueueRow[] = shipments.map((s) => {
    const d = latest.get(s.id);
    const issueTypes = d ? parseIssues(d.issuesJson).map((i) => i.type) : [];
    const totalValue = parseTotalValue(s.invoiceText);
    const risk =
      d && d.action === "escalate"
        ? riskScore({ issueTypes, confidence: d.confidence, totalValue })
        : 0;

    return {
      id: s.id,
      customer: s.customer,
      status: s.status,
      action: d?.action ?? null,
      confidence: d?.confidence ?? null,
      issueTypes,
      totalValue,
      risk,
      level: riskLevel(risk),
      reasoning: d?.reasoning ?? null,
    };
  });

  rows.sort(
    (a, b) =>
      (STATUS_ORDER[a.status] ?? 9) - (STATUS_ORDER[b.status] ?? 9) ||
      b.risk - a.risk ||
      a.id.localeCompare(b.id)
  );

  return NextResponse.json(rows);
}