"use client";

import { useActionState } from "react";
import { saveRoomAction } from "../../actions";

type R = { id: string; name: string; seats: number; floor: string; locationNote: string; amenities: string } | null;

export function RoomForm({ room }: { room: R }) {
  const [state, action, pending] = useActionState(saveRoomAction, null);
  return (
    <form action={action} className="panel">
      {room && <input type="hidden" name="id" value={room.id} />}
      <label htmlFor="name">Name</label>
      <input id="name" type="text" name="name" defaultValue={room?.name} required maxLength={60} />
      <label htmlFor="seats">Seats</label>
      <input id="seats" type="number" name="seats" min={1} max={50} defaultValue={room?.seats ?? 4} required />
      <label htmlFor="floor">Floor</label>
      <input id="floor" type="text" name="floor" defaultValue={room?.floor} placeholder="1st floor" />
      <label htmlFor="loc">Where is it? (optional)</label>
      <input id="loc" type="text" name="locationNote" defaultValue={room?.locationNote} placeholder="Next to the library" />
      <label htmlFor="am">Amenities (comma separated)</label>
      <input id="am" type="text" name="amenities" defaultValue={room?.amenities} placeholder="Whiteboard, TV, AC" />
      {state?.error && <p className="err">{state.error}</p>}
      <button className="btn big" disabled={pending}>
        Save
      </button>
    </form>
  );
}
