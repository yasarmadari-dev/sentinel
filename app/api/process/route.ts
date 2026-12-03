import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import { processShipment } from "@/lib/process";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const onlyId: string | undefined = typeof body?.id === "string" ? body.id : undefined;

  const ids = onlyId
    ? [onlyId]
    : db
        .select({ id: schema.shipments.id })
        .from(schema.shipments)
        .where(eq(schema.shipments.status, "new"))
        .all()
        .map((r) => r.id);

  let processed = 0;
  for (const id of ids) {
    await processShipment(id);
    processed++;
  }
  return NextResponse.json({ processed });
}