import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb } from "../helpers/db";
import type { Db } from "@/db/client";
import { rooms, usageEvents } from "@/db/schema";
import { seed } from "@/db/seed";
import { doCheckIn, doCheckOut, doExtend, doReportEmpty, roomPageModel } from "@/lib/roomPage";
import { ist } from "../lib/fixtures";

const NOW = ist("15:00");
let db: Db;
let room: typeof rooms.$inferSelect;

beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
  [room] = await db.select().from(rooms).where(eq(rooms.name, "Room 102"));
});

const form = (over: Record<string, string> = {}) => ({
  roomId: room.id, code: room.checkinCode, duration: "60", groupSize: "3", roomsChecked: "1", ...over,
});

describe("room page", () => {
  it("check-in action without code is refused", async () => {
    const r = await doCheckIn(db, "dev-a", form({ code: "" }), NOW);
    expect(r).toEqual({ ok: false, error: "This QR code is out of date. Scan the one on the door." });
  });

  it("check-in action logs usage check_in with roomsChecked", async () => {
    expect((await doCheckIn(db, "dev-a", form(), NOW)).ok).toBe(true);
    const [u] = await db.select().from(usageEvents).where(eq(usageEvents.type, "check_in"));
    expect(u).toMatchObject({ deviceId: "dev-a", roomId: room.id, meta: { roomsChecked: "1", groupSize: 3 } });
  });

  it("until-time option sets that IST time", async () => {
    expect((await doCheckIn(db, "dev-a", form({ duration: "until", until: "16:45" }), NOW)).ok).toBe(true);
    const m = await roomPageModel(db, room.id, room.checkinCode, "dev-a", NOW);
    expect(m.kind === "room" && m.status.freeAt).toEqual(ist("16:45"));
  });

  it("retired room page", async () => {
    await db.update(rooms).set({ active: false }).where(eq(rooms.id, room.id));
    expect((await roomPageModel(db, room.id, room.checkinCode, "dev-a", NOW)).kind).toBe("notListed");
    expect((await roomPageModel(db, "nonsense", null, "dev-a", NOW)).kind).toBe("notListed");
  });

  it("door mode only with the right code", async () => {
    const withCode = await roomPageModel(db, room.id, room.checkinCode, "dev-a", NOW);
    const without = await roomPageModel(db, room.id, null, "dev-a", NOW);
    expect(withCode.kind === "room" && withCode.doorMode).toBe(true);
    expect(without.kind === "room" && without.doorMode).toBe(false);
  });

  it("leaving shows only for own device", async () => {
    await doCheckIn(db, "dev-a", form(), NOW);
    const a = await roomPageModel(db, room.id, room.checkinCode, "dev-a", NOW);
    const b = await roomPageModel(db, room.id, room.checkinCode, "dev-b", NOW);
    expect(a.kind === "room" && a.mine?.groupSize).toBe(3);
    expect(b.kind === "room" && b.mine).toBeNull();
    expect(b.kind === "room" && b.freeSeats).toBe(2);
  });

  it("alternatives listed when occupied", async () => {
    await doCheckIn(db, "dev-a", form({ groupSize: "5" }), NOW);
    const [other] = await db.select().from(rooms).where(eq(rooms.name, "Room 101"));
    await db.insert((await import("@/db/schema")).statusEvents).values({
      roomId: other.id, kind: "operator_set", statusSet: "available", startsAt: NOW, deviceId: "operator", createdAt: NOW,
    });
    const m = await roomPageModel(db, room.id, null, "dev-b", NOW);
    expect(m.kind === "room" && m.alternatives.map((v) => v.name)).toEqual(["Room 101"]);
  });

  it("check-out, extend and report empty log usage", async () => {
    await doCheckIn(db, "dev-a", form(), NOW);
    expect((await doExtend(db, "dev-a", { roomId: room.id, minutes: "30" }, NOW)).ok).toBe(true);
    expect((await doCheckOut(db, "dev-a", { roomId: room.id }, NOW)).ok).toBe(true);
    expect((await doReportEmpty(db, "dev-b", { roomId: room.id, code: room.checkinCode }, NOW)).ok).toBe(true);
    const types = (await db.select().from(usageEvents)).map((u) => u.type).sort();
    expect(types).toEqual(["check_in", "check_out", "extend", "report_empty"]);
  });
});
