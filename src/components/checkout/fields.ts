import type { CartLine } from "@/components/cart/cart-store";

/** Field order matters: after an error, focus goes to the first one listed here. */
export const CHECKOUT_FIELDS = [
  "lines", "customerName", "phone", "email", "zone", "district", "address", "note", "paymentMethod", "trxId",
] as const;

export type CheckoutField = (typeof CHECKOUT_FIELDS)[number];
export type CheckoutErrors = Partial<Record<CheckoutField, string>>;

export type PlaceOrderResult =
  /** `payUrl` is the gateway page to visit next, when there is one. */
  | { ok: true; orderPath: string; payUrl: string | null }
  | { ok: false; message: string; errors: CheckoutErrors; lines?: CartLine[] };

/** Where the shopper's last order link is kept on their own device, so they can get back to it. */
export const LAST_ORDER_KEY = "uh-last-order";

export const fieldId = (field: CheckoutField) => `co-${field}`;
