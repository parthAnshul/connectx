import type { Room, StatusEvent } from "@/db/schema";

export const ist = (hhmm: string, day = "2026-12-14") => new Date(`${day}T${hhmm}:00+05:30`);
export const NOW = ist("15:00");
export const min = (d: Date, m: number) => new Date(d.getTime() + m * 60_000);

export function room(over: Partial<Room> = {}): Room {
  return {
    id: over.id ?? "room-1",
    name: "Room 102",
    seats: 5,
    floor: "1st floor",
    locationNote: null,
    amenities: [],
    checkinCode: "ABCDEFGH",
    active: true,
    createdAt: ist("08:00"),
    ...over,
  };
}

let n = 0;
export function ev(over: Partial<StatusEvent> & Pick<StatusEvent, "kind">): StatusEvent {
  n += 1;
  const createdAt = over.createdAt ?? over.startsAt ?? NOW;
  return {
    id: over.id ?? `ev-${n}`,
    roomId: "room-1",
    statusSet: null,
    startsAt: createdAt,
    endsAt: null,
    groupSize: null,
    roomsChecked: null,
    reason: null,
    checkinId: null,
    deviceId: "dev-a",
    createdAt,
    ...over,
  };
}

export function checkIn(id: string, startsAt: Date, endsAt: Date, groupSize: number, deviceId = "dev-a") {
  return ev({ id, kind: "check_in", startsAt, endsAt, groupSize, deviceId, createdAt: startsAt });
}
