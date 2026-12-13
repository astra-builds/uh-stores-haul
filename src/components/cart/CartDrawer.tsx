"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { quoteCart } from "@/app/actions/quote";
import { formatBDT } from "@/lib/money";
import { MAX_QTY_PER_LINE } from "@/lib/validation";
import { orderLink } from "@/lib/whatsapp-order";
import { cart, useCart } from "./cart-store";

export function CartDrawer({ whatsapp = "" }: { whatsapp?: string }) {
  const { lines, open, count, subtotal } = useCart();
  const dialog = useRef<HTMLDialogElement>(null);
  const pathname = usePathname();
  const [notice, setNotice] = useState("");

  useEffect(() => cart.setOpen(false), [pathname]);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
      setNotice("");
      const before = lines;
      if (before.length) {
        quoteCart(before.map(({ variantId, qty }) => ({ variantId, qty })))
          .then((fresh) => {
            const changed = fresh.length !== before.length || fresh.some((f) => {
              const old = before.find((l) => l.variantId === f.variantId);
              return !old || old.price !== f.price || old.qty !== f.qty;
            });
            cart.replace(fresh);
            if (changed) setNotice("We updated your bag to match current prices and stock.");
          })
          .catch(() => {});
      }
    }
    if (!open && el.open) el.close();
    // Only re-check when the drawer opens, not on every quantity change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="bag-title"
      className="bag-drawer"
      onClose={() => cart.setOpen(false)}
      onClick={(e) => e.target === dialog.current && cart.setOpen(false)}
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 id="bag-title" className="t-3">Your bag{count > 0 && ` (${count})`}</h2>
          <button type="button" className="site-icon" onClick={() => cart.setOpen(false)} aria-label="Close bag">
            <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
          </button>
        </div>
        <p role="status" className={notice ? "bg-pearl px-6 py-3 text-sm" : "sr-only"}>{notice}</p>
        {lines.length === 0 ? (
          <div className="grid flex-1 place-content-center justify-items-center gap-5 px-8 text-center">
            <p className="t-2 font-display">Your bag is empty</p>
            <p className="text-muted">Pick something lovely and it will wait for you here.</p>
            <Link href="/shop" className="btn btn-primary" onClick={() => cart.setOpen(false)}>Browse the shop</Link>
          </div>
        ) : (
          <>
            <ul className="flex-1 divide-y divide-line overflow-y-auto px-6">
              {lines.map((l) => (
                <li key={l.variantId} className="flex gap-4 py-5">
                  {/* The name beside it is the same link, so keyboards and screen readers skip the picture. */}
                  <Link href={`/product/${l.slug}`} tabIndex={-1} aria-hidden="true" className="relative aspect-[4/5] w-20 shrink-0 overflow-hidden rounded-md bg-pearl">
                    {l.image && <Image src={l.image} alt="" fill sizes="80px" className="object-cover" />}
                  </Link>
                  <div className="min-w-0 flex-1">
                    <div className="flex justify-between gap-3">
                      <Link href={`/product/${l.slug}`} className="font-medium leading-snug">{l.name}</Link>
                      <span className="shrink-0 font-medium">{formatBDT(l.price * l.qty)}</span>
                    </div>
                    {l.variantName && <p className="text-sm text-muted">{l.variantName}</p>}
                    <div className="mt-3 flex items-center justify-between">
                      <div className="flex items-center rounded-full border border-line">
                        <button type="button" className="size-9" onClick={() => cart.setQty(l.variantId, l.qty - 1)} disabled={l.qty <= 1} aria-label={`One fewer ${l.name}`}>−</button>
                        <span className="w-7 text-center" aria-live="polite">{l.qty}</span>
                        <button type="button" className="size-9" onClick={() => cart.setQty(l.variantId, l.qty + 1)} disabled={l.qty >= Math.min(l.max, MAX_QTY_PER_LINE)} aria-label={`One more ${l.name}`}>+</button>
                      </div>
                      <button type="button" className="link text-sm" onClick={() => cart.remove(l.variantId)}>Remove</button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            <div className="grid gap-3 border-t border-line px-6 pt-5 pb-6">
              <div className="flex items-baseline justify-between">
                <span>Subtotal</span>
                <span className="price text-2xl">{formatBDT(subtotal)}</span>
              </div>
              {whatsapp ? (
                <>
                  <p className="hint">We confirm delivery and payment with you in the chat.</p>
                  <a href={orderLink(whatsapp, lines)} target="_blank" rel="noopener noreferrer" className="btn btn-primary">Order on WhatsApp</a>
                </>
              ) : (
                <>
                  <p className="hint">Delivery is added at checkout based on your area.</p>
                  <Link href="/checkout" className="btn btn-primary" onClick={() => cart.setOpen(false)}>Check out</Link>
                </>
              )}
              <button type="button" className="btn btn-line" onClick={() => cart.setOpen(false)}>Keep shopping</button>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
