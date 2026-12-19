import { describe, expect, it } from "vitest";
import { STOPS, cardAmount, cardWindow, createCamera, curve, holdAt, pickVariant, slotStart } from "@/components/landing/mood-film";
import type { Product } from "@/lib/types";

const n = STOPS.length;
const camera = createCamera(STOPS, [3, 3.2, 2.6, 3.1, 2]);
const steps = Array.from({ length: 2001 }, (_, i) => i / 2000);

describe("mood film timeline", () => {
  it("opens one card at a time, fully open at the middle of its hold", () => {
    for (let i = 0; i < n; i++) {
      expect(cardAmount(holdAt(i), cardWindow(i))).toBe(1);
      for (let j = 0; j < n; j++) if (j !== i) expect(cardAmount(holdAt(i), cardWindow(j))).toBe(0);
    }
    for (const u of steps) {
      const open = Array.from({ length: n }, (_, i) => cardAmount(u, cardWindow(i))).filter((e) => e > 0);
      expect(open.length).toBeLessThanOrEqual(1);
    }
  });

  it("keeps card windows in order and inside the stage", () => {
    let previous = 0;
    for (let i = 0; i < n; i++) {
      const w = cardWindow(i);
      expect(w.inA).toBeGreaterThan(previous);
      expect(w.inA).toBeLessThan(w.inB);
      expect(w.inB).toBeLessThan(w.outA);
      expect(w.outA).toBeLessThan(w.outB);
      expect(slotStart(i)).toBeLessThan(w.inA);
      previous = w.outB;
    }
    expect(previous).toBeLessThan(0.93);
  });

  it("is landed on the piece, fully zoomed, whenever its card is open", () => {
    STOPS.forEach((stop, i) => {
      const w = cardWindow(i);
      for (const u of [w.inB, holdAt(i), w.outA]) {
        const c = camera(u);
        expect(c.x).toBeCloseTo(stop.x, 5);
        expect(c.y).toBeCloseTo(stop.y, 5);
      }
    });
  });

  it("starts and ends on the wide shot", () => {
    for (const u of [0, 0.05, 0.98, 1]) expect(camera(u)).toEqual({ zoom: 1, x: 0.5, y: 0.5 });
  });

  it("never jumps between neighbouring scroll positions", () => {
    let prev = camera(0);
    for (const u of steps.slice(1)) {
      const c = camera(u);
      expect(Math.abs(c.zoom - prev.zoom)).toBeLessThan(0.08);
      expect(Math.abs(c.x - prev.x)).toBeLessThan(0.01);
      expect(Math.abs(c.y - prev.y)).toBeLessThan(0.01);
      prev = c;
    }
  });
});

describe("curve", () => {
  it("holds on flat beats and never overshoots between beats", () => {
    const f = curve([[0, 0], [0.2, 0], [0.4, 10], [0.6, 10], [1, 0]]);
    for (const u of [0, 0.1, 0.2]) expect(f(u)).toBe(0);
    for (const u of [0.4, 0.5, 0.6]) expect(f(u)).toBe(10);
    for (const u of steps) {
      expect(f(u)).toBeGreaterThanOrEqual(-1e-9);
      expect(f(u)).toBeLessThanOrEqual(10 + 1e-9);
    }
  });
});

describe("pickVariant", () => {
  const product = (variants: { name: string; stock: number }[]) =>
    ({ variants: variants.map((v, i) => ({ id: `v${i}`, swatch: null, image: null, ...v })) }) as unknown as Product;

  it("prefers the named option when it is in stock", () => {
    expect(pickVariant(product([{ name: "Black", stock: 3 }, { name: "Beige", stock: 2 }]), "Beige")?.name).toBe("Beige");
  });
  it("falls back to the first option in stock", () => {
    expect(pickVariant(product([{ name: "Black", stock: 3 }, { name: "Beige", stock: 0 }]), "Beige")?.name).toBe("Black");
  });
  it("returns null when everything is sold out", () => {
    expect(pickVariant(product([{ name: "Beige", stock: 0 }]), "Beige")).toBeNull();
  });
});
