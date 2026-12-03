"use client";

import { useActionState, useState } from "react";
import { changeStatusAction } from "@/app/admin/(dash)/orders/actions";
import { STATUS_LABEL } from "@/lib/admin/labels";
import type { OrderStatus } from "@/lib/types";

/** For correcting a mistake or skipping steps. */
export function StatusSelect({ id, from, options }: { id: string; from: OrderStatus; options: OrderStatus[] }) {
  const [state, action, pending] = useActionState(changeStatusAction, {});
  const [to, setTo] = useState("");
  return (
    <details className="adm-more">
      <summary>Set a different status</summary>
      <form action={action} className="flex flex-wrap items-end gap-3 pt-3">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="from" value={from} />
        <label className="field adm-grow">
          <span className="label">New status</span>
          <select className="input" name="to" value={to} onChange={(e) => setTo(e.target.value)} required>
            <option value="" disabled>Choose one</option>
            {options.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
        </label>
        <button type="submit" className="btn btn-line btn-sm adm-filter-go" disabled={pending || !to}>{pending ? "Saving…" : "Change status"}</button>
      </form>
      {state.error && <p className="error-text pt-2" role="alert">{state.error}</p>}
    </details>
  );
}
