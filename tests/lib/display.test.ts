import { describe, expect, it } from "vitest";
import { describeStatus } from "@/lib/display";
import type { RoomStatus } from "@/lib/status";
import { NOW, ist, min } from "./fixtures";

const st = (over: Partial<RoomStatus>): RoomStatus => ({
  state: "available", seatsTaken: 0, seats: 5, freeAt: null, probablyFreeSince: null, reason: null,
  lastEventAt: min(NOW, -3), freshness: "fresh", expected: false, activeCheckins: [], ...over,
});

describe("describeStatus", () => {
  it("occupied line", () => {
    const d = describeStatus(st({ state: "occupied", seatsTaken: 3, freeAt: ist("16:30"), lastEventAt: min(NOW, -12) }), NOW);
    expect(d.headline).toBe("Occupied · 3 of 5 seats taken · free at 4:30 PM");
    expect(d.note).toBe("updated 12 min ago");
  });
  it("available line", () => {
    expect(describeStatus(st({}), NOW).headline).toBe("Available · 0 of 5 seats taken");
  });
  it("full line", () => {
    expect(describeStatus(st({ state: "full", seatsTaken: 2, seats: 2, freeAt: ist("17:00") }), NOW).headline).toBe(
      "Full · 2 of 2 seats taken · free at 5:00 PM",
    );
  });
  it("unavailable with reason", () => {
    expect(describeStatus(st({ state: "unavailable", reason: "maintenance" }), NOW).headline).toBe("Unavailable (maintenance)");
  });
  it("unknown shows age", () => {
    const d = describeStatus(st({ state: "unknown", freshness: "unknown", lastEventAt: min(NOW, -125) }), NOW);
    expect(d.headline).toBe("Status unknown");
    expect(d.note).toBe("last update 2 h ago");
    expect(describeStatus(st({ state: "unknown", freshness: "unknown", lastEventAt: null }), NOW).note).toBe("no updates yet");
  });
  it("stale adds may be out of date", () => {
    expect(describeStatus(st({ freshness: "stale", lastEventAt: min(NOW, -45) }), NOW).note).toBe("updated 45 min ago · may be out of date");
  });
  it("probably free", () => {
    expect(describeStatus(st({ probablyFreeSince: ist("14:30"), freshness: "stale", lastEventAt: min(NOW, -60) }), NOW).headline).toBe(
      "Probably free since 2:30 PM · 0 of 5 seats taken",
    );
  });
  it("expected future", () => {
    expect(describeStatus(st({ expected: true }), NOW).headline).toBe("Available (expected) · 0 of 5 seats taken");
  });
});
