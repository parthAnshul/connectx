import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db/client";
import { roomsPayload } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const payload = await roomsPayload(getDb(), req.nextUrl.searchParams.get("at"));
  return NextResponse.json(payload, { headers: { "Cache-Control": "no-store" } });
}
