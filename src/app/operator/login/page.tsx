"use client";

import { useActionState } from "react";
import { loginAction } from "../actions";

export default function Login() {
  const [state, action, pending] = useActionState(loginAction, null);
  return (
    <form action={action} className="panel">
      <h1>Operator sign-in</h1>
      <label htmlFor="pw">Password</label>
      <input id="pw" type="password" name="password" autoFocus required />
      {state?.error && <p className="err">{state.error}</p>}
      <button className="btn big" disabled={pending}>
        Sign in
      </button>
    </form>
  );
}
