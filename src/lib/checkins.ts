import { eq, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { rooms, statusEvents } from "@/db/schema";
import { newCheckinCode } from "./codes";
import { loadEvents, viewOf, type Query } from "./rooms";
import { getSettings, type Settings } from "./settings";
import { closeAt, isOpen } from "./time";

export type ActionResult = { ok: true } | { ok: false; error: string };
type RoomsChecked = "0" | "1" | "2+";

const MS_MIN = 60_000;
// How far past `now` to look for events written by requests that won the lock first (clock skew between instances).
const LOCK_SKEW_MS = 5 * 60_000;
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

export const ERR = {
  notListed: "This room is no longer listed.",
  badCode: "This QR code is out of date. Scan the one on the door.",
  unavailable: "This room is unavailable right now.",
  already: "You're already checked in here.",
  full: "This room is full.",
  closed: "Campus is closed right now.",
  closingSoon: "Campus closes soon. Check-in isn't available now.",
  tooShort: "Pick an end time at least 15 minutes from now.",
  tooLong: "Check-ins can last at most 3 hours.",
  ended: "Your check-in has ended. Check in again.",
  groupSize: "Enter how many people are in your group.",
  reason: "Add a reason, like maintenance.",
} as const;

/** Validates and clamps a requested end time. */
function checkEnd(endsAt: Date, now: Date, s: Settings): Date | string {
  if (!isOpen(now, s)) return ERR.closed;
  const close = closeAt(now, s);
  const clamped = endsAt.getTime() > close.getTime() ? close : endsAt;
  const length = (clamped.getTime() - now.getTime()) / MS_MIN;
  if (length < s.minCheckinMin) return clamped === close ? ERR.closingSoon : ERR.tooShort;
  if (length > s.maxCheckinMin) return ERR.tooLong;
  return clamped;
}

/**
 * Locks the room row, then reads its status. `now` was taken before the lock, so a check-in
 * committed while we waited can carry a later timestamp: judge (and write) as of the latest of the two.
 */
async function lockedRoomStatus(tx: Query & Pick<Db, "execute">, roomId: string, now: Date, s: Settings) {
  await tx.execute(sql`select id from rooms where id = ${roomId} for update`);
  const [room] = await tx.select().from(rooms).where(eq(rooms.id, roomId));
  if (!room) return null;
  const events = await loadEvents(tx, [roomId], new Date(now.getTime() + LOCK_SKEW_MS));
  const latest = events.reduce((m, e) => Math.max(m, e.createdAt.getTime()), now.getTime());
  const asOf = new Date(latest);
  return { ...viewOf(room, events, asOf, asOf, s), asOf };
}

export async function checkIn(
  db: Db,
  input: { roomId: string; code: string; deviceId: string; groupSize: number; endsAt: Date; roomsChecked?: RoomsChecked },
  now: Date = new Date(),
): Promise<ActionResult & { checkinId?: string }> {
  const s = await getSettings(db);
  return db.transaction(async (tx) => {
    const v = await lockedRoomStatus(tx, input.roomId, now, s);
    if (!v || !v.room.active) return fail(ERR.notListed);
    if (input.code !== v.room.checkinCode) return fail(ERR.badCode);
    if (v.status.state === "unavailable") return fail(ERR.unavailable);
    if (v.status.activeCheckins.some((c) => c.deviceId === input.deviceId)) return fail(ERR.already);
    const free = v.room.seats - v.status.seatsTaken;
    if (free <= 0) return fail(ERR.full);
    if (!Number.isInteger(input.groupSize) || input.groupSize < 1) return fail(ERR.groupSize);
    if (input.groupSize > free) return fail(`Only ${free} ${free === 1 ? "seat" : "seats"} left.`);
    const end = checkEnd(input.endsAt, v.asOf, s);
    if (typeof end === "string") return fail(end);
    const [row] = await tx
      .insert(statusEvents)
      .values({
        roomId: input.roomId,
        kind: "check_in",
        startsAt: v.asOf,
        endsAt: end,
        groupSize: input.groupSize,
        roomsChecked: input.roomsChecked ?? null,
        deviceId: input.deviceId,
        createdAt: v.asOf,
      })
      .returning({ id: statusEvents.id });
    return { ok: true as const, checkinId: row.id };
  });
}

async function ownActive(db: Db, roomId: string, deviceId: string, now: Date) {
  const s = await getSettings(db);
  const [room] = await db.select().from(rooms).where(eq(rooms.id, roomId));
  if (!room) return { s, room: null, mine: [] };
  const v = viewOf(room, await loadEvents(db, [roomId], now), now, now, s);
  return { s, room, mine: v.status.activeCheckins.filter((c) => c.deviceId === deviceId) };
}

export async function checkOut(db: Db, input: { roomId: string; deviceId: string }, now: Date = new Date()): Promise<ActionResult> {
  const { mine } = await ownActive(db, input.roomId, input.deviceId, now);
  for (const c of mine) {
    await db.insert(statusEvents).values({
      roomId: input.roomId, kind: "check_out", startsAt: now, checkinId: c.id, deviceId: input.deviceId, createdAt: now,
    });
  }
  return { ok: true };
}

export async function extend(
  db: Db,
  input: { roomId: string; deviceId: string; endsAt: Date },
  now: Date = new Date(),
): Promise<ActionResult> {
  const { s, mine } = await ownActive(db, input.roomId, input.deviceId, now);
  if (!mine.length) return fail(ERR.ended);
  const end = checkEnd(input.endsAt, now, s);
  if (typeof end === "string") return fail(end);
  await db.insert(statusEvents).values({
    roomId: input.roomId, kind: "extend", startsAt: now, endsAt: end, checkinId: mine[0].id, deviceId: input.deviceId, createdAt: now,
  });
  return { ok: true };
}

export async function reportEmpty(
  db: Db,
  input: { roomId: string; code: string; deviceId: string },
  now: Date = new Date(),
): Promise<ActionResult> {
  const [room] = await db.select().from(rooms).where(eq(rooms.id, input.roomId));
  if (!room || !room.active) return fail(ERR.notListed);
  if (input.code !== room.checkinCode) return fail(ERR.badCode);
  await db.insert(statusEvents).values({
    roomId: input.roomId, kind: "report_empty", startsAt: now, deviceId: input.deviceId, createdAt: now,
  });
  return { ok: true };
}

export async function operatorSet(
  db: Db,
  input: { roomId: string; status: "available" | "occupied" | "unavailable"; endsAt?: Date; reason?: string },
  now: Date = new Date(),
): Promise<ActionResult> {
  const reason = input.reason?.trim() || null;
  if (input.status === "unavailable" && !reason) return fail(ERR.reason);
  if (input.endsAt && input.endsAt.getTime() <= now.getTime()) return fail("Pick an until-time in the future.");
  const [room] = await db.select().from(rooms).where(eq(rooms.id, input.roomId));
  if (!room) return fail(ERR.notListed);
  await db.insert(statusEvents).values({
    roomId: input.roomId,
    kind: "operator_set",
    statusSet: input.status,
    startsAt: now,
    endsAt: input.status === "available" ? null : input.endsAt ?? null,
    reason,
    deviceId: "operator",
    createdAt: now,
  });
  return { ok: true };
}

export async function regenerateCode(db: Db, roomId: string): Promise<string> {
  const code = newCheckinCode();
  await db.update(rooms).set({ checkinCode: code }).where(eq(rooms.id, roomId));
  return code;
}
