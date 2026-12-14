import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { rooms } from "@/db/schema";
import { operatorSet, type ActionResult } from "./checkins";
import { newCheckinCode } from "./codes";
import { parseEnd } from "./roomPage";

type Form = Record<string, string | undefined>;

export async function saveRoom(db: Db, f: Form): Promise<ActionResult & { id?: string }> {
  const name = (f.name ?? "").trim();
  if (!name || name.length > 60) return { ok: false, error: "Give the room a name." };
  const seats = Number(f.seats);
  if (!Number.isInteger(seats) || seats < 1 || seats > 50) return { ok: false, error: "Seats must be a whole number from 1 to 50." };
  const values = {
    name,
    seats,
    floor: (f.floor ?? "").trim().slice(0, 40),
    locationNote: (f.locationNote ?? "").trim().slice(0, 120) || null,
    amenities: (f.amenities ?? "").split(",").map((a) => a.trim()).filter(Boolean).slice(0, 12),
  };
  if (f.id) {
    await db.update(rooms).set(values).where(eq(rooms.id, f.id));
    return { ok: true, id: f.id };
  }
  const [row] = await db.insert(rooms).values({ ...values, checkinCode: newCheckinCode() }).returning({ id: rooms.id });
  return { ok: true, id: row.id };
}

export async function retireRoom(db: Db, id: string): Promise<void> {
  await db.update(rooms).set({ active: false }).where(eq(rooms.id, id));
}

export async function restoreRoom(db: Db, id: string): Promise<void> {
  await db.update(rooms).set({ active: true }).where(eq(rooms.id, id));
}

export async function setStatusFromForm(db: Db, f: Form, now: Date = new Date()): Promise<ActionResult> {
  const status = f.status;
  if (status !== "available" && status !== "occupied" && status !== "unavailable") return { ok: false, error: "Pick a status." };
  const endsAt = f.until ? parseEnd({ duration: "until", until: f.until }, now) ?? undefined : undefined;
  return operatorSet(db, { roomId: f.roomId ?? "", status, endsAt, reason: f.reason }, now);
}

/** Every room, retired ones last, with live status, for the operator table. */
export async function operatorRooms(db: Db, now: Date = new Date()) {
  const { asc, desc } = await import("drizzle-orm");
  const { loadEvents, viewOf } = await import("./rooms");
  const { getSettings } = await import("./settings");
  const s = await getSettings(db);
  const all = await db.select().from(rooms).orderBy(desc(rooms.active), asc(rooms.floor), asc(rooms.name));
  const events = await loadEvents(db, all.map((r) => r.id), now);
  return all.map((r) => viewOf(r, events, now, now, s));
}
