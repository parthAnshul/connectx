import { beforeEach, describe, expect, it } from "vitest";
import { createTestDb } from "../helpers/db";
import type { Db } from "@/db/client";
import { seed } from "@/db/seed";
import { roomsPayload } from "@/lib/api";
import { ist, min } from "../lib/fixtures";

const NOW = ist("15:00");
let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
});

describe("roomsPayload", () => {
  it("returns rooms without checkin codes", async () => {
    const p = await roomsPayload(db, null, NOW);
    expect(p.rooms).toHaveLength(5);
    expect(p.campusName).toBe("Altera campus");
    expect(JSON.stringify(p)).not.toMatch(/checkinCode|deviceId|activeCheckins/);
  });
  it("bad at param falls back to now", async () => {
    const p = await roomsPayload(db, "not-a-date", NOW);
    expect(p.at).toBe(NOW.toISOString());
    expect(p.expected).toBe(false);
    const far = await roomsPayload(db, min(NOW, 600).toISOString(), NOW);
    expect(far.expected).toBe(false);
  });
  it("at in window sets expected true", async () => {
    const p = await roomsPayload(db, ist("16:00").toISOString(), NOW);
    expect(p.expected).toBe(true);
    expect(p.at).toBe(ist("16:00").toISOString());
    expect(p.slots).toContain(ist("16:00").toISOString());
  });
});
