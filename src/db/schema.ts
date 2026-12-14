import { sql } from "drizzle-orm";
import {
  boolean,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export const eventKind = pgEnum("event_kind", [
  "check_in",
  "check_out",
  "extend",
  "report_empty",
  "operator_set",
]);
export const statusSet = pgEnum("status_set", ["occupied", "available", "unavailable"]);
export const roomsChecked = pgEnum("rooms_checked", ["0", "1", "2+"]);

export const rooms = pgTable("rooms", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  seats: integer("seats").notNull(),
  floor: text("floor").notNull().default(""),
  locationNote: text("location_note"),
  amenities: text("amenities").array().notNull().default(sql`'{}'::text[]`),
  checkinCode: text("checkin_code").notNull(),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const statusEvents = pgTable("status_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  roomId: uuid("room_id")
    .notNull()
    .references(() => rooms.id),
  kind: eventKind("kind").notNull(),
  statusSet: statusSet("status_set"),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }),
  groupSize: integer("group_size"),
  roomsChecked: roomsChecked("rooms_checked"),
  reason: text("reason"),
  checkinId: uuid("checkin_id"),
  deviceId: text("device_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const usageEvents = pgTable("usage_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  deviceId: text("device_id").notNull(),
  type: text("type").notNull(),
  roomId: uuid("room_id"),
  referrerId: text("referrer_id"),
  meta: jsonb("meta"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const settings = pgTable("settings", {
  id: integer("id").primaryKey().default(1),
  campusName: text("campus_name").notNull(),
  openTime: text("open_time").notNull(),
  closeTime: text("close_time").notNull(),
  freshMin: integer("fresh_min").notNull(),
  staleMin: integer("stale_min").notNull(),
  minCheckinMin: integer("min_checkin_min").notNull(),
  maxCheckinMin: integer("max_checkin_min").notNull(),
  windowMin: integer("window_min").notNull(),
  maxAlternatives: integer("max_alternatives").notNull(),
});

export type Room = typeof rooms.$inferSelect;
export type StatusEvent = typeof statusEvents.$inferSelect;
export type UsageEvent = typeof usageEvents.$inferSelect;
