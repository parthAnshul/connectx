import type { RoomStatus } from "./status";
import { formatIst } from "./time";

function ago(from: Date, now: Date): string {
  const m = Math.max(0, Math.floor((now.getTime() - from.getTime()) / 60_000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  return `${Math.floor(m / 60)} h ago`;
}

/** The two lines a room card shows: what's going on, and how fresh that is. */
export function describeStatus(s: RoomStatus, now: Date): { headline: string; note: string } {
  const seats = `${s.seatsTaken} of ${s.seats} seats taken`;
  const exp = s.expected ? " (expected)" : "";
  const freeAt = s.freeAt ? ` · free at ${formatIst(s.freeAt)}` : "";
  let headline: string;
  switch (s.state) {
    case "unavailable":
      headline = `Unavailable${s.reason ? ` (${s.reason})` : ""}${exp}${s.freeAt ? ` · until ${formatIst(s.freeAt)}` : ""}`;
      break;
    case "full":
      headline = `Full${exp} · ${seats}${freeAt}`;
      break;
    case "occupied":
      headline = `Occupied${exp} · ${seats}${freeAt}`;
      break;
    case "unknown":
      headline = `Status unknown${exp}`;
      break;
    default:
      headline = s.probablyFreeSince
        ? `Probably free since ${formatIst(s.probablyFreeSince)} · ${seats}`
        : `Available${exp} · ${seats}`;
  }
  let note: string;
  if (!s.lastEventAt) note = "no updates yet";
  else if (s.freshness === "unknown" && s.state === "unknown") note = `last update ${ago(s.lastEventAt, now)}`;
  else note = `updated ${ago(s.lastEventAt, now)}${s.freshness === "stale" ? " · may be out of date" : ""}`;
  return { headline, note };
}
