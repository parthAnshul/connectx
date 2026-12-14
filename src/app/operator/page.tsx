import Link from "next/link";
import { getDb } from "@/db/client";
import { describeStatus } from "@/lib/display";
import { operatorRooms } from "@/lib/operator";
import { logoutAction, regenerateAction, restoreAction, retireAction } from "./actions";
import { StatusForm } from "./StatusForm";

export const dynamic = "force-dynamic";

export default async function OperatorHome() {
  const now = new Date();
  const views = await operatorRooms(getDb(), now);
  return (
    <>
      <div className="top">
        <h1>Operator</h1>
        <form action={logoutAction}>
          <button className="btn ghost">Sign out</button>
        </form>
      </div>
      <div className="row" style={{ marginBottom: 12 }}>
        <Link className="btn" href="/operator/rooms/new">
          Add room
        </Link>
        <Link className="btn ghost" href="/operator/qr">
          Print QR codes
        </Link>
        <Link className="btn ghost" href="/operator/metrics">
          Pilot numbers
        </Link>
      </div>
      {views.map(({ room, status }) => (
        <div key={room.id} className="panel" style={{ opacity: room.active ? 1 : 0.6 }}>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <div>
              <strong>{room.name}</strong>
              <div className="hint">
                {room.seats} seats{room.floor ? ` · ${room.floor}` : ""}
                {room.amenities.length ? ` · ${room.amenities.join(", ")}` : ""}
                {room.active ? "" : " · retired"}
              </div>
            </div>
            <Link href={`/operator/rooms/${room.id}`}>Edit</Link>
          </div>
          {room.active ? (
            <>
              <div className="status">
                <span className={`dot ${status.state}`} aria-hidden />
                <span>{describeStatus(status, now).headline}</span>
              </div>
              <div className="note">{describeStatus(status, now).note}</div>
              <StatusForm roomId={room.id} />
              <div className="row" style={{ marginTop: 8 }}>
                <Link href={`/operator/qr?room=${room.id}`}>QR code</Link>
                <form action={regenerateAction}>
                  <input type="hidden" name="id" value={room.id} />
                  <button className="btn ghost" title="Old printed QR codes stop working">
                    New QR code
                  </button>
                </form>
                <form action={retireAction}>
                  <input type="hidden" name="id" value={room.id} />
                  <button className="btn danger">Retire</button>
                </form>
              </div>
            </>
          ) : (
            <form action={restoreAction}>
              <input type="hidden" name="id" value={room.id} />
              <button className="btn ghost">Restore</button>
            </form>
          )}
        </div>
      ))}
    </>
  );
}
