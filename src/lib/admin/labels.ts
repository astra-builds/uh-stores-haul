import type { Order, OrderStatus, PaymentMethod, PaymentStatus } from "../types";

export const STATUS_LABEL: Record<OrderStatus, string> = {
  pending: "New",
  confirmed: "Confirmed",
  packed: "Packed",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

export const METHOD_LABEL: Record<PaymentMethod, string> = {
  cod: "Cash on delivery",
  bkash: "bKash",
  nagad: "Nagad",
  sslcommerz: "Online payment",
};

export const PAYMENT_LABEL: Record<PaymentStatus, string> = {
  unpaid: "Not paid yet",
  awaiting: "Waiting for online payment",
  review: "Payment to check",
  paid: "Paid",
  failed: "Payment failed",
  refunded: "Refunded",
};

const dateTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Dhaka", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true,
});

const shortDateTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Dhaka", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true,
});

/** Bangladesh time, whatever the server's clock is set to. */
export const formatDateTime = (iso: string) => dateTime.format(new Date(iso));
export const formatShortDateTime = (iso: string) => shortDateTime.format(new Date(iso));

export const telLink = (phone: string) => `tel:+88${phone}`;

export const whatsappLink = (phone: string, message: string) => `https://wa.me/88${phone}?text=${encodeURIComponent(message)}`;

export const itemCount = (order: Pick<Order, "items">) => order.items.reduce((sum, i) => sum + i.qty, 0);

/** What the courier must collect at the door. */
export const amountToCollect = (order: Order) =>
  order.paymentMethod === "cod" && order.paymentStatus === "unpaid" && order.status !== "cancelled" ? order.total : 0;

export function describeEvent(kind: string, detail: string | null): { title: string; detail: string | null } {
  if (kind.startsWith("status:")) {
    const status = kind.slice(7) as OrderStatus;
    return { title: status === "pending" ? "Moved back to new" : `Marked ${(STATUS_LABEL[status] ?? status).toLowerCase()}`, detail };
  }
  const titles: Record<string, string> = {
    placed: "Order placed",
    "payment:paid": "Payment received",
    "payment:failed": "Payment failed or not found",
    "payment:review": "Payment set to be checked again",
    "payment:unpaid": "Marked as not paid",
    "payment:refunded": "Money refunded",
    "payment:awaiting": "Waiting for online payment",
    "payment-started": "Customer went to online payment",
    "payment-expired": "Online payment ran out of time",
    "payment-mismatch": "Online payment amount did not match",
    "payment-duplicate": "Charged a second time",
    "owner-notified": "WhatsApp message sent to you",
    "stock-short": "Paid, but there was not enough stock",
  };
  // The gateway's attempt number means nothing to the owner.
  return { title: titles[kind] ?? kind, detail: kind === "payment-started" ? null : detail };
}
