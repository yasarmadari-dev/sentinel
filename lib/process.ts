import { eq } from "drizzle-orm";
import { db, schema, logAudit } from "./db";
import { decideShipment } from "./agent";

export async function processShipment(id: string) {
  const row = db.select().from(schema.shipments).where(eq(schema.shipments.id, id)).get();
  if (!row) throw new Error(`Shipment ${id} not found. Run: npx tsx scripts/seed-db.ts`);

  const { decision, extraction } = await decideShipment({
    invoice: row.invoiceText,
    packingList: row.packingText,
    billOfLading: row.blText,
  });

  db.insert(schema.decisions)
    .values({
      shipmentId: id,
      action: decision.action,
      confidence: decision.confidence,
      issuesJson: JSON.stringify(decision.issues),
      reasoning: decision.reasoning,
      createdAt: new Date().toISOString(),
    })
    .run();

  db.update(schema.shipments)
    .set({ status: decision.action === "auto_resolve" ? "auto_resolved" : "needs_review" })
    .where(eq(schema.shipments.id, id))
    .run();

  logAudit(id, "agent", "decision_made", {
    action: decision.action,
    confidence: decision.confidence,
    issueCount: decision.issues.length,
    guardrailsTriggered: decision.guardrailsTriggered,
    extractionSource: extraction.source,
    extractionError: extraction.error ?? null,
    tokens: extraction.usage ?? null,
  });

  return decision;
}