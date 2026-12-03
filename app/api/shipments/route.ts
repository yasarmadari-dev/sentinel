import { NextResponse, connection } from "next/server";
import { db, schema } from "@/lib/db";

export async function GET() {
  await connection(); // never serve a cached copy
  const rows = db.select().from(schema.shipments).all();
  return NextResponse.json(rows);
}