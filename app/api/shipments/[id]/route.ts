import { NextResponse, connection } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  await connection(); // never serve a cached copy
  const { id } = await params;

  const shipment = db.select().from(schema.shipments).where(eq(schema.shipments.id, id)).get();
  if (!shipment) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const decisions = db
    .select()
    .from(schema.decisions)
    .where(eq(schema.decisions.shipmentId, id))
    .all();
  const audit = db
    .select()
    .from(schema.auditLog)
    .where(eq(schema.auditLog.shipmentId, id))
    .all();

  return NextResponse.json({ shipment, decisions, audit });
}