CREATE TYPE "public"."event_kind" AS ENUM('check_in', 'check_out', 'extend', 'report_empty', 'operator_set');--> statement-breakpoint
CREATE TYPE "public"."rooms_checked" AS ENUM('0', '1', '2+');--> statement-breakpoint
CREATE TYPE "public"."status_set" AS ENUM('occupied', 'available', 'unavailable');--> statement-breakpoint
CREATE TABLE "rooms" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"seats" integer NOT NULL,
	"floor" text DEFAULT '' NOT NULL,
	"location_note" text,
	"amenities" text[] DEFAULT '{}'::text[] NOT NULL,
	"checkin_code" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"campus_name" text NOT NULL,
	"open_time" text NOT NULL,
	"close_time" text NOT NULL,
	"fresh_min" integer NOT NULL,
	"stale_min" integer NOT NULL,
	"min_checkin_min" integer NOT NULL,
	"max_checkin_min" integer NOT NULL,
	"window_min" integer NOT NULL,
	"max_alternatives" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "status_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_id" uuid NOT NULL,
	"kind" "event_kind" NOT NULL,
	"status_set" "status_set",
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone,
	"group_size" integer,
	"rooms_checked" "rooms_checked",
	"reason" text,
	"checkin_id" uuid,
	"device_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "usage_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"device_id" text NOT NULL,
	"type" text NOT NULL,
	"room_id" uuid,
	"referrer_id" text,
	"meta" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "status_events" ADD CONSTRAINT "status_events_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE no action ON UPDATE no action;