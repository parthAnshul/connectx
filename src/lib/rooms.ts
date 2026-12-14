import { and, asc, eq, gt, inArray, or } from "drizzle-orm";
import type { Db } from "@/db/client";
import { rooms, statusEvents, type Room, type StatusEvent } from "@/db/schema";
import type { RoomView } from "./alternatives";
import { getSettings, type Settings } from "./settings";
import { deriveRoomStatus } from "./status";

export type Query = Pick<Db, "select">;

const LOOKBACK_MS = 24 * 60 * 60_000;

/** Events that can still affect status: the last 24 h, plus every operator setting (they can be open-ended). */
export async function loadEvents(q: Query, roomIds: string[], now: Date): Promise<StatusEvent[]> {
  if (!roomIds.length) return [];
  return q
    .select()
    .from(statusEvents)
    .where(
      and(
        inArray(statusEvents.roomId, roomIds),
        or(gt(statusEvents.createdAt, new Date(now.getTime() - LOOKBACK_MS)), eq(statusEvents.kind, "operator_set")),
      ),
    );
}

export function viewOf(room: Room, events: StatusEvent[], at: Date, now: Date, s: Settings): RoomView {
  return { room, status: deriveRoomStatus(room, events, at, now, s) };
}

export async function listRoomsWithStatus(db: Db, at: Date, now: Date = new Date()): Promise<RoomView[]> {
  const s = await getSettings(db);
  const list = await db.select().from(rooms).where(eq(rooms.active, true)).orderBy(asc(rooms.floor), asc(rooms.name));
  const events = await loadEvents(db, list.map((r) => r.id), now);
  return list.map((r) => viewOf(r, events, at, now, s));
}

/** One room, retired or not (the room page explains retired rooms). */
export async function getRoomView(db: Db, roomId: string, at: Date, now: Date = new Date()): Promise<RoomView | null> {
  if (!/^[0-9a-f-]{36}$/i.test(roomId)) return null;
  const [room] = await db.select().from(rooms).where(eq(rooms.id, roomId));
  if (!room) return null;
  const s = await getSettings(db);
  return viewOf(room, await loadEvents(db, [room.id], now), at, now, s);
}
