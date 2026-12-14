import { describe, expect, it } from "vitest";
import { deriveRoomStatus } from "@/lib/status";
import { DEFAULT_SETTINGS as S } from "@/lib/settings";
import { NOW, checkIn, ev, min, room } from "./fixtures";

const derive = (events: Parameters<typeof deriveRoomStatus>[1], at = NOW, r = room()) =>
  deriveRoomStatus(r, events, at, NOW, S);

describe("deriveRoomStatus", () => {
  it("no events → unknown, 0 of 5", () => {
    const s = derive([]);
    expect(s.state).toBe("unknown");
    expect(s.seatsTaken).toBe(0);
    expect(s.seats).toBe(5);
    expect(s.freshness).toBe("unknown");
  });

  it("one check-in of 3 → occupied, seatsTaken 3, freeAt = its end", () => {
    const s = derive([checkIn("c1", min(NOW, -10), min(NOW, 60), 3)]);
    expect(s.state).toBe("occupied");
    expect(s.seatsTaken).toBe(3);
    expect(s.freeAt).toEqual(min(NOW, 60));
    expect(s.activeCheckins).toEqual([{ id: "c1", deviceId: "dev-a", endsAt: min(NOW, 60), groupSize: 3 }]);
  });

  it("two check-ins 3+2 → full, freeAt = later end", () => {
    const s = derive([
      checkIn("c1", min(NOW, -10), min(NOW, 60), 3),
      checkIn("c2", min(NOW, -5), min(NOW, 90), 2, "dev-b"),
    ]);
    expect(s.state).toBe("full");
    expect(s.seatsTaken).toBe(5);
    expect(s.freeAt).toEqual(min(NOW, 90));
  });

  it("seats capped: operator occupied without size → full 5 of 5", () => {
    const s = derive([
      checkIn("c1", min(NOW, -10), min(NOW, 60), 3),
      ev({ kind: "operator_set", statusSet: "occupied", startsAt: min(NOW, -5), endsAt: min(NOW, 30), deviceId: "operator" }),
    ]);
    expect(s.state).toBe("full");
    expect(s.seatsTaken).toBe(5);
    expect(s.freeAt).toEqual(min(NOW, 60));
  });

  it("check_out ends only that check-in", () => {
    const s = derive([
      checkIn("c1", min(NOW, -10), min(NOW, 60), 3),
      checkIn("c2", min(NOW, -9), min(NOW, 60), 1, "dev-b"),
      ev({ kind: "check_out", checkinId: "c1", startsAt: min(NOW, -2) }),
    ]);
    expect(s.state).toBe("occupied");
    expect(s.seatsTaken).toBe(1);
  });

  it("report_empty ends all earlier check-ins", () => {
    const s = derive([
      checkIn("c1", min(NOW, -10), min(NOW, 60), 3),
      checkIn("c2", min(NOW, -9), min(NOW, 60), 1, "dev-b"),
      ev({ kind: "report_empty", startsAt: min(NOW, -2), deviceId: "dev-c" }),
    ]);
    expect(s.state).toBe("available");
    expect(s.seatsTaken).toBe(0);
    expect(s.freshness).toBe("fresh");
  });

  it("extend moves freeAt", () => {
    const s = derive([
      checkIn("c1", min(NOW, -10), min(NOW, 30), 3),
      ev({ kind: "extend", checkinId: "c1", startsAt: min(NOW, -1), endsAt: min(NOW, 90) }),
    ]);
    expect(s.freeAt).toEqual(min(NOW, 90));
  });

  it("expired check-in → available, probablyFreeSince = end", () => {
    const s = derive([checkIn("c1", min(NOW, -60), min(NOW, -20), 3)]);
    expect(s.state).toBe("available");
    expect(s.probablyFreeSince).toEqual(min(NOW, -20));
    expect(s.seatsTaken).toBe(0);
  });

  it("unavailable with until passed → not unavailable", () => {
    const s = derive([
      ev({ kind: "operator_set", statusSet: "unavailable", reason: "maintenance", startsAt: min(NOW, -20), endsAt: min(NOW, -5), deviceId: "operator" }),
    ]);
    expect(s.state).toBe("available");
  });

  it("unavailable beats occupied", () => {
    const s = derive([
      checkIn("c1", min(NOW, -10), min(NOW, 60), 3),
      ev({ kind: "operator_set", statusSet: "unavailable", reason: "maintenance", startsAt: min(NOW, -5), deviceId: "operator" }),
    ]);
    expect(s.state).toBe("unavailable");
    expect(s.reason).toBe("maintenance");
  });

  it("operator available clears earlier check-ins", () => {
    const s = derive([
      checkIn("c1", min(NOW, -10), min(NOW, 60), 3),
      ev({ kind: "operator_set", statusSet: "available", startsAt: min(NOW, -5), deviceId: "operator" }),
    ]);
    expect(s.state).toBe("available");
    expect(s.seatsTaken).toBe(0);
  });

  it("freshness: 10 min fresh, 45 min stale, 3 h unknown", () => {
    const set = (ago: number) => [
      ev({ kind: "operator_set", statusSet: "available", startsAt: min(NOW, -ago), deviceId: "operator" }),
    ];
    expect(derive(set(10)).freshness).toBe("fresh");
    expect(derive(set(45)).freshness).toBe("stale");
    expect(derive(set(45)).state).toBe("available");
    expect(derive(set(180)).freshness).toBe("unknown");
    expect(derive(set(180)).state).toBe("unknown");
  });

  it("long check-in stays occupied even when its last event is old", () => {
    const s = derive([checkIn("c1", min(NOW, -150), min(NOW, 30), 2)]);
    expect(s.state).toBe("occupied");
    expect(s.freshness).toBe("unknown");
  });

  it("at = now+60min: check-in ending now+30 → available, expected true", () => {
    const s = derive([checkIn("c1", min(NOW, -10), min(NOW, 30), 3)], min(NOW, 60));
    expect(s.state).toBe("available");
    expect(s.expected).toBe(true);
    expect(s.probablyFreeSince).toBeNull();
  });
});
