import type { Db } from "@/db/client";
import { usageEvents } from "@/db/schema";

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
