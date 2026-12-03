"use client";

import { useActionState, useEffect, useId, useRef } from "react";

type State = { error?: string };

type Props = {
  action: (previous: State, data: FormData) => Promise<State>;
  /** Hidden values sent with the action. */
  fields: Record<string, string>;
  label: string;
  className?: string;
  /** Ask first. Used for anything that is hard to take back. */
  confirm?: { title: string; body: string; yes: string; noteLabel?: string };
};

export function ActionButton({ action, fields, label, className = "btn btn-line btn-sm", confirm }: Props) {
  const [state, run, pending] = useActionState(action, {});
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => dialog.current?.close(), [state]);

  const hidden = Object.entries(fields).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />);

  return (
    <div className="adm-action">
      {confirm ? (
        <>
          <button type="button" className={className} onClick={() => dialog.current?.showModal()}>{label}</button>
          <dialog ref={dialog} className="adm-dialog" aria-labelledby={titleId}>
            <form action={run} className="grid gap-4">
              {hidden}
              <h2 id={titleId} className="t-3">{confirm.title}</h2>
              <p>{confirm.body}</p>
              {confirm.noteLabel && (
                <label className="field">
                  <span className="label">{confirm.noteLabel}</span>
                  <input className="input" name="note" maxLength={300} />
                </label>
              )}
              <div className="flex flex-wrap justify-end gap-3">
                <button type="button" className="btn btn-line btn-sm" onClick={() => dialog.current?.close()}>Go back</button>
                <button type="submit" className="btn btn-primary btn-sm" disabled={pending}>{pending ? "Saving…" : confirm.yes}</button>
              </div>
            </form>
          </dialog>
        </>
      ) : (
        <form action={run} className="grid">
          {hidden}
          <button type="submit" className={className} disabled={pending}>{pending ? "Saving…" : label}</button>
        </form>
      )}
      {state.error && <p className="error-text" role="alert">{state.error}</p>}
    </div>
  );
}
