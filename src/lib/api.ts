import { and, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { usageEvents } from "@/db/schema";
import { describeStatus } from "./display";
import { logUsage, type UsageType } from "./metrics";
import { listRoomsWithStatus } from "./rooms";
import { getSettings } from "./settings";
import { timeSlots } from "./time";

export type RoomCard = {
  id: string;
  name: string;
  seats: number;
  floor: string;
  locationNote: string | null;
  amenities: string[];
  state: string;
  seatsTaken: number;
  freeAt: string | null;
  headline: string;
  note: string;
  stale: boolean;
};

export type RoomsPayload = {
  campusName: string;
  now: string;
  at: string;
  expected: boolean;
  slots: string[];
  rooms: RoomCard[];
};

/** What the room list shows at `atParam` (ISO; must be one of the offered slots, else now). */
export async function roomsPayload(db: Db, atParam: string | null, now: Date = new Date()): Promise<RoomsPayload> {
  const s = await getSettings(db);
  const slots = timeSlots(now, s).map((d) => d.toISOString());
  const parsed = atParam ? new Date(atParam) : null;
  const at = parsed && !Number.isNaN(parsed.getTime()) && slots.includes(parsed.toISOString()) ? parsed : now;
  const views = await listRoomsWithStatus(db, at, now);
  return {
    campusName: s.campusName,
    now: now.toISOString(),
    at: at.toISOString(),
    expected: at.getTime() > now.getTime(),
    slots,
    rooms: views.map(({ room, status }) => {
      const d = describeStatus(status, now);
      return {
        id: room.id,
        name: room.name,
        seats: room.seats,
        floor: room.floor,
        locationNote: room.locationNote,
        amenities: room.amenities,
        state: status.state,
        seatsTaken: status.seatsTaken,
        freeAt: status.freeAt?.toISOString() ?? null,
        headline: d.headline,
        note: d.note,
        stale: status.freshness !== "fresh",
      };
    }),
  };
}

const CLIENT_TYPES: UsageType[] = ["list_view", "time_change", "filter_change", "alt_tap", "share_click"];

/** Usage events the browser reports. A first-ever visit carrying ?ref= also logs a share arrival. */
export async function recordClientUsage(
  db: Db,
  deviceId: string,
  body: { type?: unknown; roomId?: unknown; ref?: unknown; meta?: unknown },
): Promise<boolean> {
  const type = body.type as UsageType;
  if (!CLIENT_TYPES.includes(type)) return false;
  const ref =
    typeof body.ref === "string" && /^[0-9a-f]{16}$/.test(body.ref) && body.ref !== (await referralId(deviceId)) ? body.ref : null;
  if (ref) {
    const seen = await db.select({ id: usageEvents.id }).from(usageEvents).where(eq(usageEvents.deviceId, deviceId)).limit(1);
    const arrived = await db
      .select({ id: usageEvents.id })
      .from(usageEvents)
      .where(and(eq(usageEvents.deviceId, deviceId), eq(usageEvents.type, "share_arrival")))
      .limit(1);
    if (!seen.length && !arrived.length) await logUsage(db, { deviceId, type: "share_arrival", referrerId: ref });
  }
  const roomId = typeof body.roomId === "string" && /^[0-9a-f-]{36}$/i.test(body.roomId) ? body.roomId : undefined;
  const meta = body.meta && typeof body.meta === "object" ? (body.meta as object) : undefined;
  await logUsage(db, { deviceId, type, roomId, meta });
  return true;
}

/** Opaque id for share links, so a shared link never reveals the sharer's device id. */
export async function referralId(deviceId: string, secret: string = process.env.SESSION_SECRET || "connectx-ref"): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(`ref:${deviceId}`)));
  return Array.from(sig.slice(0, 8), (b) => b.toString(16).padStart(2, "0")).join("");
}
