import type { Db } from "@/db/client";
import { pickAlternatives } from "./alternatives";
import { checkIn, checkOut, extend, reportEmpty, ERR, type ActionResult } from "./checkins";
import { describeStatus } from "./display";
import { logUsage } from "./metrics";
import { getRoomView, listRoomsWithStatus } from "./rooms";
import { getSettings } from "./settings";
import type { ActiveCheckin, RoomStatus } from "./status";

export type AltCard = { id: string; name: string; floor: string; seats: number; state: string; headline: string };

export type RoomPageModel =
  | { kind: "notListed" }
  | {
      kind: "room";
      room: { id: string; name: string; seats: number; floor: string; locationNote: string | null; amenities: string[] };
      status: RoomStatus;
      headline: string;
      note: string;
      doorMode: boolean;
      badCode: boolean;
      code: string | null;
      mine: ActiveCheckin | null;
      freeSeats: number;
      canCheckIn: boolean;
      alternatives: AltCard[];
    };

export async function roomPageModel(
  db: Db,
  roomId: string,
  code: string | null,
  deviceId: string | null,
  now: Date = new Date(),
): Promise<RoomPageModel> {
  const v = await getRoomView(db, roomId, now, now);
  if (!v || !v.room.active) return { kind: "notListed" };
  const { room, status } = v;
  const doorMode = !!code && code === room.checkinCode;
  const mine = (deviceId && status.activeCheckins.find((c) => c.deviceId === deviceId)) || null;
  const freeSeats = status.state === "unavailable" ? 0 : room.seats - status.seatsTaken;
  let alternatives: AltCard[] = [];
  if (status.state === "occupied" || status.state === "full" || status.state === "unavailable") {
    const s = await getSettings(db);
    const all = await listRoomsWithStatus(db, now, now);
    alternatives = pickAlternatives(all, { excludeRoomId: room.id, needSeats: 1, floor: room.floor, max: s.maxAlternatives }).map(
      (a) => ({
        id: a.room.id,
        name: a.room.name,
        floor: a.room.floor,
        seats: a.room.seats,
        state: a.status.state,
        headline: describeStatus(a.status, now).headline,
      }),
    );
  }
  const d = describeStatus(status, now);
  return {
    kind: "room",
    room: { id: room.id, name: room.name, seats: room.seats, floor: room.floor, locationNote: room.locationNote, amenities: room.amenities },
    status,
    headline: d.headline,
    note: d.note,
    doorMode,
    badCode: !!code && !doorMode,
    code: doorMode ? code : null,
    mine,
    freeSeats,
    canCheckIn: doorMode && !mine && freeSeats > 0,
    alternatives,
  };
}

type Form = Record<string, string | undefined>;
const IST_OFFSET_MS = 330 * 60_000;

/** "30" | "60" | "120" minutes from now, or "until" + HH:mm today in IST. */
export function parseEnd(f: Form, now: Date): Date | null {
  if (f.duration === "until") {
    const m = /^(\d{1,2}):(\d{2})$/.exec(f.until ?? "");
    if (!m) return null;
    const istNow = new Date(now.getTime() + IST_OFFSET_MS);
    const istMidnight = Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth(), istNow.getUTCDate());
    return new Date(istMidnight - IST_OFFSET_MS + (Number(m[1]) * 60 + Number(m[2])) * 60_000);
  }
  const mins = Number(f.duration);
  return Number.isFinite(mins) && mins > 0 ? new Date(now.getTime() + mins * 60_000) : null;
}

export async function doCheckIn(db: Db, deviceId: string, f: Form, now: Date = new Date()): Promise<ActionResult> {
  const endsAt = parseEnd(f, now);
  if (!endsAt) return { ok: false, error: "Pick how long you'll use the room." };
  const groupSize = Number(f.groupSize);
  const roomsChecked = f.roomsChecked === "0" || f.roomsChecked === "1" || f.roomsChecked === "2+" ? f.roomsChecked : undefined;
  const r = await checkIn(db, { roomId: f.roomId ?? "", code: f.code ?? "", deviceId, groupSize, endsAt, roomsChecked }, now);
  if (r.ok) await logUsage(db, { deviceId, type: "check_in", roomId: f.roomId, meta: { groupSize, roomsChecked: roomsChecked ?? null } });
  return r.ok ? { ok: true } : r;
}

export async function doCheckOut(db: Db, deviceId: string, f: Form, now: Date = new Date()): Promise<ActionResult> {
  const r = await checkOut(db, { roomId: f.roomId ?? "", deviceId }, now);
  if (r.ok) await logUsage(db, { deviceId, type: "check_out", roomId: f.roomId });
  return r;
}

export async function doExtend(db: Db, deviceId: string, f: Form, now: Date = new Date()): Promise<ActionResult> {
  const m = await roomPageModel(db, f.roomId ?? "", null, deviceId, now);
  if (m.kind !== "room") return { ok: false, error: ERR.notListed };
  if (!m.mine) return { ok: false, error: ERR.ended };
  const add = Number(f.minutes);
  if (!Number.isFinite(add) || add <= 0) return { ok: false, error: "Pick how much longer." };
  const r = await extend(db, { roomId: m.room.id, deviceId, endsAt: new Date(m.mine.endsAt.getTime() + add * 60_000) }, now);
  if (r.ok) await logUsage(db, { deviceId, type: "extend", roomId: m.room.id, meta: { minutes: add } });
  return r;
}

export async function doReportEmpty(db: Db, deviceId: string, f: Form, now: Date = new Date()): Promise<ActionResult> {
  const r = await reportEmpty(db, { roomId: f.roomId ?? "", code: f.code ?? "", deviceId }, now);
  if (r.ok) await logUsage(db, { deviceId, type: "report_empty", roomId: f.roomId });
  return r;
}
