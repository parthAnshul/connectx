import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb } from "../helpers/db";
import { rooms } from "@/db/schema";
import { seed } from "@/db/seed";
import { listRoomsWithStatus } from "@/lib/rooms";
import { ist } from "./fixtures";

describe("listRoomsWithStatus", () => {
  it("listRoomsWithStatus excludes retired rooms", async () => {
    const db = await createTestDb();
    await seed(db);
    await db.update(rooms).set({ active: false }).where(eq(rooms.name, "Pod B"));
    const list = await listRoomsWithStatus(db, ist("15:00"), ist("15:00"));
    expect(list.map((v) => v.room.name)).toEqual(["Room 101", "Room 102", "Pod A", "Room 201"]);
    expect(list.every((v) => v.status.state === "unknown")).toBe(true);
  });
});
