/**
 * Decides what a payment callback really means. Nothing posted to us is believed: it only names a
 * transaction, which we then look up at SSLCommerz ourselves.
 */
import {
  OrderError, confirmGatewayPayment, failGatewayPayment, gatewayConfigured, getOrder, getOrderByTranId,
  holdGatewayPayment, orderEvents, startGatewayAttempt,
} from "@/lib/orders";
import { notifyOwnerLater } from "@/lib/notify";
import type { Order } from "@/lib/types";
import { GatewayError, createSession, queryTransactions, validateTransaction, type GatewayRecord } from "./sslcommerz";

export type SettleResult =
  /** Money confirmed. */
  | "paid"
  /** Money may have moved; the owner has to look. */
  | "review"
  /** Recorded as not paid and the stock released. */
  | "failed"
  /** The bank has not decided yet. */
  | "pending"
  /** The claim did not survive checking. */
  | "rejected"
  /** No order has that transaction ID. */
  | "unknown"
  /** SSLCommerz could not be asked. */
  | "unreachable"
  /** Nothing to do. */
  | "unchanged";

export type Settlement = { result: SettleResult; order: Order | null };

const isValid = (record: GatewayRecord) => record.status === "VALID" || record.status === "VALIDATED";
const MAX_ATTEMPTS_CHECKED = 6;

function resultFor(order: Order): SettleResult {
  if (order.paymentStatus === "paid") return "paid";
  if (order.paymentStatus === "review") return "review";
  return "unchanged";
}

/** Applies a record that came straight from SSLCommerz to the order that owns `tranId`. */
async function apply(record: GatewayRecord, tranId: string, order: Order): Promise<Settlement> {
  if (!isValid(record) || record.tranId !== tranId) return { result: "rejected", order };
  const amount = Number(record.amount);
  if (!Number.isFinite(amount) || amount <= 0) return { result: "rejected", order };
  const reference = record.bankTranId || record.valId || tranId;
  const currencies = [record.currency, record.currencyType].filter(Boolean);

  let reason = "";
  if (!gatewayConfigured()) {
    // For example sandbox money reaching a live site that still holds orders from testing.
    reason = "Online payment is not switched on for real money here";
  } else if (!currencies.length || currencies.some((c) => c !== "BDT")) {
    reason = `Gateway currency ${currencies.join("/") || "missing"}, expected BDT`;
  } else if (record.riskLevel !== "0") {
    reason = `Gateway risk level ${record.riskLevel || "missing"}`;
  }

  const updated = reason
    ? await holdGatewayPayment({ tranId, reference, reason })
    : await confirmGatewayPayment({ tranId, amount, reference });
  // Online orders are announced once money is in (or needs checking), not while the shopper is still paying.
  notifyOwnerLater(updated);
  return { result: resultFor(updated), order: updated };
}

async function settle(work: () => Promise<Settlement>, order: Order): Promise<Settlement> {
  try {
    return await work();
  } catch (error) {
    if (!(error instanceof GatewayError)) throw error;
    console.error(`[sslcommerz] ${order.id}: ${error.message}`);
    return { result: "unreachable", order };
  }
}

/** A success redirect or a VALID notification arrived. */
export async function settleSuccess(input: { tranId: string; valId: string }): Promise<Settlement> {
  const order = input.tranId ? await getOrderByTranId(input.tranId) : null;
  if (!order) return { result: "unknown", order: null };
  return settle(async () => {
    if (input.valId) return apply(await validateTransaction(input.valId), input.tranId, order);
    const paid = (await queryTransactions(input.tranId)).find(isValid);
    return paid ? apply(paid, input.tranId, order) : { result: "rejected", order };
  }, order);
}

/**
 * A fail or cancel callback arrived. Anyone can send one, so the order is only released after
 * SSLCommerz confirms there is no successful or undecided transaction behind it.
 */
export async function settleFailure(input: { tranId: string; reason: string }): Promise<Settlement> {
  const order = input.tranId ? await getOrderByTranId(input.tranId) : null;
  if (!order) return { result: "unknown", order: null };
  // A callback for an earlier attempt, or for a payment already decided, changes nothing.
  if (order.gatewayTranId !== input.tranId || order.paymentStatus !== "awaiting") return { result: "unchanged", order };
  return settle(async () => {
    const records = await queryTransactions(input.tranId);
    const paid = records.find(isValid);
    if (paid) return apply(paid, input.tranId, order);
    if (records.some((r) => r.status === "PENDING")) return { result: "pending", order };
    const updated = (await failGatewayPayment(input.tranId, input.reason)) ?? order;
    return { result: updated.paymentStatus === "failed" ? "failed" : "unchanged", order: updated };
  }, order);
}

/**
 * Asks SSLCommerz about every attempt made for an order. This catches money that arrived while no
 * callback reached us, and runs before any new attempt so nobody is charged twice.
 */
export async function reconcileOrder(order: Order): Promise<Settlement> {
  const attempts = (await orderEvents(order.id))
    .filter((e) => e.kind === "payment-started" && e.detail)
    .map((e) => e.detail!)
    .reverse()
    .slice(0, MAX_ATTEMPTS_CHECKED);
  return settle(async () => {
    let pending = false;
    for (const tranId of attempts) {
      const records = await queryTransactions(tranId);
      const paid = records.find(isValid);
      if (paid) return apply(paid, tranId, order);
      pending ||= records.some((r) => r.status === "PENDING");
    }
    return { result: pending ? "pending" : "unchanged", order: (await getOrder(order.id)) ?? order };
  }, order);
}

export type PaymentStart =
  | { kind: "redirect"; url: string }
  /** No new payment is needed or allowed; the order page explains where it stands. */
  | { kind: "settled" }
  | { kind: "blocked"; message: string };

/** Sends the shopper to SSLCommerz, for a new order or another try at an unpaid one. */
export async function beginPayment(order: Order): Promise<PaymentStart> {
  if (order.paymentMethod !== "sslcommerz") return { kind: "settled" };
  if (!["awaiting", "failed"].includes(order.paymentStatus)) return { kind: "settled" };
  if (!gatewayConfigured()) return { kind: "blocked", message: "Online payment is not available right now. Message us about this order." };

  const earlier = await reconcileOrder(order);
  if (earlier.result === "paid" || earlier.result === "review") return { kind: "settled" };
  if (earlier.result === "pending") {
    return { kind: "blocked", message: "Your last payment is still being processed. Check again in a few minutes before paying again." };
  }
  const unreachable: PaymentStart = {
    kind: "blocked",
    message: "We could not reach the payment service. Your order is saved. Try again in a few minutes.",
  };
  if (earlier.result === "unreachable") return unreachable;

  try {
    const attempt = await startGatewayAttempt(order.id);
    return { kind: "redirect", url: await createSession(attempt) };
  } catch (error) {
    if (error instanceof OrderError) return { kind: "blocked", message: error.message };
    if (!(error instanceof GatewayError)) throw error;
    console.error(`[sslcommerz] ${order.id}: ${error.message}`);
    return unreachable;
  }
}
