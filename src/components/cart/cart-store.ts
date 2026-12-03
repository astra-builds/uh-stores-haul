"use client";

import { useSyncExternalStore } from "react";
import { MAX_LINES, MAX_QTY_PER_LINE } from "@/lib/validation";

/** A display snapshot. The server re-prices everything when the order is placed. */
export type CartLine = {
  variantId: string;
  slug: string;
  name: string;
  variantName: string | null;
  price: number;
  image: string;
  qty: number;
  /** Stock seen when added or last refreshed. */
  max: number;
};

type State = { lines: CartLine[]; open: boolean; ready: boolean };

const KEY = "uh-bag-v1";
const EMPTY: State = { lines: [], open: false, ready: false };
let state: State = EMPTY;
const listeners = new Set<() => void>();

const clamp = (qty: number, max: number) => Math.max(1, Math.min(qty, max, MAX_QTY_PER_LINE));

function read(): CartLine[] {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(saved)
      ? saved.filter((l) => l && typeof l.variantId === "string" && Number.isFinite(l.price) && l.qty > 0).slice(0, MAX_LINES)
      : [];
  } catch {
    return [];
  }
}

function set(next: Partial<State>) {
  state = { ...state, ...next };
  if (next.lines) {
    try {
      localStorage.setItem(KEY, JSON.stringify(next.lines));
    } catch {
      // Private windows can refuse storage; the bag still works for this visit.
    }
  }
  listeners.forEach((notify) => notify());
}

function subscribe(listener: () => void) {
  if (!state.ready) {
    state = { ...state, lines: read(), ready: true };
    window.addEventListener("storage", (event) => {
      if (event.key === KEY) set({ lines: read() });
    });
  }
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const cart = {
  add(line: Omit<CartLine, "qty">, qty = 1, options: { open?: boolean } = { open: true }) {
    if (line.max < 1) return;
    const found = state.lines.find((l) => l.variantId === line.variantId);
    const lines = found
      ? state.lines.map((l) => (l === found ? { ...l, ...line, qty: clamp(l.qty + qty, line.max) } : l))
      : [...state.lines, { ...line, qty: clamp(qty, line.max) }].slice(0, MAX_LINES);
    set({ lines, open: options.open ?? true });
  },
  setQty(variantId: string, qty: number) {
    set({ lines: state.lines.map((l) => (l.variantId === variantId ? { ...l, qty: clamp(qty, l.max) } : l)) });
  },
  remove(variantId: string) {
    set({ lines: state.lines.filter((l) => l.variantId !== variantId) });
  },
  replace(lines: CartLine[]) {
    set({ lines });
  },
  clear() {
    set({ lines: [] });
  },
  setOpen(open: boolean) {
    set({ open });
  },
};

export function useCart() {
  const snapshot = useSyncExternalStore(subscribe, () => state, () => EMPTY);
  return {
    ...snapshot,
    count: snapshot.lines.reduce((n, l) => n + l.qty, 0),
    subtotal: snapshot.lines.reduce((n, l) => n + l.qty * l.price, 0),
  };
}
