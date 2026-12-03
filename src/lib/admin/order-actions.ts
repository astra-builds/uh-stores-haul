import { OrderError, getOrder, setOrderStatus, setPaymentStatus } from "../orders";
import { ORDER_STATUSES, type Order, type OrderStatus, type PaymentStatus } from "../types";

/** Which changes make sense for an order, shared by the buttons and the server checks behind them. */

export const NEXT_STEP: Partial<Record<OrderStatus, { to: OrderStatus; label: string }>> = {
  pending: { to: "confirmed", label: "Confirm order" },
  confirmed: { to: "packed", label: "Mark as packed" },
  packed: { to: "shipped", label: "Mark as shipped" },
  shipped: { to: "delivered", label: "Mark as delivered" },
};

/** An online payment still in flight cancels the order if it fails, so only cancelling is safe meanwhile. */
const inFlight = (order: Order) => order.paymentMethod === "sslcommerz" && order.paymentStatus === "awaiting";

export function allowedStatuses(order: Order): OrderStatus[] {
  if (inFlight(order)) return order.status === "cancelled" ? [] : ["cancelled"];
  if (order.status === "cancelled") return ["pending"];
  return ORDER_STATUSES.filter((s) => s !== order.status);
}

export const PAYMENT_ACTIONS = ["received", "not-received", "check-again", "not-collected", "refunded"] as const;
export type PaymentAction = (typeof PAYMENT_ACTIONS)[number];

const PAYMENT_RESULT: Record<PaymentAction, PaymentStatus> = {
  received: "paid",
  "not-received": "failed",
  "check-again": "review",
  "not-collected": "unpaid",
  refunded: "refunded",
};

export function allowedPaymentActions(order: Order): PaymentAction[] {
  const { paymentMethod: method, paymentStatus: state } = order;
  const manual = method === "bkash" || method === "nagad";
  const allowed: Record<PaymentAction, boolean> = {
    // Online payments count only once SSLCommerz confirms them, except an amount mismatch the owner has looked into.
    received: state === "review" || (state === "unpaid" && method === "cod") || (state === "failed" && method !== "sslcommerz"),
    "not-received": state === "review" && method !== "sslcommerz",
    "check-again": state === "paid" && manual,
    "not-collected": state === "paid" && method === "cod",
    refunded: state === "paid" || (state === "review" && method === "sslcommerz"),
  };
  return PAYMENT_ACTIONS.filter((a) => allowed[a]);
}

const STALE = "This order changed since you opened it. Check it, then try again.";

async function load(id: string): Promise<Order> {
  const order = await getOrder(id);
  if (!order) throw new OrderError("Order not found.");
  return order;
}

export async function changeStatus(id: string, from: string, to: string): Promise<Order> {
  const order = await load(id);
  if (order.status !== from) throw new OrderError(STALE);
  if (!allowedStatuses(order).includes(to as OrderStatus)) {
    throw new OrderError(
      inFlight(order)
        ? "The customer has not finished paying online. Wait for the payment, or cancel the order."
        : "That change is not possible for this order.",
    );
  }
  return setOrderStatus(id, to as OrderStatus);
}

export async function changePayment(id: string, from: string, action: string, note?: string): Promise<Order> {
  const order = await load(id);
  if (order.paymentStatus !== from) throw new OrderError(STALE);
  const chosen = allowedPaymentActions(order).find((a) => a === action);
  if (!chosen) throw new OrderError("That payment change is not possible for this order.");
  return setPaymentStatus(id, PAYMENT_RESULT[chosen], note?.trim().slice(0, 300) || undefined);
}
