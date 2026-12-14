import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb } from "../helpers/db";
import type { Db } from "@/db/client";
import { rooms, usageEvents } from "@/db/schema";
import { seed } from "@/db/seed";
import { checkIn } from "@/lib/checkins";
import { getRoomView } from "@/lib/rooms";
import { recordClientUsage, referralId } from "@/lib/api";
import { roomPageModel } from "@/lib/roomPage";
import { qrBaseUrl } from "@/lib/qr";
import { ist, min } from "./fixtures";

const NOW = ist("15:00");
let db: Db;
let room: typeof rooms.$inferSelect;
beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
  [room] = await db.select().from(rooms).where(eq(rooms.name, "Room 102"));
});
afterEach(() => vi.unstubAllEnvs());

describe("review fixes", () => {
  it("a later-starting check-in that commits first is still seen", async () => {
    const later = new Date(NOW.getTime() + 20);
    const ci = (deviceId: string, now: Date) =>
      checkIn(db, { roomId: room.id, code: room.checkinCode, deviceId, groupSize: 3, endsAt: min(NOW, 60) }, now);
    expect((await ci("dev-b", later)).ok).toBe(true);
    expect(await ci("dev-a", NOW)).toEqual({ ok: false, error: "Only 2 seats left." });
    expect(await ci("dev-b", NOW)).toEqual({ ok: false, error: "You're already checked in here." });
    expect((await getRoomView(db, room.id, min(NOW, 1), min(NOW, 1)))!.status.seatsTaken).toBe(3);
  });

  it("share link carries a referral id, not the device id", async () => {
    const ref = await referralId("dev-sharer");
    expect(ref).not.toContain("dev-sharer");
    expect(ref).toMatch(/^[0-9a-f]{16}$/);
    expect(await referralId("dev-sharer")).toBe(ref);
    await recordClientUsage(db, "dev-sharer", { type: "list_view", ref });
    await recordClientUsage(db, "dev-new", { type: "list_view", ref });
    const arrivals = (await db.select().from(usageEvents)).filter((u) => u.type === "share_arrival");
    expect(arrivals.map((a) => a.deviceId)).toEqual(["dev-new"]);
  });

  it("getDb refuses to fall back to a local database in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DATABASE_URL", "");
    vi.resetModules();
    const { getDb } = await import("@/db/client");
    expect(() => getDb()).toThrow(/DATABASE_URL/);
  });

  it("QR base url falls back to the request host", () => {
    expect(qrBaseUrl("https://cx.example.com/", "ignored", "https")).toBe("https://cx.example.com");
    expect(qrBaseUrl(undefined, "connectx.vercel.app", "https")).toBe("https://connectx.vercel.app");
    expect(qrBaseUrl("", null, null)).toBe("http://localhost:3000");
  });

  it("an old QR code tells the student why they can't check in", async () => {
    const m = await roomPageModel(db, room.id, "OLDCODE1", "dev-a", NOW);
    expect(m.kind === "room" && m.badCode).toBe(true);
    const ok = await roomPageModel(db, room.id, room.checkinCode, "dev-a", NOW);
    expect(ok.kind === "room" && ok.badCode).toBe(false);
  });
});
