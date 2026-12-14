"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RoomCard, RoomsPayload } from "@/lib/api";

const POLL_MS = 30_000;

export function track(type: string, extra: Record<string, unknown> = {}) {
  fetch("/api/usage", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type, ...extra }),
    keepalive: true,
  }).catch(() => {});
}

const timeLabel = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" });

export function RoomCardView({ r, onClick }: { r: RoomCard; onClick?: () => void }) {
  return (
    <Link href={`/r/${r.id}`} className="card" onClick={onClick}>
      <div className="name">{r.name}</div>
      <div className="meta">
        {r.seats} seats{r.floor ? ` · ${r.floor}` : ""}
        {r.amenities.length ? ` · ${r.amenities.join(", ")}` : ""}
      </div>
      <div className="status">
        <span className={`dot ${r.state}`} aria-hidden />
        <span>{r.headline}</span>
      </div>
      <div className={`note${r.stale ? " stale" : ""}`}>{r.note}</div>
    </Link>
  );
}

export default function RoomList({ initial, deviceId }: { initial: RoomsPayload; deviceId: string | null }) {
  const [data, setData] = useState(initial);
  const [at, setAt] = useState<string>("now");
  const [minSeats, setMinSeats] = useState(1);
  const [floor, setFloor] = useState("");
  const [shared, setShared] = useState("");
  const atRef = useRef(at);
  atRef.current = at;

  const load = useCallback(async () => {
    const q = atRef.current === "now" ? "" : `?at=${encodeURIComponent(atRef.current)}`;
    const res = await fetch(`/api/rooms${q}`, { cache: "no-store" }).catch(() => null);
    if (res?.ok) setData(await res.json());
  }, []);

  useEffect(() => {
    const ref = new URLSearchParams(window.location.search).get("ref");
    track("list_view", ref ? { ref } : {});
    const id = setInterval(load, POLL_MS);
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", onFocus);
    };
  }, [load]);

  useEffect(() => {
    load();
  }, [at, load]);

  const floors = useMemo(() => [...new Set(data.rooms.map((r) => r.floor).filter(Boolean))], [data.rooms]);
  const usable = (r: RoomCard) => (r.state === "available" || r.state === "occupied") && r.seats - r.seatsTaken >= minSeats;
  const shown = data.rooms.filter((r) => r.seats >= minSeats && (!floor || r.floor === floor));
  const filtering = minSeats > 1 || floor !== "";
  const anyFree = !filtering || shown.some(usable);
  const alternatives = anyFree
    ? []
    : data.rooms
        .filter((r) => usable(r) && !shown.includes(r))
        .sort((a, b) => a.seats - a.seatsTaken - (b.seats - b.seatsTaken))
        .slice(0, 3);

  async function share() {
    const url = `${window.location.origin}/?ref=${encodeURIComponent(deviceId ?? "")}`;
    track("share_click");
    try {
      if (navigator.share) await navigator.share({ title: "ConnectX", text: "See which rooms are free right now", url });
      else {
        await navigator.clipboard.writeText(url);
        setShared("Link copied");
      }
    } catch {
      /* user cancelled */
    }
  }

  return (
    <>
      <div className="top">
        <h1>ConnectX · {data.campusName}</h1>
        <select
          aria-label="Time"
          value={at}
          onChange={(e) => {
            setAt(e.target.value);
            track("time_change", { meta: { at: e.target.value } });
          }}
        >
          <option value="now">Now</option>
          {data.slots.map((s) => (
            <option key={s} value={s}>
              {timeLabel(s)}
            </option>
          ))}
        </select>
      </div>
      <div className="filters">
        <select
          aria-label="Minimum seats"
          value={minSeats}
          onChange={(e) => {
            setMinSeats(Number(e.target.value));
            track("filter_change", { meta: { minSeats: Number(e.target.value) } });
          }}
        >
          {[1, 2, 3, 4, 5, 6, 8].map((n) => (
            <option key={n} value={n}>
              {n === 1 ? "Any size" : `${n}+ seats free`}
            </option>
          ))}
        </select>
        {floors.length > 1 && (
          <select
            aria-label="Floor"
            value={floor}
            onChange={(e) => {
              setFloor(e.target.value);
              track("filter_change", { meta: { floor: e.target.value } });
            }}
          >
            <option value="">All floors</option>
            {floors.map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        )}
        <button className="btn ghost" onClick={share}>
          Share
        </button>
        {shared && <span className="hint">{shared}</span>}
      </div>
      {data.expected && <p className="hint">Showing what we expect at {timeLabel(data.at)}, based on current check-ins.</p>}
      {shown.map((r) => (
        <RoomCardView key={r.id} r={r} />
      ))}
      {!anyFree && (
        <div className="panel">
          <strong>No room matches.</strong>
          {alternatives.length ? (
            <>
              <p className="hint">Try instead:</p>
              {alternatives.map((r) => (
                <RoomCardView key={r.id} r={r} onClick={() => track("alt_tap", { roomId: r.id })} />
              ))}
            </>
          ) : (
            <p className="hint">Nothing else is free with that many seats right now.</p>
          )}
        </div>
      )}
    </>
  );
}
