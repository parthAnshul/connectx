import { eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { settings } from "@/db/schema";

export type Settings = {
  campusName: string;
  openTime: string; // "HH:mm" IST
  closeTime: string;
  freshMin: number;
  staleMin: number;
  minCheckinMin: number;
  maxCheckinMin: number;
  windowMin: number;
  maxAlternatives: number;
};

export const DEFAULT_SETTINGS: Settings = {
  campusName: "Altera campus",
  openTime: "08:00",
  closeTime: "23:00",
  freshMin: 30,
  staleMin: 120,
  minCheckinMin: 15,
  maxCheckinMin: 180,
  windowMin: 240,
  maxAlternatives: 3,
};

export async function getSettings(db: Db): Promise<Settings> {
  const [row] = await db.select().from(settings).where(eq(settings.id, 1));
  if (!row) return DEFAULT_SETTINGS;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id, ...rest } = row;
  return rest;
}
