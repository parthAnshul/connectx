"use client";

import { useActionState, useState } from "react";
import { setStatusAction } from "./actions";

export function StatusForm({ roomId }: { roomId: string }) {
  const [state, action, pending] = useActionState(setStatusAction, null);
  const [status, setStatus] = useState("available");
  return (
    <form action={action} className="row">
      <input type="hidden" name="roomId" value={roomId} />
      <select name="status" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Set status">
        <option value="available">Available</option>
        <option value="occupied">Occupied</option>
        <option value="unavailable">Unavailable</option>
      </select>
      {status !== "available" && <input type="time" name="until" aria-label="Until (optional)" title="Until (optional)" />}
      {status === "unavailable" && <input type="text" name="reason" placeholder="Reason" required size={10} />}
      <button className="btn ghost" disabled={pending}>
        Set
      </button>
      {state?.error && <span className="err">{state.error}</span>}
      {state?.ok && <span className="ok">Saved</span>}
    </form>
  );
}
