import { describe, expect, it } from "vitest";
import { formatIst, istDayKey, isOpen, closeAt, timeSlots } from "@/lib/time";
import { DEFAULT_SETTINGS as S } from "@/lib/settings";

const ist = (hhmm: string, day = "2026-12-14") => new Date(`${day}T${hhmm}:00+05:30`);

describe("time helpers", () => {
  it("formatIst(2026-12-14T11:00Z) → 4:30 PM", () => {
    expect(formatIst(new Date("2026-12-14T11:00:00Z"))).toBe("4:30 PM");
  });
  it("istDayKey uses the IST calendar day", () => {
    expect(istDayKey(new Date("2026-12-14T19:00:00Z"))).toBe("2026-12-15");
  });
  it("timeSlots at 14:10 → 14:30…18:00 (8 slots)", () => {
    const slots = timeSlots(ist("14:10"), S);
    expect(slots).toHaveLength(8);
    expect(slots[0]).toEqual(ist("14:30"));
    expect(slots[7]).toEqual(ist("18:00"));
  });
  it("timeSlots near closing → [] at 22:40", () => {
    expect(timeSlots(ist("22:40"), S)).toEqual([]);
  });
  it("timeSlots at 06:00 starts 08:00", () => {
    const slots = timeSlots(ist("06:00"), S);
    expect(slots[0]).toEqual(ist("08:00"));
    expect(slots.at(-1)).toEqual(ist("10:00"));
  });
  it("isOpen and closeAt follow campus hours", () => {
    expect(isOpen(ist("07:59"), S)).toBe(false);
    expect(isOpen(ist("08:00"), S)).toBe(true);
    expect(isOpen(ist("23:00"), S)).toBe(false);
    expect(closeAt(ist("10:00"), S)).toEqual(ist("23:00"));
  });
});
