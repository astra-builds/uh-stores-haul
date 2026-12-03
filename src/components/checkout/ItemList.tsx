import Image from "next/image";
import { formatBDT } from "@/lib/money";
import { FIGURES } from "./figures";

export type ListedItem = { variantId: string; name: string; variantName: string | null; image: string; unitPrice: number; qty: number };

/** The shop's studio renders are drawings, and shoppers must be able to tell. */
const isRender = (src: string) => src.startsWith("/products/") && !src.startsWith("/products/real/");

export function ItemList({ items }: { items: ListedItem[] }) {
  return (
    <>
      <ul className="divide-y divide-line">
        {items.map((item) => (
          <li key={item.variantId} className="flex gap-4 py-4 first:pt-0">
            <div className="relative aspect-[4/5] w-16 shrink-0 overflow-hidden rounded-md bg-pearl">
              {item.image && <Image src={item.image} alt="" fill sizes="64px" className="object-cover" />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="leading-snug font-medium">{item.name}</p>
              {item.variantName && <p className="hint">{item.variantName}</p>}
              <p className="hint">
                {item.qty} × {formatBDT(item.unitPrice)}
                {isRender(item.image) && ", picture is an illustration"}
              </p>
            </div>
            <p className="shrink-0 font-medium">{formatBDT(item.unitPrice * item.qty)}</p>
          </li>
        ))}
      </ul>
    </>
  );
}

export function Totals({ subtotal, fee, total }: { subtotal: number; fee: number | null; total: number | null }) {
  return (
    <dl className="grid gap-2 border-t border-line pt-4">
      <div className="flex justify-between gap-4">
        <dt>Subtotal</dt>
        <dd>{formatBDT(subtotal)}</dd>
      </div>
      <div className="flex justify-between gap-4">
        <dt>Delivery</dt>
        <dd className={fee == null ? "text-muted" : ""}>{fee == null ? "Choose a delivery area" : formatBDT(fee)}</dd>
      </div>
      <div className="flex items-baseline justify-between gap-4 border-t border-line pt-3">
        <dt className="font-semibold">Total</dt>
        <dd className={`${FIGURES} text-3xl`}>{total == null ? <span className="font-body text-base text-muted">Shown with delivery</span> : formatBDT(total)}</dd>
      </div>
    </dl>
  );
}
