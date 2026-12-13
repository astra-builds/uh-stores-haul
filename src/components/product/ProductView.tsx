"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { cart, useCart } from "@/components/cart/cart-store";
import { formatBDT } from "@/lib/money";
import type { Product } from "@/lib/types";
import { MAX_QTY_PER_LINE } from "@/lib/validation";
import { orderLink } from "@/lib/whatsapp-order";
import { toCartLine } from "./to-cart-line";

export function ProductView({ product, categoryName, delivery, whatsapp }: { product: Product; categoryName: string; delivery: React.ReactNode; whatsapp: string }) {
  const firstInStock = product.variants.find((v) => v.stock > 0) ?? product.variants[0];
  const [variantId, setVariantId] = useState(firstInStock?.id ?? "");
  const [shown, setShown] = useState(0);
  const [qty, setQty] = useState(1);
  const [barVisible, setBarVisible] = useState(false);
  const buyRow = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const { lines } = useCart();

  const variant = product.variants.find((v) => v.id === variantId);
  const stock = variant?.stock ?? 0;
  const inBag = lines.find((l) => l.variantId === variantId)?.qty ?? 0;
  const limit = Math.max(0, Math.min(stock, MAX_QTY_PER_LINE) - inBag);
  const quantity = Math.min(qty, Math.max(1, limit));
  const image = product.images[shown] ?? product.images[0];
  const options = product.variants.filter((v) => v.swatch);

  useEffect(() => {
    // Show the bar only once the main buttons have scrolled up out of view.
    const onScroll = () => setBarVisible((buyRow.current?.getBoundingClientRect().bottom ?? 1) < 76);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const choose = (id: string) => {
    setVariantId(id);
    setQty(1);
    const wanted = product.variants.find((v) => v.id === id)?.image;
    const index = product.images.findIndex((i) => i.src === wanted);
    if (index >= 0) setShown(index);
  };

  const add = (open: boolean) => variant && cart.add(toCartLine(product, variant), quantity, { open });
  const buyNow = () => {
    if (limit > 0) add(false);
    router.push("/checkout");
  };

  const soldOut = stock < 1;
  const allInBag = !soldOut && limit === 0;
  const addLabel = soldOut ? "Sold out" : allInBag ? "All available are in your bag" : "Add to bag";

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-16">
      <div className="grid content-start gap-3 md:grid-cols-[5rem_1fr]">
        <figure className="md:order-2">
          <div className="relative aspect-[4/5] overflow-hidden rounded-lg bg-pearl">
            {image && <Image key={image.src} src={image.src} alt={image.alt} fill priority sizes="(max-width: 1024px) 100vw, 45rem" className="gallery-in object-cover" />}
          </div>
          {image && (
            <figcaption className="hint mt-2">
              {image.kind === "photo" ? "Photographed by the shop." : "Studio illustration. Check the shop photos for the real piece."}
            </figcaption>
          )}
        </figure>
        {product.images.length > 1 && (
          <ul className="flex gap-3 overflow-x-auto p-1 md:order-1 md:flex-col md:overflow-visible">
            {product.images.map((img, i) => (
              <li key={img.src} className="w-20 shrink-0 md:w-full">
                <button type="button" onClick={() => setShown(i)} aria-current={i === shown} aria-label={`Show picture ${i + 1} of ${product.images.length}`} className="thumb">
                  <Image src={img.src} alt="" fill sizes="80px" className="object-cover" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="lg:sticky lg:top-28 lg:self-start">
        <h1 className="t-1">{product.name}</h1>
        <p className="mt-4 flex items-baseline gap-3">
          <span className="price text-3xl">{formatBDT(product.price)}</span>
          {product.compareAt && product.compareAt > product.price && <s className="text-lg text-muted">{formatBDT(product.compareAt)}</s>}
        </p>
        <p className="t-lead mt-5">{product.summary}</p>

        {options.length > 0 && (
          <fieldset className="mt-8">
            <legend className="label mb-3">Colour: <span className="font-normal text-muted">{variant?.name}</span></legend>
            <div className="flex flex-wrap gap-3">
              {options.map((v) => (
                <label key={v.id} className="swatch" data-out={v.stock < 1 || undefined}>
                  <input type="radio" name="colour" value={v.id} checked={v.id === variantId} onChange={() => choose(v.id)} className="sr-only" />
                  <span style={{ background: v.swatch! }} />
                  <span className="sr-only">{v.name}{v.stock < 1 ? ", sold out" : ""}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <p className="mt-6 text-sm font-medium" role="status">
          {soldOut ? <span className="text-hibiscus">Sold out for now</span> : stock <= 5 ? <span className="text-hibiscus">Only {stock} left</span> : <span className="text-muted">In stock</span>}
        </p>

        <div ref={buyRow} className="mt-3 grid gap-3">
          <div className="flex gap-3">
            <div className="flex items-center rounded-full border border-line bg-white">
              <button type="button" className="size-12 text-xl" onClick={() => setQty(quantity - 1)} disabled={quantity <= 1} aria-label="One fewer">−</button>
              <span className="w-8 text-center font-medium" aria-live="polite" aria-label={`Quantity ${quantity}`}>{quantity}</span>
              <button type="button" className="size-12 text-xl" onClick={() => setQty(quantity + 1)} disabled={quantity >= limit} aria-label="One more">+</button>
            </div>
            <button type="button" className="btn btn-primary flex-1" disabled={limit === 0} onClick={() => add(true)}>{addLabel}</button>
          </div>
          {whatsapp && !soldOut ? (
            <a
              className="btn btn-gold" target="_blank" rel="noopener noreferrer"
              href={orderLink(whatsapp, [{ name: product.name, variantName: variant?.swatch ? variant.name : null, qty: Math.min(quantity, Math.max(1, stock)) }])}
            >
              Order on WhatsApp
            </a>
          ) : (
            <button type="button" className="btn btn-gold" disabled={soldOut} onClick={buyNow}>{whatsapp ? "Sold out" : "Buy now"}</button>
          )}
        </div>

        <div className="mt-8">{delivery}</div>

        <div className="mt-8 border-t border-line">
          <details className="fold" open>
            <summary>About this piece</summary>
            <p className="max-w-prose">{product.description}</p>
          </details>
          {product.details.length > 0 && (
            <details className="fold">
              <summary>Details</summary>
              <ul className="grid list-disc gap-1 pl-5">{product.details.map((d) => <li key={d}>{d}</li>)}</ul>
            </details>
          )}
          <p className="pt-4 text-sm text-muted">Filed under {categoryName.toLowerCase()}.</p>
        </div>
      </div>

      <div className="buy-bar lg:hidden" data-visible={barVisible || undefined} inert={!barVisible}>
        <div className="min-w-0">
          <p className="truncate font-medium">{product.name}</p>
          <p className="price">{formatBDT(product.price)}</p>
        </div>
        <button type="button" className="btn btn-primary btn-sm shrink-0" disabled={limit === 0} onClick={() => add(true)}>{addLabel === "Add to bag" || soldOut ? addLabel : "In your bag"}</button>
      </div>
    </div>
  );
}
