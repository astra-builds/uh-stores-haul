import { ZONE_LABEL } from "@/lib/delivery";
import type { Order } from "@/lib/types";
import { canPayOnline, cancelledByShop, orderHeadline, paymentSentence, timeline, type OrderEvent, type Step } from "./order-copy";

/** What the tracking page shows. Built on the server, so the whole order never reaches the browser. */
export type TrackView = {
  id: string;
  title: string;
  payment: string;
  zone: string;
  total: number;
  items: { name: string; variantName: string | null; qty: number }[];
  steps: Step[];
  orderPath: string;
  canPay: boolean;
};

export type TrackState = {
  values: { orderId: string; phone: string };
  errors: { orderId?: string; phone?: string };
  message: string;
  view: TrackView | null;
};

/** Accepts "uh-7k2m9q", "UH7K2M9Q" or "7K2M9Q" and returns "UH-7K2M9Q". */
export function normaliseOrderId(input: string): string | null {
  const compact = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const code = compact.length === 8 && compact.startsWith("UH") ? compact.slice(2) : compact;
  return /^[A-Z0-9]{6}$/.test(code) ? `UH-${code}` : null;
}

export function toTrackView(order: Order, events: OrderEvent[]): TrackView {
  const byShop = cancelledByShop(order, events);
  return {
    id: order.id,
    title: orderHeadline(order, byShop).title,
    payment: paymentSentence(order),
    zone: ZONE_LABEL[order.zone],
    total: order.total,
    items: order.items.map(({ name, variantName, qty }) => ({ name, variantName, qty })),
    steps: timeline(order, events),
    orderPath: `/order/${order.id}?t=${encodeURIComponent(order.accessToken)}`,
    canPay: canPayOnline(order, byShop),
  };
}
