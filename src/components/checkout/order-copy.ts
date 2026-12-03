/** Turns order state into plain sentences. Pure, so the order page, tracking and tests agree. */
import { formatBDT } from "@/lib/money";
import type { Order, OrderStatus, PaymentMethod } from "@/lib/types";

export type OrderEvent = { kind: string; createdAt: string };

export const METHOD_LABEL: Record<PaymentMethod, string> = {
  cod: "Cash on delivery",
  bkash: "bKash Send Money",
  nagad: "Nagad Send Money",
  sslcommerz: "Online payment through SSLCommerz",
};

const DECIDES_CANCELLATION = ["status:cancelled", "payment:failed", "payment-expired", "payment-started", "payment:paid"];

/** True when the shop cancelled the order, as opposed to a payment that did not finish. */
export function cancelledByShop(order: Pick<Order, "status">, events: OrderEvent[]): boolean {
  if (order.status !== "cancelled") return false;
  return events.findLast((e) => DECIDES_CANCELLATION.includes(e.kind))?.kind === "status:cancelled";
}

export function canPayOnline(order: Pick<Order, "paymentMethod" | "paymentStatus" | "status">, byShop: boolean): boolean {
  return (
    order.paymentMethod === "sslcommerz" &&
    (order.paymentStatus === "awaiting" || order.paymentStatus === "failed") &&
    order.status !== "delivered" &&
    !byShop
  );
}

export function paymentSentence(order: Order): string {
  const total = formatBDT(order.total);
  const manual = order.paymentMethod === "bkash" || order.paymentMethod === "nagad";
  switch (order.paymentStatus) {
    case "paid":
      return order.paymentMethod === "cod" ? `Paid ${total} in cash.` : `Paid. We have received ${total}.`;
    case "review":
      return manual
        ? `We are checking your payment, transaction ID ${order.trxId}. It will show as paid once we have matched it.`
        : "SSLCommerz reported a payment that we need to check by hand. Please do not pay again.";
    case "awaiting":
      return `Not paid yet. ${total} is due.`;
    case "failed":
      return manual
        ? "We could not match your transaction ID to a payment. Message us with your payment message."
        : "The online payment was not completed.";
    case "refunded":
      return "Refunded.";
    default:
      return order.status === "cancelled" ? "Nothing to pay." : `Pay ${total} in cash when your parcel arrives.`;
  }
}

export function orderHeadline(order: Order, byShop: boolean): { title: string; body: string } {
  if (order.status === "cancelled") {
    if (!byShop && order.paymentMethod === "sslcommerz" && order.paymentStatus === "failed") {
      return {
        title: "Your payment did not go through",
        body: "So this order is not going ahead yet. Try the payment again and it will, as long as the items are still in stock.",
      };
    }
    return { title: "This order was cancelled", body: "If you think this is a mistake, message us with your order number." };
  }
  if (order.paymentStatus === "awaiting") {
    return { title: "One step left: payment", body: "Your order is saved, but we have not received a payment for it yet." };
  }
  if (order.paymentStatus === "failed") {
    return { title: "We need to sort out your payment", body: paymentSentence(order) };
  }
  const first = order.customerName.split(/\s+/)[0];
  switch (order.status) {
    case "confirmed":
      return { title: "Your order is confirmed", body: "We will pack it next." };
    case "packed":
      return { title: "Your order is packed", body: "It is waiting to go to the courier." };
    case "shipped":
      return { title: "Your order is on its way", body: "It has been handed to the courier." };
    case "delivered":
      return { title: "Your order was delivered", body: "Thank you for shopping with us." };
    default:
      if (order.paymentStatus === "review") {
        return { title: `Thank you, ${first}`, body: "We have your order and will check your payment before confirming it." };
      }
      if (order.paymentStatus === "paid") {
        return { title: `Thank you, ${first}`, body: "Your payment arrived and your order is in." };
      }
      return { title: `Thank you, ${first}`, body: "Your order is in. Keep your order number somewhere handy." };
  }
}

/** What the shopper can expect, for an order that is still moving. */
export function nextSteps(order: Order, holdMinutes: number): string[] {
  if (order.status === "cancelled" || order.status === "delivered") return [];
  if (order.status === "shipped") return ["Keep your phone reachable for the courier."];
  const total = formatBDT(order.total);
  const payOnArrival = order.paymentMethod === "cod" && order.paymentStatus === "unpaid";
  const handover = payOnArrival
    ? `The courier brings your parcel. Pay ${total} in cash when it arrives.`
    : "The courier brings your parcel.";
  if (order.status === "confirmed" || order.status === "packed") return ["We pack your order and hand it to the courier.", handover];
  if (order.paymentStatus === "awaiting" || order.paymentStatus === "failed") {
    return order.paymentMethod === "sslcommerz"
      ? [
          `Pay online. We hold your items for ${holdMinutes} minutes; after that you can still pay if they are in stock.`,
          "Once SSLCommerz confirms the payment, we confirm and pack your order.",
          handover,
        ]
      : ["Message us with your payment message so we can find your payment."];
  }
  return [
    order.paymentStatus === "review"
      ? "We match your payment, then confirm your order."
      : `We confirm your order. Keep ${order.phone} reachable in case we need to ask you something.`,
    "We pack it and hand it to the courier.",
    handover,
  ];
}

export type Step = { label: string; state: "done" | "current" | "upcoming" | "cancelled"; at: string | null; note?: string };

const SEQUENCE: { status: OrderStatus; label: string }[] = [
  { status: "pending", label: "Order placed" },
  { status: "confirmed", label: "Confirmed" },
  { status: "packed", label: "Packed" },
  { status: "shipped", label: "Shipped" },
  { status: "delivered", label: "Delivered" },
];

export function timeline(order: Order, events: OrderEvent[]): Step[] {
  const when = (...kinds: string[]) => events.findLast((e) => kinds.includes(e.kind))?.createdAt ?? null;
  if (order.status === "cancelled") {
    return [
      { label: "Order placed", state: "done", at: order.createdAt },
      { label: "Cancelled", state: "cancelled", at: when("status:cancelled", "payment:failed", "payment-expired") ?? order.updatedAt },
    ];
  }
  const reached = SEQUENCE.findIndex((s) => s.status === order.status);
  const waiting =
    order.paymentStatus === "awaiting" || order.paymentStatus === "failed"
      ? "Waiting for payment"
      : order.paymentStatus === "review"
        ? "Checking your payment"
        : "Waiting for us to confirm";
  return SEQUENCE.map(({ status, label }, i) => ({
    label,
    state: i < reached || order.status === "delivered" ? "done" : i === reached ? "current" : "upcoming",
    at: i === 0 ? order.createdAt : i <= reached ? when(`status:${status}`) : null,
    note: i === reached && status === "pending" ? waiting : undefined,
  }));
}

const dateTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Dhaka", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", hour12: true,
});

export const formatWhen = (iso: string) => dateTime.format(new Date(iso));
