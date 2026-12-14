import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/db/client";
import { recordClientUsage } from "@/lib/api";

export async function POST(req: NextRequest) {
  const deviceId = req.cookies.get("cx_did")?.value;
  if (deviceId) {
    const body = await req.json().catch(() => ({}));
    await recordClientUsage(getDb(), deviceId, body ?? {});
  }
  return new NextResponse(null, { status: 204 });
}
