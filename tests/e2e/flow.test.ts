import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb } from "../helpers/db";
import { rooms } from "@/db/schema";
import { seed } from "@/db/seed";
import { operatorSet } from "@/lib/checkins";
import { computeMetrics } from "@/lib/metrics";
import { doCheckIn } from "@/lib/roomPage";
import { listRoomsWithStatus } from "@/lib/rooms";
import { ist } from "../lib/fixtures";

const NOW = ist("15:00");

describe("pilot flow", () => {
  it("full flow", async () => {
    const db = await createTestDb();
    await seed(db);
    const [room] = await db.select().from(rooms).where(eq(rooms.name, "Room 102"));
    const status = async () => (await listRoomsWithStatus(db, NOW, NOW)).find((v) => v.room.id === room.id)!.status;
    const form = (groupSize: string) => ({ roomId: room.id, code: room.checkinCode, duration: "60", groupSize });

    expect((await doCheckIn(db, "dev-a", form("3"), NOW)).ok).toBe(true);
    expect(await status()).toMatchObject({ state: "occupied", seatsTaken: 3 });

    expect((await doCheckIn(db, "dev-b", form("2"), NOW)).ok).toBe(true);
    expect(await status()).toMatchObject({ state: "full", seatsTaken: 5 });

    const later = new Date(NOW.getTime() + 60_000);
    expect((await operatorSet(db, { roomId: room.id, status: "available" }, later)).ok).toBe(true);
    const after = (await listRoomsWithStatus(db, later, later)).find((v) => v.room.id === room.id)!.status;
    expect(after).toMatchObject({ state: "available", seatsTaken: 0 });

    expect((await computeMetrics(db)).distinctUsers).toBe(2);
  });
});
