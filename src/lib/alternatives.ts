import type { Room } from "@/db/schema";
import type { RoomStatus } from "./status";

export type RoomView = { room: Room; status: RoomStatus };

/** Rooms a group could use instead: enough free seats, same floor first, then the snuggest fit. */
export function pickAlternatives(
  all: RoomView[],
  opts: { excludeRoomId?: string; needSeats: number; floor?: string; max: number },
): RoomView[] {
  const spare = (v: RoomView) => v.room.seats - v.status.seatsTaken;
  return all
    .filter(
      (v) =>
        v.room.active &&
        v.room.id !== opts.excludeRoomId &&
        (v.status.state === "available" || v.status.state === "occupied") &&
        spare(v) >= opts.needSeats,
    )
    .sort(
      (a, b) =>
        Number(b.room.floor === opts.floor) - Number(a.room.floor === opts.floor) ||
        spare(a) - spare(b) ||
        a.room.name.localeCompare(b.room.name),
    )
    .slice(0, opts.max);
}
