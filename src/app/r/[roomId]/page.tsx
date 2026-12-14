import Link from "next/link";
import { getDb } from "@/db/client";
import { getDeviceId } from "@/lib/device";
import { logUsage } from "@/lib/metrics";
import { roomPageModel } from "@/lib/roomPage";
import { ERR } from "@/lib/checkins";
import { formatIst } from "@/lib/time";
import { CheckInForm, MineControls, ReportEmpty } from "./CheckInForm";

export const dynamic = "force-dynamic";

export default async function RoomPage({
  params,
  searchParams,
}: {
  params: Promise<{ roomId: string }>;
  searchParams: Promise<{ c?: string }>;
}) {
  const { roomId } = await params;
  const { c } = await searchParams;
  const db = getDb();
  const deviceId = await getDeviceId();
  const m = await roomPageModel(db, roomId, c ?? null, deviceId);

  if (m.kind === "notListed") {
    return (
      <>
        <h1>This room is no longer listed.</h1>
        <p>
          <Link href="/">See all rooms</Link>
        </p>
      </>
    );
  }

  if (deviceId) await logUsage(db, { deviceId, type: "room_open", roomId: m.room.id, meta: { door: m.doorMode } });
  const busy = m.status.state === "occupied" || m.status.state === "full";

  return (
    <>
      <p>
        <Link href="/">← All rooms</Link>
      </p>
      <h1>{m.room.name}</h1>
      <div className="meta hint">
        {m.room.seats} seats{m.room.floor ? ` · ${m.room.floor}` : ""}
        {m.room.locationNote ? ` · ${m.room.locationNote}` : ""}
        {m.room.amenities.length ? ` · ${m.room.amenities.join(", ")}` : ""}
      </div>
      <div className="panel">
        <div className="status">
          <span className={`dot ${m.status.state}`} aria-hidden />
          <strong>{m.headline}</strong>
        </div>
        <div className={`note${m.status.freshness !== "fresh" ? " stale" : ""}`}>{m.note}</div>
      </div>

      {m.mine && (
        <MineControls roomId={m.room.id} groupSize={m.mine.groupSize} until={formatIst(m.mine.endsAt)} />
      )}

      {m.canCheckIn && <CheckInForm roomId={m.room.id} code={m.code!} freeSeats={m.freeSeats} />}

      {m.doorMode && !m.mine && m.status.state === "full" && <p className="hint">This room is full right now.</p>}
      {m.doorMode && m.status.state === "unavailable" && <p className="hint">This room can&apos;t be used right now.</p>}
      {m.badCode && <p className="err">{ERR.badCode}</p>}
      {!m.doorMode && !m.badCode && !m.mine && m.status.state !== "unavailable" && (
        <p className="hint">Scan the QR code on the door to check in.</p>
      )}

      {m.doorMode && busy && !m.mine && <ReportEmpty roomId={m.room.id} code={m.code!} />}

      {m.alternatives.length > 0 && (
        <>
          <h2>Try instead</h2>
          {m.alternatives.map((a) => (
            <Link key={a.id} href={`/r/${a.id}`} className="card">
              <div className="name">{a.name}</div>
              <div className="meta">
                {a.seats} seats{a.floor ? ` · ${a.floor}` : ""}
              </div>
              <div className="status">
                <span className={`dot ${a.state}`} aria-hidden />
                <span>{a.headline}</span>
              </div>
            </Link>
          ))}
        </>
      )}
    </>
  );
}
