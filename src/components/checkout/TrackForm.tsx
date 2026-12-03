"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef } from "react";
import { trackOrder } from "@/app/actions/track";
import { formatBDT } from "@/lib/money";
import { FIGURES } from "./figures";
import { OrderTimeline } from "./OrderTimeline";
import type { TrackState } from "./track-view";

export function TrackForm({ orderId = "" }: { orderId?: string }) {
  const initial: TrackState = { values: { orderId, phone: "" }, errors: {}, message: "", view: null };
  const [state, action, pending] = useActionState(trackOrder, initial);
  const form = useRef<HTMLFormElement>(null);
  const result = useRef<HTMLElement>(null);
  const { errors, view, values } = state;

  useEffect(() => {
    if (view) {
      result.current?.focus({ preventScroll: true });
      // On a phone the result sits below the form; on a wide screen it is already in view beside it.
      if (result.current && result.current.getBoundingClientRect().top > window.innerHeight / 2) {
        result.current.scrollIntoView({ block: "start" });
      }
    } else {
      form.current?.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus();
    }
  }, [state, view]);

  return (
    <div className="grid items-start gap-12 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] lg:gap-20">
      <form ref={form} action={action} noValidate className="grid gap-5">
        <div className="field">
          <label className="label" htmlFor="track-id">Order number</label>
          <input
            id="track-id" name="orderId" className="input uppercase placeholder:normal-case" defaultValue={values.orderId}
            placeholder="UH-7K2M9Q" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={20}
            aria-invalid={Boolean(errors.orderId)} aria-describedby={errors.orderId ? "track-id-error" : undefined}
          />
          {errors.orderId && <p id="track-id-error" className="error-text">{errors.orderId}</p>}
        </div>
        <div className="field">
          <label className="label" htmlFor="track-phone">Mobile number used for the order</label>
          <input
            id="track-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" className="input" defaultValue={values.phone}
            placeholder="01712345678" maxLength={20}
            aria-invalid={Boolean(errors.phone)} aria-describedby={errors.phone ? "track-phone-error" : undefined}
          />
          {errors.phone && <p id="track-phone-error" className="error-text">{errors.phone}</p>}
        </div>
        <p role="alert" className="error-text empty:hidden">{pending ? "" : state.message}</p>
        <button type="submit" className="btn btn-primary" disabled={pending}>{pending ? "Looking for your order" : "Show my order"}</button>
      </form>

      {view && (
        <section ref={result} tabIndex={-1} aria-labelledby="tracked-title" className="panel grid gap-8 p-6 outline-none sm:p-8">
          <div>
            <h2 id="tracked-title" className="t-2">{view.title}</h2>
            <p className="mt-2 text-muted">Order <span className="font-semibold tracking-wide text-ink">{view.id}</span></p>
            <p className="text-muted">Delivery: {view.zone}</p>
          </div>
          <div className="grid gap-8 sm:grid-cols-2">
            <OrderTimeline steps={view.steps} />
            <div className="grid content-start gap-4">
              <ul className="grid gap-2">
                {view.items.map((item, i) => (
                  <li key={i}>
                    {item.qty} × {item.name}
                    {item.variantName && <span className="text-muted">, {item.variantName}</span>}
                  </li>
                ))}
              </ul>
              <p className="flex items-baseline justify-between gap-3 border-t border-line pt-3">
                <span className="font-semibold">Total</span>
                <span className={`${FIGURES} text-2xl`}>{formatBDT(view.total)}</span>
              </p>
              <p>{view.payment}</p>
            </div>
          </div>
          <Link href={view.orderPath} className={`btn justify-self-start ${view.canPay ? "btn-primary" : "btn-line"}`}>
            {view.canPay ? "Pay for this order" : "See full order details"}
          </Link>
        </section>
      )}
    </div>
  );
}
