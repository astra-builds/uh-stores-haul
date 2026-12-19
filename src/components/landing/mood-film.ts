/**
 * The camera move for "A compartment for every mood": one picture, five stops.
 * Pure arithmetic on scroll progress `u` (0–1 through the pinned stage), so it can be tested
 * without a browser. MoodFilm.tsx reads it every frame; nothing here touches the DOM.
 */

import type { Product, Variant } from "@/lib/types";

/** Picture size in pixels. The focal points below are fractions of it. */
export const PICTURE = { width: 2688, height: 1512, src: "/film/mood-portrait.webp" } as const;

export type Stop = {
  /** Product to show. A stop whose product is hidden or missing is skipped. */
  slug: string;
  /** Preferred option name (for example "Beige"). Falls back to the first one in stock. */
  variant?: string;
  /** Where the piece sits in the picture, 0–1. */
  x: number;
  y: number;
  /** Share of the picture's width in view at this stop: [desktop, phone]. Smaller is closer. */
  span: [number, number];
  /** Which edge the card slides in from on desktop. Phones always use the bottom. */
  side: "left" | "right";
  /** What the camera is looking at, for screen readers. */
  look: string;
};

/**
 * Head to hand. The model wears styling pieces, so each stop is the shop's closest real match
 * and the card always shows the product's own picture. Swap `slug` to change a stop.
 */
export const STOPS: Stop[] = [
  { slug: "blossom-hair-pins", x: 0.536, y: 0.147, span: [0.24, 0.14], side: "left", look: "the white flowers in her hair" },
  { slug: "blossom-pearl-drops", x: 0.549, y: 0.256, span: [0.22, 0.13], side: "right", look: "the pearl earring" },
  { slug: "honeycomb-bangle", x: 0.672, y: 0.573, span: [0.26, 0.15], side: "left", look: "the gold bangles on her wrist" },
  { slug: "pave-buckle-ring", x: 0.572, y: 0.709, span: [0.22, 0.14], side: "right", look: "the ring on her hand" },
  { slug: "knot-strap-flap-bag", variant: "Beige", x: 0.6, y: 0.8, span: [0.34, 0.2], side: "left", look: "the beige bag in her lap" },
];

/* ---------- Timeline ---------- */

/** Scroll height of the pinned stage in viewport heights. */
export const STAGE_HEIGHT = { desktop: 700, phone: 640 } as const;

const OPENING_HOLD = 0.07; // wide shot, heading on screen
const SLOT = 0.172; // scroll progress per stop
const ARRIVE = 0.05; // camera has landed this far into a slot
const LEAVE = 0.15; // and starts moving again here
const FINAL_WIDE = 0.97; // wide shot again from here to the end

/** Start of stop `i`'s slot. */
export const slotStart = (i: number, count = STOPS.length) => OPENING_HOLD + i * ((0.93 - OPENING_HOLD) / count);
const slot = (count: number) => (0.93 - OPENING_HOLD) / count;

export type CardWindow = { inA: number; inB: number; outA: number; outB: number };

/** The card slides in as the camera lands, and leaves just before it moves on. */
export function cardWindow(i: number, count = STOPS.length): CardWindow {
  const s = slotStart(i, count);
  const k = slot(count) / SLOT;
  return { inA: s + ARRIVE * k, inB: s + 0.085 * k, outA: s + 0.135 * k, outB: s + 0.165 * k };
}

/** Scroll progress in the middle of a stop's hold: camera landed, card fully open. */
export function holdAt(i: number, count = STOPS.length) {
  const w = cardWindow(i, count);
  return (w.inB + w.outA) / 2;
}

/** On phones the heading takes this share of the screen's height above the picture. */
export const HEAD_BAND = 0.27;

/** The option to show for a stop: the preferred colour if it is in stock, else the first one in stock. */
export function pickVariant(product: Product, preferred?: string): Variant | null {
  const inStock = product.variants.filter((v) => v.stock > 0);
  return inStock.find((v) => v.name === preferred) ?? inStock[0] ?? null;
}

/** Heading on screen until here, gone by `HEADING_OUT[1]`. */
export const HEADING_OUT: [number, number] = [0.03, 0.085];

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const range = (v: number, a: number, b: number) => clamp((v - a) / (b - a));
const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;

/** 0 → 1 as the card slides in (eased out), 1 → 0 as it leaves (eased in). */
export function cardAmount(u: number, w: CardWindow): number {
  if (u <= w.inA || u >= w.outB) return 0;
  if (u < w.inB) return easeOutCubic(range(u, w.inA, w.inB));
  if (u <= w.outA) return 1;
  const t = range(u, w.outA, w.outB);
  return 1 - t * t * t;
}

/* ---------- Camera ---------- */

type Beat = readonly [u: number, value: number];

/**
 * Monotone cubic (Fritsch–Carlson) through the beats: flat stretches are holds, every ramp is
 * eased, and the value never overshoots between two beats.
 */
export function curve(beats: readonly Beat[]): (u: number) => number {
  const n = beats.length;
  const xs = beats.map((b) => b[0]);
  const ys = beats.map((b) => b[1]);
  const d: number[] = [];
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  const m: number[] = new Array(n);
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i];
    const b = m[i + 1] / d[i];
    const s = a * a + b * b;
    if (s > 9) {
      const t = 3 / Math.sqrt(s);
      m[i] = t * a * d[i];
      m[i + 1] = t * b * d[i];
    }
  }
  return (u) => {
    const x = clamp(u, xs[0], xs[n - 1]);
    let i = 0;
    while (i < n - 2 && x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i];
    const t = (x - xs[i]) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}

export type Camera = (u: number) => { zoom: number; x: number; y: number };

/**
 * `zooms[i]` is how much closer than the wide shot the camera is at stop `i` (1 = wide).
 * MoodFilm works them out from the screen size, because the same share of the picture needs a
 * different zoom in a narrow phone window than in a wide desktop one.
 */
export function createCamera(stops: readonly Pick<Stop, "x" | "y">[], zooms: readonly number[]): Camera {
  const count = stops.length;
  const wide = { x: 0.5, y: 0.5 };
  const zoomBeats: Beat[] = [[0, 1], [OPENING_HOLD, 1]];
  const xBeats: Beat[] = [[0, wide.x], [OPENING_HOLD, wide.x]];
  const yBeats: Beat[] = [[0, wide.y], [OPENING_HOLD, wide.y]];
  const k = slot(count) / SLOT;
  stops.forEach((stop, i) => {
    const s = slotStart(i, count);
    for (const at of [s + ARRIVE * k, s + LEAVE * k]) {
      zoomBeats.push([at, zooms[i]]);
      xBeats.push([at, stop.x]);
      yBeats.push([at, stop.y]);
    }
  });
  zoomBeats.push([FINAL_WIDE, 1], [1, 1]);
  xBeats.push([FINAL_WIDE, wide.x], [1, wide.x]);
  yBeats.push([FINAL_WIDE, wide.y], [1, wide.y]);
  const zoom = curve(zoomBeats);
  const x = curve(xBeats);
  const y = curve(yBeats);
  return (u) => ({ zoom: zoom(u), x: x(u), y: y(u) });
}
