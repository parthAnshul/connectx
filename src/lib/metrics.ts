import type { Db } from "@/db/client";
import { eq } from "drizzle-orm";
import { formatInTimeZone } from "date-fns-tz";
import { rooms, statusEvents, usageEvents } from "@/db/schema";
import { istDayKey, TZ } from "./time";

export type UsageType =
  | "list_view"
  | "time_change"
  | "filter_change"
  | "room_open"
  | "check_in"
  | "check_out"
  | "extend"
  | "report_empty"
  | "alt_tap"
  | "share_arrival"
  | "share_click";

export async function logUsage(
  db: Db,
  e: { deviceId: string; type: UsageType; roomId?: string; referrerId?: string; meta?: object },
): Promise<void> {
  await db.insert(usageEvents).values({
    deviceId: e.deviceId,
    type: e.type,
    roomId: e.roomId ?? null,
    referrerId: e.referrerId ?? null,
    meta: e.meta ?? null,
  });
}

export type PilotMetrics = {
  distinctUsers: number;
  returningUsers: number;
  searchShareFew: number | null;
  answers: number;
  referrals: number;
};

/** The Gate 1 success numbers the app can measure. */
export async function computeMetrics(db: Db): Promise<PilotMetrics> {
  const usage = await db
    .select({ deviceId: usageEvents.deviceId, type: usageEvents.type, referrerId: usageEvents.referrerId, createdAt: usageEvents.createdAt })
    .from(usageEvents);
  const days = new Map<string, Set<string>>();
  for (const u of usage) {
    if (u.deviceId === "operator") continue;
    if (!days.has(u.deviceId)) days.set(u.deviceId, new Set());
    days.get(u.deviceId)!.add(istDayKey(u.createdAt));
  }
  const checkins = await db
    .select({ roomsChecked: statusEvents.roomsChecked })
    .from(statusEvents)
    .where(eq(statusEvents.kind, "check_in"));
  const answered = checkins.filter((c) => c.roomsChecked !== null);
  const few = answered.filter((c) => c.roomsChecked === "0" || c.roomsChecked === "1").length;
  const referred = new Set(
    usage.filter((u) => u.type === "share_arrival" && u.referrerId && u.referrerId !== u.deviceId).map((u) => u.deviceId),
  );
  return {
    distinctUsers: days.size,
    returningUsers: [...days.values()].filter((d) => d.size >= 2).length,
    searchShareFew: answered.length ? few / answered.length : null,
    answers: answered.length,
    referrals: referred.size,
  };
}

function csvCell(v: unknown): string {
  const s = v === null || v === undefined ? "" : typeof v === "string" ? v : JSON.stringify(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Every usage and status event, oldest first, times in IST. */
export async function usageCsv(db: Db): Promise<string> {
  const names = new Map((await db.select({ id: rooms.id, name: rooms.name }).from(rooms)).map((r) => [r.id, r.name]));
  const usage = await db.select().from(usageEvents);
  const status = await db.select().from(statusEvents);
  const rows = [
    ...usage.map((u) => ({ at: u.createdAt, device: u.deviceId, type: u.type, room: u.roomId, ref: u.referrerId, meta: u.meta })),
    ...status.map((e) => ({
      at: e.createdAt,
      device: e.deviceId,
      type: `status:${e.kind}`,
      room: e.roomId,
      ref: null,
      meta: Object.fromEntries(
        Object.entries({
          statusSet: e.statusSet,
          endsAt: e.endsAt?.toISOString(),
          groupSize: e.groupSize,
          roomsChecked: e.roomsChecked,
          reason: e.reason,
        }).filter(([, v]) => v !== null && v !== undefined),
      ),
    })),
  ].sort((a, b) => a.at.getTime() - b.at.getTime());
  const lines = ["created_at_ist,device_id,type,room_name,referrer_id,meta"];
  for (const r of rows) {
    const meta = r.meta && Object.keys(r.meta as object).length ? r.meta : null;
    lines.push(
      [formatInTimeZone(r.at, TZ, "yyyy-MM-dd HH:mm:ss"), r.device, r.type, r.room ? names.get(r.room) ?? r.room : "", r.ref, meta]
        .map(csvCell)
        .join(","),
    );
  }
  return lines.join("\n") + "\n";
}
