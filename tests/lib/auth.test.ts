import { describe, expect, it } from "vitest";
import { checkPassword, signOperator, verifyOperator } from "@/lib/auth";

const SECRET = "test-secret";
const NOW = new Date("2026-12-14T10:00:00Z");

describe("operator auth", () => {
  it("accepts a fresh token", async () => {
    expect(await verifyOperator(await signOperator(SECRET, NOW), SECRET, NOW)).toBe(true);
  });
  it("verify rejects tampered token", async () => {
    const t = await signOperator(SECRET, NOW);
    const [exp, mac] = t.split(".");
    expect(await verifyOperator(`${Number(exp) + 999999}.${mac}`, SECRET, NOW)).toBe(false);
    expect(await verifyOperator(t, "other-secret", NOW)).toBe(false);
    expect(await verifyOperator("", SECRET, NOW)).toBe(false);
  });
  it("expires after 12 hours", async () => {
    const t = await signOperator(SECRET, NOW);
    expect(await verifyOperator(t, SECRET, new Date(NOW.getTime() + 13 * 3600_000))).toBe(false);
  });
  it("login with wrong password fails", () => {
    expect(checkPassword("nope", "right")).toBe(false);
    expect(checkPassword("right", "right")).toBe(true);
    expect(checkPassword("", "")).toBe(false);
  });
});
