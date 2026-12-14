import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb } from "../helpers/db";
import type { Db } from "@/db/client";
import { rooms } from "@/db/schema";
import { seed } from "@/db/seed";
import { retireRoom, saveRoom, setStatusFromForm } from "@/lib/operator";
import { regenerateCode } from "@/lib/checkins";
import { getRoomView } from "@/lib/rooms";
import { ist } from "../lib/fixtures";

const NOW = ist("15:00");
let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
});

describe("operator actions", () => {
  it("saveRoom validates seats 1–50", async () => {
    expect(await saveRoom(db, { name: "Room X", seats: "0", floor: "1st floor" })).toEqual({ ok: false, error: "Seats must be a whole number from 1 to 50." });
    expect(await saveRoom(db, { name: "Room X", seats: "51", floor: "" })).toMatchObject({ ok: false });
    expect(await saveRoom(db, { name: "", seats: "4", floor: "" })).toEqual({ ok: false, error: "Give the room a name." });
  });

  it("saveRoom creates and edits with amenities", async () => {
    const r = await saveRoom(db, { name: "Room X", seats: "4", floor: "3rd floor", amenities: "Whiteboard, TV ,", locationNote: "Next to library" });
    expect(r.ok).toBe(true);
    const [x] = await db.select().from(rooms).where(eq(rooms.name, "Room X"));
    expect(x.amenities).toEqual(["Whiteboard", "TV"]);
    expect(x.checkinCode).toMatch(/^[A-Z2-7]{8}$/);
    await saveRoom(db, { id: x.id, name: "Room X2", seats: "6", floor: "3rd floor" });
    const [y] = await db.select().from(rooms).where(eq(rooms.id, x.id));
    expect(y).toMatchObject({ name: "Room X2", seats: 6, checkinCode: x.checkinCode });
  });

  it("setStatus unavailable requires reason", async () => {
    const [r] = await db.select().from(rooms).limit(1);
    expect(await setStatusFromForm(db, { roomId: r.id, status: "unavailable" }, NOW)).toEqual({ ok: false, error: "Add a reason, like maintenance." });
    expect((await setStatusFromForm(db, { roomId: r.id, status: "unavailable", reason: "maintenance", until: "17:00" }, NOW)).ok).toBe(true);
    const v = await getRoomView(db, r.id, NOW, NOW);
    expect(v!.status.state).toBe("unavailable");
    expect(v!.status.freeAt).toEqual(ist("17:00"));
  });

  it("regenerate changes code", async () => {
    const [r] = await db.select().from(rooms).limit(1);
    const code = await regenerateCode(db, r.id);
    const [after] = await db.select().from(rooms).where(eq(rooms.id, r.id));
    expect(after.checkinCode).toBe(code);
    expect(code).not.toBe(r.checkinCode);
  });

  it("retire hides a room", async () => {
    const [r] = await db.select().from(rooms).limit(1);
    await retireRoom(db, r.id);
    const [after] = await db.select().from(rooms).where(eq(rooms.id, r.id));
    expect(after.active).toBe(false);
  });
});
