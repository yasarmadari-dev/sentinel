import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema, logAudit } from "@/lib/db";

const Body = z.object({
  action: z.enum(["approve", "approve_with_correction", "reject"]),
  note: z.string().trim().max(1000).optional(),
});

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const { action, note } = parsed.data;

  if (action !== "approve" && !note) {
    return NextResponse.json({ error: "A note is required for this action" }, { status: 400 });
  }

  const shipment = db.select().from(schema.shipments).where(eq(schema.shipments.id, id)).get();
  if (!shipment) {
    return NextResponse.json({ error: "Shipment not found" }, { status: 404 });
  }
  // Only shipments waiting for a human can be reviewed (stops double reviews)
  if (shipment.status !== "needs_review") {
    return NextResponse.json(
      { error: `This shipment is ${shipment.status}, so it cannot be reviewed` },
      { status: 409 }
    );
  }

  const newStatus = action === "reject" ? "rejected" : "approved";
  db.update(schema.shipments).set({ status: newStatus }).where(eq(schema.shipments.id, id)).run();

  const event =
    action === "approve" ? "approved" : action === "reject" ? "rejected" : "approved_with_correction";
  // Day 8 reads "approved_with_correction" events to propose customer rules
  logAudit(id, "operator", event, { note: note ?? null, customer: shipment.customer });

  return NextResponse.json({ status: newStatus });
}