"use server";

import { headers } from "next/headers";
import { createLimiter } from "@/app/(store)/track/limit";
import type { CartLine } from "@/components/cart/cart-store";
import type { CheckoutErrors, CheckoutField, PlaceOrderResult } from "@/components/checkout/fields";
import { quoteCart } from "@/app/actions/quote";
import { clientAddress } from "@/lib/client-address";
import { deliveryFee } from "@/lib/delivery";
import { formatBDT } from "@/lib/money";
import { notifyOwnerLater } from "@/lib/notify";
import { OrderError, createOrder } from "@/lib/orders";
import { beginPayment } from "@/lib/payments/verify";
import { getSettings } from "@/lib/settings";
import { checkoutSchema, type CheckoutData } from "@/lib/validation";

const FIX_FIELDS = "Check the highlighted fields, then place the order again.";

/**
 * An unpaid order holds stock, and a script can invent any phone number, so one connection is limited
 * too. Generous, because mobile networks put many people behind one address.
 */
const HOUR = 60 * 60_000;
const ordersByAddress = createLimiter({ max: 12, windowMs: HOUR });
const piecesByAddress = createLimiter({ max: 120, windowMs: HOUR });
const TOO_MANY = "Too many orders have come from this connection in the last hour. Try again later, or message us to place it.";

/** Counts this order against the visitor's connection, or says there is no room left for it. */
async function takeOrderAllowance(data: CheckoutData): Promise<boolean> {
  // `headers()` throws where there is no request, for example in tests of this action.
  const address = await (async () => clientAddress(await headers()))().catch(() => null);
  if (!address) return true;
  const pieces = data.lines.reduce((sum, l) => sum + l.qty, 0);
  if (ordersByAddress.room(address) < 1 || piecesByAddress.room(address) < pieces) return false;
  ordersByAddress.record(address);
  piecesByAddress.record(address, pieces);
  return true;
}

function readErrors(input: Record<string, unknown>) {
  const parsed = checkoutSchema.safeParse(input);
  if (parsed.success) return { data: parsed.data, errors: null };
  const errors: CheckoutErrors = {};
  for (const issue of parsed.error.issues) {
    const field = String(issue.path[0] ?? "lines") as CheckoutField;
    errors[field] ??= field === "lines" && input.lines && (input.lines as unknown[]).length
      ? "Check the quantities in your bag. You can order up to 10 of one item."
      : issue.message;
  }
  // The schema only checks the transaction ID once everything else passes; report it in the same round.
  const manual = input.paymentMethod === "bkash" || input.paymentMethod === "nagad";
  if (manual && !/^[A-Za-z0-9]{8,20}$/.test(String(input.trxId ?? ""))) {
    errors.trxId ??= "Enter the transaction ID from your payment message.";
  }
  return { data: null, errors };
}

/** The shopper agreed to a total. If prices or charges moved since, ask again before ordering. */
async function priceChange(data: CheckoutData, shownTotal: number): Promise<{ total: number; lines: CartLine[] } | null> {
  const lines = await quoteCart(data.lines);
  const complete = data.lines.every((wanted) => lines.some((l) => l.variantId === wanted.variantId && l.qty === wanted.qty));
  // Missing stock is reported by createOrder, which also knows when this is a repeat of a placed order.
  if (!complete) return null;
  const total = lines.reduce((sum, l) => sum + l.price * l.qty, 0) + deliveryFee(data.zone, await getSettings());
  return total === shownTotal ? null : { total, lines };
}

export async function placeOrder(input: unknown, shownTotal: number): Promise<PlaceOrderResult> {
  const raw = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  // People paste transaction IDs with spaces in them.
  const cleaned = { ...raw, trxId: typeof raw.trxId === "string" ? raw.trxId.replace(/\s+/g, "") : undefined };
  const { data, errors } = readErrors(cleaned);
  if (!data) return { ok: false, message: errors.lines ?? FIX_FIELDS, errors };

  try {
    const changed = await priceChange(data, shownTotal);
    if (changed) {
      const paidAhead = data.paymentMethod === "bkash" || data.paymentMethod === "nagad";
      return {
        ok: false,
        errors: {},
        lines: changed.lines,
        message: `The total is now ${formatBDT(changed.total)} because a price or delivery charge changed. Check the summary, then place the order again.${paidAhead ? " If you already sent money, message us with your transaction ID." : ""}`,
      };
    }

    if (!(await takeOrderAllowance(data))) return { ok: false, errors: {}, message: TOO_MANY };

    const order = await createOrder(data);
    const result = { ok: true as const, orderPath: `/order/${order.id}?t=${encodeURIComponent(order.accessToken)}` };
    if (order.paymentMethod !== "sslcommerz") {
      notifyOwnerLater(order);
      return { ...result, payUrl: null };
    }
    // The order exists from here on. If the gateway fails, its page offers another try.
    try {
      const payment = await beginPayment(order);
      return { ...result, payUrl: payment.kind === "redirect" ? payment.url : null };
    } catch (error) {
      console.error(`[checkout] could not start payment for ${order.id}`, error);
      return { ...result, payUrl: null };
    }
  } catch (error) {
    if (error instanceof OrderError) {
      const field = error.field as CheckoutField | undefined;
      return {
        ok: false,
        message: error.message,
        errors: field ? { [field]: error.message } : {},
        lines: field === "lines" ? await quoteCart(data.lines) : undefined,
      };
    }
    console.error("[checkout] order failed", error);
    return {
      ok: false,
      errors: {},
      message: "Something went wrong on our side and we could not confirm your order. Press the button again; you will not get two orders.",
    };
  }
}
