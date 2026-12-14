import { describe, expect, it } from "vitest";
import { createTestDb } from "../helpers/db";
import { usageEvents } from "@/db/schema";
import { logUsage } from "@/lib/metrics";
import { recordClientUsage, referralId } from "@/lib/api";

describe("usage logging", () => {
  it("logUsage writes a row", async () => {
    const db = await createTestDb();
    await logUsage(db, { deviceId: "dev-a", type: "list_view", meta: { at: "now" } });
    const rows = await db.select().from(usageEvents);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ deviceId: "dev-a", type: "list_view", meta: { at: "now" } });
  });
  it("first visit through a share link logs share_arrival once", async () => {
    const db = await createTestDb();
    const ref = await referralId("dev-sharer");
    await recordClientUsage(db, "dev-new", { type: "list_view", ref });
    await recordClientUsage(db, "dev-new", { type: "list_view", ref });
    await recordClientUsage(db, "dev-sharer", { type: "list_view", ref });
    const rows = await db.select().from(usageEvents);
    const arrivals = rows.filter((r) => r.type === "share_arrival");
    expect(arrivals).toHaveLength(1);
    expect(arrivals[0]).toMatchObject({ deviceId: "dev-new", referrerId: ref });
  });
  it("rejects unknown client event types", async () => {
    const db = await createTestDb();
    expect(await recordClientUsage(db, "dev-a", { type: "check_in" })).toBe(false);
    expect(await db.select().from(usageEvents)).toHaveLength(0);
  });
});
