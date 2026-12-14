import { describe, expect, it } from "vitest";
import { pickAlternatives, type RoomView } from "@/lib/alternatives";
import type { RoomState, RoomStatus } from "@/lib/status";
import { room } from "./fixtures";

function view(id: string, seats: number, state: RoomState, seatsTaken = 0, floor = "1st floor", active = true): RoomView {
  const status: RoomStatus = {
    state, seatsTaken, seats, freeAt: null, probablyFreeSince: null, reason: null,
    lastEventAt: null, freshness: "fresh", expected: false, activeCheckins: [],
  };
  return { room: room({ id, name: id, seats, floor, active }), status };
}

const ids = (v: RoomView[]) => v.map((x) => x.room.id);

describe("pickAlternatives", () => {
  it("excludes the room itself", () => {
    const all = [view("a", 4, "available"), view("b", 4, "available")];
    expect(ids(pickAlternatives(all, { excludeRoomId: "a", needSeats: 1, max: 3 }))).toEqual(["b"]);
  });
  it("excludes unavailable, unknown and full", () => {
    const all = [view("u", 4, "unavailable"), view("k", 4, "unknown"), view("f", 4, "full", 4), view("ok", 4, "available")];
    expect(ids(pickAlternatives(all, { needSeats: 1, max: 3 }))).toEqual(["ok"]);
  });
  it("partly occupied room with enough free seats qualifies", () => {
    const all = [view("p", 6, "occupied", 2), view("tight", 6, "occupied", 5)];
    expect(ids(pickAlternatives(all, { needSeats: 3, max: 3 }))).toEqual(["p"]);
  });
  it("same floor first then fewest spare seats", () => {
    const all = [
      view("big1", 8, "available", 0, "1st floor"),
      view("small2", 2, "available", 0, "2nd floor"),
      view("small1", 3, "available", 0, "1st floor"),
    ];
    expect(ids(pickAlternatives(all, { needSeats: 2, floor: "1st floor", max: 3 }))).toEqual(["small1", "big1", "small2"]);
  });
  it("caps at max 3", () => {
    const all = ["a", "b", "c", "d", "e"].map((id) => view(id, 4, "available"));
    expect(pickAlternatives(all, { needSeats: 1, max: 3 })).toHaveLength(3);
  });
  it("skips retired rooms", () => {
    expect(pickAlternatives([view("r", 4, "available", 0, "1st floor", false)], { needSeats: 1, max: 3 })).toEqual([]);
  });
});
