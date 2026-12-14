"use client";

import { useActionState, useState } from "react";
import { checkInAction, checkOutAction, extendAction, reportEmptyAction, type FormState } from "./actions";

function Result({ state }: { state: FormState }) {
  if (!state || state.ok) return null;
  return <p className="err">{state.error}</p>;
}

const DURATIONS = [
  { v: "30", label: "30 min" },
  { v: "60", label: "1 h" },
  { v: "120", label: "2 h" },
  { v: "until", label: "Pick a time" },
];

export function CheckInForm({ roomId, code, freeSeats }: { roomId: string; code: string; freeSeats: number }) {
  const [state, action, pending] = useActionState(checkInAction, null);
  const [open, setOpen] = useState(false);
  const [duration, setDuration] = useState("60");
  const [group, setGroup] = useState(Math.min(2, freeSeats));
  const [checked, setChecked] = useState("");

  if (!open) {
    return (
      <button className="btn big" onClick={() => setOpen(true)}>
        We&apos;re using this room
      </button>
    );
  }
  return (
    <form action={action} className="panel">
      <input type="hidden" name="roomId" value={roomId} />
      <input type="hidden" name="code" value={code} />
      <input type="hidden" name="duration" value={duration} />
      <input type="hidden" name="groupSize" value={group} />
      <input type="hidden" name="roomsChecked" value={checked} />
      <label>Until when?</label>
      <div className="chips">
        {DURATIONS.map((d) => (
          <button type="button" key={d.v} className={`chip${duration === d.v ? " on" : ""}`} onClick={() => setDuration(d.v)}>
            {d.label}
          </button>
        ))}
      </div>
      {duration === "until" && <input type="time" name="until" required aria-label="Until" />}
      <label>How many of you?</label>
      <div className="stepper">
        <button type="button" onClick={() => setGroup((g) => Math.max(1, g - 1))} aria-label="Fewer">
          −
        </button>
        <strong>{group}</strong>
        <button type="button" onClick={() => setGroup((g) => Math.min(freeSeats, g + 1))} aria-label="More">
          +
        </button>
        <span className="hint">{freeSeats} free</span>
      </div>
      <label>Rooms you checked before this one? (optional)</label>
      <div className="chips">
        {["0", "1", "2+"].map((v) => (
          <button type="button" key={v} className={`chip${checked === v ? " on" : ""}`} onClick={() => setChecked(checked === v ? "" : v)}>
            {v}
          </button>
        ))}
      </div>
      <Result state={state} />
      <button className="btn big" disabled={pending}>
        {pending ? "Checking in…" : "Check in"}
      </button>
    </form>
  );
}

export function MineControls({ roomId, groupSize, until }: { roomId: string; groupSize: number; until: string }) {
  const [outState, outAction, outPending] = useActionState(checkOutAction, null);
  const [extState, extAction, extPending] = useActionState(extendAction, null);
  return (
    <div className="panel">
      <p className="ok">
        You&apos;re checked in: {groupSize} {groupSize === 1 ? "person" : "people"} until {until}.
      </p>
      <form action={extAction} className="row">
        <input type="hidden" name="roomId" value={roomId} />
        <span className="hint">Need longer?</span>
        <button className="btn ghost" name="minutes" value="30" disabled={extPending}>
          +30 min
        </button>
        <button className="btn ghost" name="minutes" value="60" disabled={extPending}>
          +1 h
        </button>
      </form>
      <Result state={extState} />
      <form action={outAction}>
        <input type="hidden" name="roomId" value={roomId} />
        <button className="btn big" disabled={outPending}>
          We&apos;re leaving
        </button>
      </form>
      <Result state={outState} />
    </div>
  );
}

export function ReportEmpty({ roomId, code }: { roomId: string; code: string }) {
  const [state, action, pending] = useActionState(reportEmptyAction, null);
  const [confirm, setConfirm] = useState(false);
  return (
    <form action={action}>
      <input type="hidden" name="roomId" value={roomId} />
      <input type="hidden" name="code" value={code} />
      {confirm ? (
        <>
          <p className="hint">Only tap this if you&apos;re at the door and nobody is inside.</p>
          <button className="btn big danger" disabled={pending}>
            Yes, it&apos;s empty
          </button>
        </>
      ) : (
        <button type="button" className="btn big danger" onClick={() => setConfirm(true)}>
          This room is actually empty
        </button>
      )}
      <Result state={state} />
    </form>
  );
}
