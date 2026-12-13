"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { placeOrder } from "@/app/actions/checkout";
import { quoteCart } from "@/app/actions/quote";
import { cart, useCart, type CartLine } from "@/components/cart/cart-store";
import { DISTRICTS, ZONE_LABEL, deliveryFee } from "@/lib/delivery";
import { formatBDT } from "@/lib/money";
import { ZONES, type PaymentMethod, type StoreSettings, type Zone } from "@/lib/types";
import { describeBagChanges } from "./bag-changes";
import { CopyButton } from "./CopyButton";
import { CHECKOUT_FIELDS, LAST_ORDER_KEY, fieldId, type CheckoutErrors, type CheckoutField } from "./fields";
import { FIGURES } from "./figures";
import { ItemList, Totals } from "./ItemList";
import { SupportLinks } from "./SupportLinks";

type Props = {
  methods: PaymentMethod[];
  settings: Pick<
    StoreSettings,
    "deliveryDhaka" | "deliveryOutside" | "etaDhaka" | "etaOutside" | "bkashNumber" | "nagadNumber" | "whatsappNumber" | "supportPhone" | "supportEmail" | "facebookUrl"
  >;
  testMode: boolean;
};

const METHOD_TEXT: Record<PaymentMethod, { title: string; detail: string }> = {
  cod: { title: "Cash on delivery", detail: "Pay the courier when your parcel arrives." },
  bkash: { title: "bKash Send Money", detail: "Send the total to our bKash number, then enter the transaction ID." },
  nagad: { title: "Nagad Send Money", detail: "Send the total to our Nagad number, then enter the transaction ID." },
  sslcommerz: { title: "Pay online", detail: "Cards, mobile banking or internet banking on SSLCommerz's secure page." },
};

const EMPTY = { customerName: "", phone: "", email: "", district: "", address: "", note: "", trxId: "" };
type TextField = keyof typeof EMPTY;

/** Works on plain HTTP too, where crypto.randomUUID does not exist. */
const makeKey = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");

const asLines = (lines: CartLine[]) => lines.map(({ variantId, qty }) => ({ variantId, qty }));

function storage(action: () => void) {
  try {
    action();
  } catch {
    // Storage can be refused in private windows. The order page still works from its address.
  }
}

