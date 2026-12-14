import type { Db } from "./client";
import { rooms, settings } from "./schema";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { newCheckinCode } from "@/lib/codes";

const SAMPLE_ROOMS = [
  { name: "Room 101", seats: 6, floor: "1st floor" },
  { name: "Room 102", seats: 5, floor: "1st floor" },
  { name: "Pod A", seats: 2, floor: "2nd floor" },
  { name: "Pod B", seats: 2, floor: "2nd floor" },
  { name: "Room 201", seats: 8, floor: "2nd floor" },
];

export async function seed(db: Db): Promise<void> {
  await db.insert(settings).values({ id: 1, ...DEFAULT_SETTINGS }).onConflictDoNothing();
  const existing = await db.select({ id: rooms.id }).from(rooms).limit(1);
  if (existing.length) return;
  await db.insert(rooms).values(SAMPLE_ROOMS.map((r) => ({ ...r, checkinCode: newCheckinCode() })));
}
