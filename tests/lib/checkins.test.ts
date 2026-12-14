import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb } from "../helpers/db";
import type { Db } from "@/db/client";
import { rooms, statusEvents } from "@/db/schema";
import { seed } from "@/db/seed";
import { checkIn, checkOut, extend, operatorSet, regenerateCode, reportEmpty } from "@/lib/checkins";
import { getRoomView, listRoomsWithStatus } from "@/lib/rooms";
import { ist, min } from "./fixtures";

const NOW = ist("15:00");
let db: Db;
let room: typeof rooms.$inferSelect;

beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
  [room] = await db.select().from(rooms).where(eq(rooms.name, "Room 102")); // 5 seats
});

const base = () => ({ roomId: room.id, code: room.checkinCode, deviceId: "dev-a", groupSize: 3, endsAt: min(NOW, 60) });
const statusNow = async () => (await getRoomView(db, room.id, NOW, NOW))!.status;

describe("checkIn", () => {
  it("check-in makes room occupied with seats", async () => {
    const r = await checkIn(db, { ...base(), roomsChecked: "0" }, NOW);
    expect(r.ok).toBe(true);
    const s = await statusNow();
    expect(s.state).toBe("occupied");
    expect(s.seatsTaken).toBe(3);
    expect(s.freeAt).toEqual(min(NOW, 60));
  });

  it("rejects wrong code", async () => {
    const r = await checkIn(db, { ...base(), code: "WRONGXXX" }, NOW);
    expect(r).toEqual({ ok: false, error: "This QR code is out of date. Scan the one on the door." });
  });

  it("rejects old code after regenerate", async () => {
    const fresh = await regenerateCode(db, room.id);
    expect(fresh).not.toBe(room.checkinCode);
    expect((await checkIn(db, base(), NOW)).ok).toBe(false);
    expect((await checkIn(db, { ...base(), code: fresh }, NOW)).ok).toBe(true);
  });

  it("rejects check-in beyond free seats under concurrency", async () => {
    const results = await Promise.all([
      checkIn(db, { ...base(), deviceId: "dev-a" }, NOW),
      checkIn(db, { ...base(), deviceId: "dev-b" }, NOW),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toEqual({ ok: false, error: "Only 2 seats left." });
    expect((await statusNow()).seatsTaken).toBe(3);
  });

  it("refuses a full room", async () => {
    await checkIn(db, { ...base(), groupSize: 5 }, NOW);
    expect(await checkIn(db, { ...base(), deviceId: "dev-b", groupSize: 1 }, NOW)).toEqual({ ok: false, error: "This room is full." });
  });

  it("clamps end to campus close", async () => {
    const late = ist("22:30");
    const r = await checkIn(db, { ...base(), endsAt: min(late, 60) }, late);
    expect(r.ok).toBe(true);
    const [e] = await db.select().from(statusEvents).where(eq(statusEvents.kind, "check_in"));
    expect(e.endsAt).toEqual(ist("23:00"));
  });

  it("refuses when campus closes in under 15 min", async () => {
    const late = ist("22:50");
    expect(await checkIn(db, { ...base(), endsAt: min(late, 60) }, late)).toEqual({
      ok: false,
      error: "Campus closes soon. Check-in isn't available now.",
    });
  });

  it("rejects end under 15 min", async () => {
    const r = await checkIn(db, { ...base(), endsAt: min(NOW, 10) }, NOW);
    expect(r).toEqual({ ok: false, error: "Pick an end time at least 15 minutes from now." });
  });

  it("rejects a second check-in from the same device", async () => {
    await checkIn(db, { ...base(), groupSize: 1 }, NOW);
    expect(await checkIn(db, { ...base(), groupSize: 1 }, NOW)).toEqual({ ok: false, error: "You're already checked in here." });
  });

  it("operator unavailable blocks check-in", async () => {
    await operatorSet(db, { roomId: room.id, status: "unavailable", reason: "maintenance" }, min(NOW, -1));
    expect(await checkIn(db, base(), NOW)).toEqual({ ok: false, error: "This room is unavailable right now." });
  });
});

describe("checkOut, extend, reportEmpty", () => {
  it("check-out frees only own seats", async () => {
    await checkIn(db, { ...base(), groupSize: 3 }, NOW);
    await checkIn(db, { ...base(), deviceId: "dev-b", groupSize: 1 }, NOW);
    expect((await checkOut(db, { roomId: room.id, deviceId: "dev-a" }, min(NOW, 5))).ok).toBe(true);
    const s = (await getRoomView(db, room.id, min(NOW, 5), min(NOW, 5)))!.status;
    expect(s.seatsTaken).toBe(1);
  });

  it("extend moves the end time", async () => {
    await checkIn(db, base(), NOW);
    expect((await extend(db, { roomId: room.id, deviceId: "dev-a", endsAt: min(NOW, 120) }, min(NOW, 30))).ok).toBe(true);
    expect((await getRoomView(db, room.id, min(NOW, 30), min(NOW, 30)))!.status.freeAt).toEqual(min(NOW, 120));
  });

  it("extend after expiry is refused", async () => {
    await checkIn(db, { ...base(), endsAt: min(NOW, 20) }, NOW);
    const later = min(NOW, 30);
    expect(await extend(db, { roomId: room.id, deviceId: "dev-a", endsAt: min(later, 60) }, later)).toEqual({
      ok: false,
      error: "Your check-in has ended. Check in again.",
    });
    expect((await checkOut(db, { roomId: room.id, deviceId: "dev-a" }, later)).ok).toBe(true);
  });

  it("report empty clears all", async () => {
    await checkIn(db, base(), NOW);
    await checkIn(db, { ...base(), deviceId: "dev-b", groupSize: 2 }, NOW);
    expect((await reportEmpty(db, { roomId: room.id, code: room.checkinCode, deviceId: "dev-c" }, min(NOW, 1))).ok).toBe(true);
    const s = (await getRoomView(db, room.id, min(NOW, 1), min(NOW, 1)))!.status;
    expect(s.state).toBe("available");
  });

  it("operator unavailable needs a reason", async () => {
    expect(await operatorSet(db, { roomId: room.id, status: "unavailable" }, NOW)).toEqual({
      ok: false,
      error: "Add a reason, like maintenance.",
    });
  });
});
