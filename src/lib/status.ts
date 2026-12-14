import type { Room, StatusEvent } from "@/db/schema";
import type { Settings } from "./settings";

export type RoomState = "available" | "occupied" | "full" | "unavailable" | "unknown";
export type Freshness = "fresh" | "stale" | "unknown";
export type ActiveCheckin = { id: string; deviceId: string; endsAt: Date; groupSize: number };

export type RoomStatus = {
  state: RoomState;
  seatsTaken: number;
  seats: number;
  freeAt: Date | null;
  probablyFreeSince: Date | null;
  reason: string | null;
  lastEventAt: Date | null;
  freshness: Freshness;
  expected: boolean;
  activeCheckins: ActiveCheckin[];
};

const t = (d: Date) => d.getTime();

/** Events that end every check-in created before them. */
function clears(e: StatusEvent): boolean {
  return e.kind === "report_empty" || (e.kind === "operator_set" && e.statusSet !== "occupied");
}

/**
 * Derives a room's status at `at` (now or a near-future slot) from its events.
 * Only events created at or before `now` count.
 */
export function deriveRoomStatus(
  room: Room,
  events: StatusEvent[],
  at: Date,
  now: Date,
  s: Settings,
): RoomStatus {
  const evs = events
    .filter((e) => e.roomId === room.id && t(e.createdAt) <= t(now))
    .sort((a, b) => t(a.createdAt) - t(b.createdAt));
  const expected = t(at) > t(now);
  const lastEventAt = evs.length ? evs[evs.length - 1].createdAt : null;
  const ageMin = lastEventAt ? (t(now) - t(lastEventAt)) / 60_000 : Infinity;
  const freshness: Freshness = ageMin <= s.freshMin ? "fresh" : ageMin <= s.staleMin ? "stale" : "unknown";

  const clearedAfter = (created: Date) => evs.some((e) => clears(e) && t(e.createdAt) > t(created));

  // Check-ins with their effective end (after extensions) and whether they were ended early.
  const checkins = evs
    .filter((e) => e.kind === "check_in" && e.endsAt)
    .map((c) => {
      const ext = evs.filter((e) => e.kind === "extend" && e.checkinId === c.id && e.endsAt);
      const end = ext.reduce((m, e) => (t(e.endsAt!) > t(m) ? e.endsAt! : m), c.endsAt!);
      const ended = evs.some((e) => e.kind === "check_out" && e.checkinId === c.id) || clearedAfter(c.createdAt);
      return { c, end, ended };
    });

  const active: ActiveCheckin[] = checkins
    .filter(({ c, end, ended }) => !ended && t(c.startsAt) <= t(at) && t(end) > t(at))
    .map(({ c, end }) => ({ id: c.id, deviceId: c.deviceId, endsAt: end, groupSize: c.groupSize ?? 1 }));

  const op = [...evs].reverse().find((e) => e.kind === "operator_set");
  const base = { seats: room.seats, lastEventAt, freshness, expected, activeCheckins: active };

  if (
    op?.statusSet === "unavailable" &&
    t(op.startsAt) <= t(at) &&
    (!op.endsAt || t(op.endsAt) > t(at))
  ) {
    return { ...base, state: "unavailable", seatsTaken: 0, freeAt: op.endsAt, probablyFreeSince: null, reason: op.reason, activeCheckins: [] };
  }

  const opOccupied =
    op?.statusSet === "occupied" &&
    !clearedAfter(op.createdAt) &&
    t(op.startsAt) <= t(at) &&
    (!op.endsAt || t(op.endsAt) > t(at));

  const ends = active.map((a) => a.endsAt);
  if (opOccupied && op!.endsAt) ends.push(op!.endsAt);
  const freeAt = ends.length ? ends.reduce((m, d) => (t(d) > t(m) ? d : m)) : null;
  const seatsTaken = opOccupied
    ? room.seats
    : Math.min(room.seats, active.reduce((sum, a) => sum + a.groupSize, 0));

  if (seatsTaken > 0) {
    return {
      ...base,
      state: seatsTaken >= room.seats ? "full" : "occupied",
      seatsTaken,
      freeAt,
      probablyFreeSince: null,
      reason: null,
    };
  }

  // A check-in that ran out with nobody checking out, and nothing has happened since.
  let probablyFreeSince: Date | null = null;
  const last = evs[evs.length - 1];
  if (!expected && last && (last.kind === "check_in" || last.kind === "extend")) {
    const id = last.kind === "check_in" ? last.id : last.checkinId;
    const ci = checkins.find((x) => x.c.id === id);
    if (ci && !ci.ended && t(ci.end) <= t(now)) probablyFreeSince = ci.end;
  }

  return {
    ...base,
    state: freshness === "unknown" ? "unknown" : "available",
    seatsTaken: 0,
    freeAt: null,
    probablyFreeSince,
    reason: null,
  };
}
