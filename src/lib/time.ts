import { formatInTimeZone } from "date-fns-tz";
import type { Settings } from "./settings";

export const TZ = "Asia/Kolkata";
const IST_OFFSET_MIN = 330; // India has no daylight saving
const MS_MIN = 60_000;

export function formatIst(d: Date): string {
  return formatInTimeZone(d, TZ, "h:mm a");
}

export function istDayKey(d: Date): string {
  return formatInTimeZone(d, TZ, "yyyy-MM-dd");
}

function minutesOfDay(d: Date): number {
  const m = Math.floor(d.getTime() / MS_MIN) + IST_OFFSET_MIN;
  return ((m % 1440) + 1440) % 1440;
}

function parseHm(hm: string): number {
  const [h, m] = hm.split(":").map(Number);
  return h * 60 + m;
}

export function isOpen(at: Date, s: Settings): boolean {
  const m = minutesOfDay(at);
  return m >= parseHm(s.openTime) && m < parseHm(s.closeTime);
}

/** Campus closing time on the IST day containing `day`. */
export function closeAt(day: Date, s: Settings): Date {
  const startOfDay = day.getTime() - minutesOfDay(day) * MS_MIN - (day.getTime() % MS_MIN);
  return new Date(startOfDay + parseHm(s.closeTime) * MS_MIN);
}

/** Future 30-minute boundaries within the near-term window, inside campus hours. */
export function timeSlots(now: Date, s: Settings): Date[] {
  const step = 30 * MS_MIN;
  const end = now.getTime() + s.windowMin * MS_MIN;
  const slots: Date[] = [];
  for (let t = Math.floor(now.getTime() / step) * step + step; t <= end; t += step) {
    const d = new Date(t);
    if (isOpen(d, s)) slots.push(d);
  }
  return slots;
}
