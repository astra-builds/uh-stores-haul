"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { AddButton } from "@/components/product/AddButton";
import { formatBDT } from "@/lib/money";
import type { Product } from "@/lib/types";
import {
  HEADING_OUT,
  HEAD_BAND,
  PICTURE,
  cardAmount,
  cardWindow,
  createCamera,
  holdAt,
  range,
  type Camera,
  type Stop,
} from "./mood-film";

export type MoodItem = { stop: Stop; product: Product; variantId: string | null };

const BASE = "#1c0b0c"; // the picture's own edge colour, so letterboxing never shows a seam
const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

/**
 * "A compartment for every mood": one picture of a woman in a red Jamdani saree, pinned while the
 * camera visits five pieces head to hand. A card slides in at each stop with the real product,
 * its price and Add to bag.
 *
 * One requestAnimationFrame loop reads the scroll position and writes styles and canvas pixels
 * directly: nothing here goes through React state while scrolling. Without motion (reduced
 * motion, no 3D support) the same markup is a still picture followed by the five cards.
 */
export function MoodFilm({ items }: { items: MoodItem[] }) {
  const section = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const heading = useRef<HTMLDivElement>(null);
  const live = useRef<HTMLParagraphElement>(null);
  const cardRefs = useRef<(HTMLElement | null)[]>([]);

  useEffect(() => {
    const root = document.documentElement;
    if (root.dataset.motion !== "full") return;
    // Held for the life of the effect: React empties refs before cleanup runs.
    const sectionEl = section.current!;
    const canvasEl = canvas.current!;
    const headingEl = heading.current!;
    const liveEl = live.current!;
    const cards = cardRefs.current.filter((c): c is HTMLElement => !!c);
    const ctx = canvasEl.getContext("2d", { alpha: false })!;
    const count = items.length;
    const windows = items.map((_, i) => cardWindow(i, count));
    const iw = PICTURE.width;
    const ih = PICTURE.height;
    const phoneQuery = matchMedia("(max-width: 767px)");

    let picture: HTMLImageElement | null = null;
    let loading = false;
    let near = false;
    let frameId = 0;
    let W = 0;
    let H = 0;
    let phone = false;
    let sWide = 1;
    let camera: Camera = () => ({ zoom: 1, x: 0.5, y: 0.5 });
    let dirty = true;
    let lastKey = "";
    let smooth = -1;
    let last = 0;
    let headingK = -1;
    let announced = -2;
    let film = false;
    const cardE: number[] = items.map(() => -1);

    const load = () => {
      if (picture || loading) return;
      loading = true;
      const img = new window.Image();
      img.decoding = "async";
      img.src = PICTURE.src;
      img.decode().then(
        () => {
          picture = img;
          dirty = true;
        },
        () => {
          // A failed decode still leaves the dark stage and the cards usable.
          loading = false;
        },
      );
    };

    const measure = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = canvasEl.clientWidth;
      H = canvasEl.clientHeight;
      if (!W || !H) return;
      canvasEl.width = Math.round(W * dpr);
      canvasEl.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingQuality = "high";
      phone = phoneQuery.matches;
      // The zoom each stop needs depends on the window it will be seen in: the film's share of the
      // screen beside a card on desktop, the full width above a card on phones.
      sWide = phone ? Math.max(W / iw, (H * (1 - HEAD_BAND)) / ih) : Math.max(W / iw, H / ih);
      const regionW = phone ? W : W - (cards[0]?.offsetWidth ?? W * 0.4);
      const zooms = items.map(({ stop }) => Math.max(1, regionW / (stop.span[phone ? 1 : 0] * iw) / sWide));
      camera = createCamera(
        items.map((i) => i.stop),
        zooms,
      );
      cardE.fill(-1);
      lastKey = "";
      dirty = true;
    };

    const styleCard = (el: HTMLElement, e: number, side: Stop["side"]) => {
      const off = (1 - e) * 100;
      el.style.transform = phone ? `translate3d(0, ${off}%, 0)` : `translate3d(${side === "left" ? -off : off}%, 0, 0)`;
      el.style.visibility = e < 0.002 ? "hidden" : "visible";
      el.inert = e < 0.6;
    };

    const setFilm = (on: boolean) => {
      if (on === film) return;
      film = on;
      if (on) root.dataset.film = "on";
      else delete root.dataset.film;
    };

    const tick = (now: number) => {
      frameId = requestAnimationFrame(tick);
      if (!near || !W) return;
      if (root.dataset.motion !== "full") return setFilm(false);

      const rect = sectionEl.getBoundingClientRect();
      const travel = Math.max(1, rect.height - window.innerHeight);
      const target = clamp(-rect.top / travel);
      // Ease towards the scroll position so wheel steps read as a camera, not a slideshow.
      // Timed rather than per frame, so slow phones keep up with the finger just as quickly.
      const dt = Math.min(0.25, (now - (last || now - 16)) / 1000);
      last = now;
      const ease = 1 - Math.exp(-dt * 9);
      smooth = smooth < 0 || Math.abs(target - smooth) > 0.45 ? target : smooth + (target - smooth) * ease;
      const u = Math.abs(target - smooth) < 0.0004 ? target : smooth;

      // The header turns to champagne while the dark stage is behind it, until the porcelain sheet arrives.
      const sheetTop = sectionEl.nextElementSibling?.getBoundingClientRect().top ?? Infinity;
      setFilm(rect.top <= 2 && sheetTop > 76);

      let active = -1;
      let activeE = 0;
      windows.forEach((w, i) => {
        const e = cardAmount(u, w);
        if (e !== cardE[i]) {
          cardE[i] = e;
          if (cards[i]) styleCard(cards[i], e, items[i].stop.side);
          dirty = true;
        }
        if (e > activeE) {
          activeE = e;
          active = i;
        }
      });

      const spoken = activeE > 0.6 ? active : -1;
      if (spoken !== announced) {
        announced = spoken;
        liveEl.textContent = spoken < 0 ? "" : `Piece ${spoken + 1} of ${count}: ${items[spoken].product.name}, ${items[spoken].stop.look}.`;
      }

      const hk = range(u, HEADING_OUT[0], HEADING_OUT[1]);
      if (hk !== headingK) {
        headingK = hk;
        headingEl.style.opacity = String(1 - hk);
        headingEl.style.transform = `translate3d(0, ${(-hk * 28).toFixed(1)}px, 0)`;
        headingEl.style.visibility = hk >= 1 ? "hidden" : "visible";
        dirty = true;
      }

      const onScreen = rect.bottom > 0 && rect.top < window.innerHeight;
      if (!onScreen) return;

      // The region the picture gets: the heading takes the top of a phone, a card takes a side or the bottom.
      let rx = 0;
      let ry = 0;
      let rw = W;
      let rh = H;
      if (phone) {
        const band = H * HEAD_BAND * (1 - hk);
        ry = band;
        rh = H - band;
        if (active >= 0) rh -= (cards[active]?.offsetHeight ?? H * 0.4) * activeE;
      } else if (active >= 0) {
        const cw = (cards[active]?.offsetWidth ?? W * 0.4) * activeE;
        rw = W - cw;
        if (items[active].stop.side === "left") rx = cw;
      }

      const cam = camera(u);
      const key = [W, H, rx, ry, rw, rh, cam.zoom, cam.x, cam.y, activeE].map((n) => n.toFixed(3)).join("|") + (picture ? "p" : "");
      if (!dirty && key === lastKey) return;
      lastKey = key;
      dirty = false;

      ctx.fillStyle = BASE;
      ctx.fillRect(0, 0, W, H);
      if (!picture) return;

      // Never smaller than "cover" for this region, so no edge of the picture ever shows.
      const s = Math.max(sWide * cam.zoom, rw / iw, rh / ih);
      const vw = rw / s;
      const vh = rh / s;
      const sx = clamp(cam.x * iw - vw / 2, 0, iw - vw);
      const sy = clamp(cam.y * ih - vh / 2, 0, ih - vh);
      ctx.drawImage(picture, sx, sy, vw, vh, rx, ry, rw, rh);

      // Phone opening: melt the picture's top edge into the dark behind the heading.
      if (ry > 1) {
        const fade = ctx.createLinearGradient(0, ry, 0, ry + rh * 0.16);
        fade.addColorStop(0, BASE);
        fade.addColorStop(1, "rgba(28,11,12,0)");
        ctx.fillStyle = fade;
        ctx.fillRect(0, ry, W, rh * 0.16);
      }

      // While a card is open, darken the edges so the piece is the brightest thing in frame.
      if (activeE > 0.01) {
        const cx = rx + rw / 2;
        const cy = ry + rh / 2;
        const shade = ctx.createRadialGradient(cx, cy, Math.min(rw, rh) * 0.28, cx, cy, Math.hypot(rw, rh) * 0.55);
        shade.addColorStop(0, "rgba(29,7,16,0)");
        shade.addColorStop(1, `rgba(29,7,16,${(0.55 * activeE).toFixed(3)})`);
        ctx.fillStyle = shade;
        ctx.fillRect(rx, ry, rw, rh);
      }
    };

    const sizes = new ResizeObserver(measure);
    sizes.observe(canvasEl);
    measure();

    // Start fetching a screen or two before the stage arrives.
    const seen = new IntersectionObserver(
      ([entry]) => {
        near = entry.isIntersecting;
        if (near) load();
        else setFilm(false);
      },
      { rootMargin: "150% 0px" },
    );
    seen.observe(sectionEl);
    frameId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frameId);
      sizes.disconnect();
      seen.disconnect();
      setFilm(false);
    };
  }, [items]);

  const jump = (i: number) => {
    const el = section.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const travel = el.offsetHeight - window.innerHeight;
    window.scrollTo({ top: top + holdAt(i, items.length) * travel, behavior: "smooth" });
  };

  return (
    <section ref={section} className="mood-film" aria-labelledby="mood-title">
      <div className="mood-stage">
        <canvas
          ref={canvas}
          className="mood-canvas"
          role="img"
          aria-label="An AI-made picture of a woman in a red Jamdani saree, wearing flowers in her hair, pearl earrings, gold bangles, a ring and holding a beige bag."
        />

        <div ref={heading} className="mood-heading shell">
          <h2 id="mood-title" className="t-1">A compartment for every mood</h2>
          <p className="t-lead mood-lead">Five pieces from the shop, worn together. Scroll to look closer at each one.</p>
          <p className="mood-note">The picture is AI-made. Each piece for sale is shown on its own card.</p>
          <a href="#categories" className="mood-skip">Skip to categories</a>
        </div>

        <figure className="mood-still">
          <Image src={PICTURE.src} alt="An AI-made picture of a woman in a red Jamdani saree, wearing flowers in her hair, pearl earrings, gold bangles, a ring and holding a beige bag." width={PICTURE.width} height={PICTURE.height} sizes="100vw" quality={85} />
        </figure>

        <p ref={live} className="sr-only" aria-live="polite" />

        <div className="mood-cards">
          {items.map(({ stop, product, variantId }, i) => {
            const variant = product.variants.find((v) => v.id === variantId) ?? null;
            const photo = product.images[0];
            return (
              <aside
                key={stop.slug}
                ref={(el) => {
                  cardRefs.current[i] = el;
                }}
                data-side={stop.side}
                className="mood-card"
                aria-label={product.name}
              >
                <div className="mood-card-top">
                  <p className="mood-count price">
                    {i + 1} of {items.length}
                  </p>
                  <nav className="mood-dots" aria-label="Pieces in this look">
                    {items.map((other, n) => (
                      <button
                        key={other.stop.slug}
                        type="button"
                        className="mood-dot"
                        aria-label={`${other.product.name}, piece ${n + 1} of ${items.length}`}
                        aria-current={n === i ? "step" : undefined}
                        onClick={() => jump(n)}
                      />
                    ))}
                  </nav>
                </div>
                {photo && (
                  <div className="mood-media">
                    <Image src={photo.src} alt={photo.alt} fill sizes="(max-width: 767px) 6rem, 35rem" className="object-cover" />
                  </div>
                )}
                <div className="mood-copy">
                  <h3 className="mood-name t-2">{product.name}</h3>
                  <p className="mood-price price">{formatBDT(product.price)}</p>
                  <p className="mood-summary text-muted">{product.summary}</p>
                  {variant?.swatch && <p className="mood-variant text-muted">Colour: {variant.name}</p>}
                  {photo?.kind === "studio" && <p className="mood-caption text-muted">Picture shows a studio illustration of this piece.</p>}
                </div>
                <div className="mood-actions">
                  {variant ? <AddButton product={product} variant={variant} className="btn btn-primary" /> : <span className="btn btn-line opacity-60">Sold out</span>}
                  <Link href={`/product/${product.slug}`} className="btn btn-line">See details</Link>
                </div>
              </aside>
            );
          })}
        </div>
      </div>
    </section>
  );
}
