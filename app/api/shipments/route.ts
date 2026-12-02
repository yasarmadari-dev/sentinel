import { NextResponse } from "next/server";
import { db, schema } from "@/lib/db";

export async function GET() {
  const rows = db.select().from(schema.shipments).all();
  return NextResponse.json(rows);
}