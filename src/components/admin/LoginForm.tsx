"use client";

import { useActionState, useState } from "react";
import { signInAction } from "@/app/admin/login/actions";

export function LoginForm() {
  const [state, action, pending] = useActionState(signInAction, {});
  const [shown, setShown] = useState(false);
  return (
    <form action={action} className="grid w-full gap-4 text-left">
      <div className="field">
        <label className="label" htmlFor="password">Password</label>
        <input
          className="input" id="password" name="password" type={shown ? "text" : "password"} autoComplete="current-password"
          required autoFocus aria-invalid={state.error ? true : undefined} aria-describedby={state.error ? "login-error" : undefined}
        />
        <label className="adm-check">
          <input type="checkbox" checked={shown} onChange={(e) => setShown(e.target.checked)} />
          Show password
        </label>
      </div>
      {state.error && <p id="login-error" className="error-text" role="alert">{state.error}</p>}
      <button type="submit" className="btn btn-primary" disabled={pending}>{pending ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}
