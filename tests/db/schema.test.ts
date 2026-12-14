import { describe, expect, it } from "vitest";
import { createTestDb } from "../helpers/db";
import { rooms } from "@/db/schema";
import { seed } from "@/db/seed";
import { DEFAULT_SETTINGS, getSettings } from "@/lib/settings";

describe("schema and seed", () => {
  it("seed inserts 5 rooms and default settings", async () => {
    const db = await createTestDb();
    await seed(db);
    const all = await db.select().from(rooms);
    expect(all).toHaveLength(5);
    for (const r of all) expect(r.checkinCode).toMatch(/^[A-Z2-7]{8}$/);
    expect(await getSettings(db)).toEqual(DEFAULT_SETTINGS);
  });
});