export function CheckoutForm({ methods, settings, testMode }: Props) {
  const { lines, ready, subtotal, count } = useCart();
  const router = useRouter();
  const [values, setValues] = useState(EMPTY);
  const [zone, setZone] = useState<Zone | "">("");
  const [method, setMethod] = useState<PaymentMethod | "">(methods[0] ?? "");
  const [errors, setErrors] = useState<CheckoutErrors>({});
  const [message, setMessage] = useState("");
  const [bagNotes, setBagNotes] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const [placed, setPlaced] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [lastOrder, setLastOrder] = useState("");
  const key = useRef("");
  const sending = useRef(false);
  const refreshed = useRef(false);

  const chosen = method && methods.includes(method) ? method : "";
  const fee = zone ? deliveryFee(zone, settings) : null;
  const total = fee == null ? null : subtotal + fee;

  useEffect(() => {
    storage(() => {
      const saved = localStorage.getItem(LAST_ORDER_KEY) ?? "";
      if (saved.startsWith("/order/")) setLastOrder(saved);
    });
    // Coming back with the browser's back button can restore this page exactly as it was left.
    const restore = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      setPlaced(null);
      setPending(false);
      sending.current = false;
      key.current = "";
    };
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);

  // A saved bag may be days old: bring prices and stock up to date once.
  useEffect(() => {
    if (!ready || refreshed.current || !lines.length) return;
    refreshed.current = true;
    const before = lines;
    quoteCart(asLines(before))
      .then((fresh) => {
        const notes = describeBagChanges(before, fresh);
        cart.replace(fresh);
        setBagNotes(notes);
      })
      .catch(() => {
        // Offline or slow: keep the saved bag. Placing the order checks everything again.
      });
  }, [ready, lines]);

  // After a rejected attempt, take the shopper to the first thing to fix.
  useEffect(() => {
    if (!attempt) return;
    const first = CHECKOUT_FIELDS.find((f) => errors[f]);
    const target = document.getElementById(first && first !== "lines" ? fieldId(first) : "co-alert");
    target?.scrollIntoView({ block: "center" });
    target?.focus({ preventScroll: true });
    // Runs once per attempt; editing a field must not move focus.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  const clearError = (...fields: CheckoutField[]) =>
    setErrors((current) => {
      if (!fields.some((f) => current[f])) return current;
      const next = { ...current };
      fields.forEach((f) => delete next[f]);
      return next;
    });

  const set = (name: TextField, value: string) => {
    setValues((v) => ({ ...v, [name]: value }));
    clearError(name);
  };

  const chooseZone = (next: Zone) => {
    setZone(next);
    if (next === "dhaka") setValues((v) => ({ ...v, district: "Dhaka" }));
    // "Dhaka" was filled in for them; outside the city they should pick their own district.
    else if (zone === "dhaka") setValues((v) => ({ ...v, district: "" }));
    clearError("zone", "district");
  };

  const fail = (nextErrors: CheckoutErrors, text: string) => {
    setErrors(nextErrors);
    setMessage(text);
    setAttempt((n) => n + 1);
    setPending(false);
    sending.current = false;
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (sending.current) return;
    sending.current = true;
    setPending(true);
    setMessage("");
    key.current ||= makeKey();
    const sent = lines;
    try {
      const result = await placeOrder(
        {
          ...values,
          email: values.email.trim(),
          zone,
          paymentMethod: chosen,
          trxId: chosen === "bkash" || chosen === "nagad" ? values.trxId : "",
          lines: asLines(sent),
          idempotencyKey: key.current,
        },
        total ?? 0,
      );
      if (!result.ok) {
        if (result.lines) {
          setBagNotes(describeBagChanges(sent, result.lines));
          cart.replace(result.lines);
        }
        fail(result.errors, result.message);
        return;
      }
      const next = result.payUrl ?? result.orderPath;
      setPlaced(next);
      storage(() => localStorage.setItem(LAST_ORDER_KEY, result.orderPath));
      setLastOrder(result.orderPath);
      cart.clear();
      if (result.payUrl) window.location.assign(result.payUrl);
      else router.push(result.orderPath);
    } catch {
      fail({}, "We could not reach the shop. Check your connection and press the button again; you will not get two orders.");
    }
  }

  if (placed) {
    return (
      <Notice title={placed.startsWith("http") ? "Taking you to SSLCommerz" : "Your order is placed"}>
        <p role="status">One moment.</p>
        <a className="link" href={placed}>Continue if nothing happens</a>
      </Notice>
    );
  }

  if (!ready) return <p role="status" className="py-24 text-muted">Opening your bag.</p>;

  if (!lines.length) {
    return (
      <Notice title="Your bag is empty">
        {bagNotes.map((note) => <p key={note} role="status">{note}</p>)}
        <p className="text-muted">Add something you love, then come back to check out.</p>
        <Link href="/shop" className="btn btn-primary">Browse the shop</Link>
        {lastOrder && <Link href={lastOrder} className="link">See your last order</Link>}
      </Notice>
    );
  }

  const summary = (
    <>
      <ItemList items={lines.map((l) => ({ ...l, unitPrice: l.price }))} />
      <Totals subtotal={subtotal} fee={fee} total={total} />
      <button type="button" className="link min-h-11 justify-self-start" onClick={() => cart.setOpen(true)}>Change your bag</button>
    </>
  );

  const text = (name: TextField & CheckoutField, label: string, props: ComponentProps<"input">, hint?: string) => (
    <Field field={name} label={label} hint={hint} error={errors[name]}>
      {(aria) => <input {...props} {...aria} name={name} className="input" value={values[name]} onChange={(e) => set(name, e.target.value)} />}
    </Field>
  );

  const walletNumber = chosen === "bkash" ? settings.bkashNumber : settings.nagadNumber;
  const walletName = chosen === "bkash" ? "bKash" : "Nagad";

  return (
    <div className="grid items-start gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,27rem)]">
      <details className="panel group lg:hidden">
        <summary className="flex min-h-16 list-none items-center justify-between gap-4 px-5 py-3 [&::-webkit-details-marker]:hidden">
          <span>
            <span className="block font-semibold">Your bag, {count} {count === 1 ? "item" : "items"}</span>
            <span className="link text-sm group-open:hidden">Show items</span>
            <span className="link hidden text-sm group-open:inline">Hide items</span>
          </span>
          <span className={`${FIGURES} text-2xl`}>{formatBDT(total ?? subtotal)}</span>
        </summary>
        <div className="grid gap-4 border-t border-line p-5">{summary}</div>
      </details>

      <form onSubmit={submit} noValidate className="grid min-w-0 gap-12">
        {bagNotes.length > 0 && (
          <div role="status" className="grid gap-1 rounded-lg border border-gold bg-pearl p-4">
            {bagNotes.map((note) => <p key={note}>{note}</p>)}
          </div>
        )}

        <Section title="Your details">
          {text("customerName", "Full name", { autoComplete: "name", maxLength: 80, autoCapitalize: "words", enterKeyHint: "next" })}
          {text("phone", "Mobile number", { type: "tel", inputMode: "tel", autoComplete: "tel", maxLength: 20, placeholder: "01712345678", enterKeyHint: "next" }, "You will need this number to track your order.")}
          {text("email", "Email (optional)", { type: "email", inputMode: "email", autoComplete: "email", maxLength: 120, autoCapitalize: "none", spellCheck: false })}
        </Section>

        <Section title="Delivery">
          <fieldset aria-describedby={errors.zone ? `${fieldId("zone")}-error` : undefined}>
            <legend className="label mb-2">Delivery area</legend>
            <div className="tray sm:grid-cols-2">
              {ZONES.map((z, i) => (
                <label key={z} className={`flex min-h-20 cursor-pointer items-center gap-4 px-4 py-4 transition-colors ${zone === z ? "bg-velvet text-champagne" : "bg-porcelain hover:bg-pearl"}`}>
                  <input
                    type="radio" name="zone" id={i === 0 ? fieldId("zone") : undefined} value={z} checked={zone === z}
                    onChange={() => chooseZone(z)} aria-invalid={Boolean(errors.zone)}
                    className={`size-5 shrink-0 ${zone === z ? "accent-champagne" : "accent-velvet"}`}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{ZONE_LABEL[z]}</span>
                    <span className={`block text-sm ${zone === z ? "text-champagne/80" : "text-muted"}`}>{z === "dhaka" ? settings.etaDhaka : settings.etaOutside}</span>
                  </span>
                  <span className={`${FIGURES} text-xl`}>{formatBDT(deliveryFee(z, settings))}</span>
                </label>
              ))}
            </div>
            {errors.zone && <p id={`${fieldId("zone")}-error`} className="error-text mt-2">{errors.zone}</p>}
          </fieldset>

          <Field field="district" label="District" error={errors.district} hint={zone === "dhaka" ? "Set to Dhaka for delivery inside the city." : undefined}>
            {(aria) => (
              <select
                {...aria} name="district" className="input disabled:bg-pearl" autoComplete="address-level2"
                value={values.district} disabled={zone === "dhaka"} onChange={(e) => set("district", e.target.value)}
              >
                <option value="">Choose your district</option>
                {DISTRICTS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            )}
          </Field>

          <Field field="address" label="Full address" hint="House, road, area and a landmark if it helps." error={errors.address}>
            {(aria) => <textarea {...aria} name="address" className="input" rows={3} maxLength={400} autoComplete="street-address" value={values.address} onChange={(e) => set("address", e.target.value)} />}
          </Field>

          <Field field="note" label="Note for us (optional)" error={errors.note}>
            {(aria) => <textarea {...aria} name="note" className="input !min-h-20" rows={2} maxLength={300} value={values.note} onChange={(e) => set("note", e.target.value)} />}
          </Field>
        </Section>

        <Section title="Payment">
          {methods.length === 0 ? (
            <div id={fieldId("paymentMethod")} tabIndex={-1} className="panel grid gap-4 p-5">
              <p>Online checkout is paused for the moment. Your bag is saved on this device. Message us to place your order.</p>
              <SupportLinks contact={settings} message="Hello, I would like to place an order." />
            </div>
          ) : (
            <fieldset aria-describedby={errors.paymentMethod ? `${fieldId("paymentMethod")}-error` : undefined}>
              <legend className="sr-only">Payment method</legend>
              <div className="panel divide-y divide-line overflow-hidden">
                {methods.map((m, i) => (
                  <div key={m} className={chosen === m ? "bg-pearl" : ""}>
                    <label className="flex min-h-18 cursor-pointer items-center gap-4 px-4 py-4">
                      <input
                        type="radio" name="paymentMethod" id={i === 0 ? fieldId("paymentMethod") : undefined} value={m}
                        checked={chosen === m} className="size-5 shrink-0 accent-velvet" aria-invalid={Boolean(errors.paymentMethod)}
                        onChange={() => { setMethod(m); clearError("paymentMethod", "trxId"); }}
                      />
                      <span>
                        <span className="block font-semibold">{METHOD_TEXT[m].title}</span>
                        <span className="block text-[0.95rem] leading-snug text-muted">{METHOD_TEXT[m].detail}</span>
                      </span>
                    </label>

                    {chosen === m && (m === "bkash" || m === "nagad") && (
                      <div className="grid gap-5 px-4 pb-5 sm:pl-13">
                        <ol className="grid list-decimal gap-2 pl-5">
                          <li>Open {walletName} and choose Send Money.</li>
                          <li>
                            Send exactly{" "}
                            {total == null ? <strong>the total (choose a delivery area above to see it)</strong> : <strong>{formatBDT(total)}</strong>}{" "}
                            to <strong className="whitespace-nowrap select-all">{walletNumber}</strong>.
                          </li>
                          <li>Copy the transaction ID from the confirmation message into the box below.</li>
                        </ol>
                        <div className="flex flex-wrap gap-3">
                          <CopyButton value={walletNumber} label="Copy number" />
                          {total != null && <CopyButton value={String(total)} label="Copy amount" />}
                        </div>
                        {text("trxId", "Transaction ID", { autoComplete: "off", autoCapitalize: "characters", spellCheck: false, maxLength: 30 }, "We check it by hand before confirming your order.")}
                      </div>
                    )}

                    {chosen === m && m === "sslcommerz" && (
                      <div className="grid gap-2 px-4 pb-5 sm:pl-13">
                        <p>You will leave this page to pay, then come straight back to your order.</p>
                        {testMode && <p className="font-semibold text-hibiscus">Test mode: no real money is taken.</p>}
                      </div>
                    )}
                  </div>
                ))}
              </div>
              {errors.paymentMethod && <p id={`${fieldId("paymentMethod")}-error`} className="error-text mt-2">{errors.paymentMethod}</p>}
            </fieldset>
          )}
        </Section>

        <div className="grid gap-4">
          <div className="lg:hidden">
            <Totals subtotal={subtotal} fee={fee} total={total} />
          </div>
          <p id="co-alert" tabIndex={-1} role="alert" className="error-text rounded-lg border border-hibiscus bg-white p-4 empty:sr-only empty:border-0 empty:p-0">
            {message}
          </p>
          <button type="submit" className="btn btn-primary w-full !min-h-15 text-lg" disabled={pending || !methods.length}>
            {pending ? "Placing your order" : chosen === "sslcommerz" ? "Continue to payment" : "Place order"}
          </button>
          <p className="hint">
            Read about <Link href="/delivery" className="link">delivery, payment and returns</Link>.
          </p>
        </div>
      </form>

      <aside aria-labelledby="summary-title" className="panel sticky top-28 hidden max-h-[calc(100dvh-8.5rem)] gap-4 overflow-y-auto p-7 lg:grid">
        <h2 id="summary-title" className="t-3">Your bag</h2>
        {summary}
      </aside>
    </div>
  );
}

function Notice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grid justify-items-start gap-5 border-t border-line py-12">
      <h2 className="t-2">{title}</h2>
      {children}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-5 border-t border-line pt-7">
      <h2 className="t-3">{title}</h2>
      {children}
    </section>
  );
}

type Aria = { id: string; "aria-invalid": boolean; "aria-describedby": string | undefined };

function Field({ field, label, hint, error, children }: {
  field: CheckoutField;
  label: string;
  hint?: string;
  error?: string;
  children: (aria: Aria) => ReactNode;
}) {
  const id = fieldId(field);
  const describedBy = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(" ");
  return (
    <div className="field">
      <label className="label" htmlFor={id}>{label}</label>
      {children({ id, "aria-invalid": Boolean(error), "aria-describedby": describedBy || undefined })}
      {error && <p id={`${id}-error`} className="error-text">{error}</p>}
      {hint && <p id={`${id}-hint`} className="hint">{hint}</p>}
    </div>
  );
}
