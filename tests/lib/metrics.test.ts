import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { createTestDb } from "../helpers/db";
import type { Db } from "@/db/client";
import { rooms, statusEvents, usageEvents } from "@/db/schema";
import { seed } from "@/db/seed";
import { computeMetrics, usageCsv } from "@/lib/metrics";
import { ist } from "./fixtures";

let db: Db;
let roomId: string;
beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
  [{ id: roomId }] = await db.select({ id: rooms.id }).from(rooms).where(eq(rooms.name, "Room 101"));
});

const use = (deviceId: string, createdAt: Date, type = "list_view", referrerId: string | null = null) =>
  db.insert(usageEvents).values({ deviceId, type, createdAt, referrerId });
const ci = (deviceId: string, roomsChecked: "0" | "1" | "2+" | null) =>
  db.insert(statusEvents).values({ roomId, kind: "check_in", startsAt: ist("10:00"), endsAt: ist("11:00"), groupSize: 2, roomsChecked, deviceId, createdAt: ist("10:00") });

describe("computeMetrics", () => {
  it("distinct and returning users across IST days", async () => {
    await use("a", ist("23:50"));
    await use("a", ist("00:10", "2026-12-15"));
    await use("b", ist("10:00"));
    await use("b", ist("18:00"));
    const m = await computeMetrics(db);
    expect(m.distinctUsers).toBe(2);
    expect(m.returningUsers).toBe(1);
  });

  it("search share ignores unanswered", async () => {
    await ci("a", "0");
    await ci("b", "2+");
    await ci("c", "1");
    await ci("d", null);
    const m = await computeMetrics(db);
    expect(m.answers).toBe(3);
    expect(m.searchShareFew).toBeCloseTo(2 / 3);
    expect((await computeMetrics(await createTestDb())).searchShareFew).toBeNull();
  });

  it("referral not counted for self-ref", async () => {
    await use("new1", ist("10:00"), "share_arrival", "a");
    await use("new2", ist("10:00"), "share_arrival", "a");
    await use("a", ist("10:00"), "share_arrival", "a");
    expect((await computeMetrics(db)).referrals).toBe(2);
  });
});

describe("usageCsv", () => {
  it("csv escapes commas and quotes", async () => {
    await db.insert(usageEvents).values({ deviceId: "a", type: "filter_change", meta: { floor: 'x, "y"' }, createdAt: ist("10:00") });
    await ci("a", "1");
    const csv = await usageCsv(db);
    const lines = csv.trim().split("\n");
    expect(lines[0]).toBe("created_at_ist,device_id,type,room_name,referrer_id,meta");
    expect(lines).toHaveLength(3);
    expect(csv).toContain('"{""floor"":""x, \\""y\\""""}"');
    expect(csv).toContain("2026-12-14 10:00:00,a,status:check_in,Room 101");
  });
});
