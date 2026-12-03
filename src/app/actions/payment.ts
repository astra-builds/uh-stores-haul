"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getOrderByToken } from "@/lib/orders";
import { beginPayment, reconcileOrder } from "@/lib/payments/verify";
import type { Order } from "@/lib/types";

export type PaymentActionState = { message: string };

const NOT_FOUND = { message: "This order link is not valid. Use the tracking page to find your order." };

async function orderFrom(form: FormData) {
  const id = form.get("orderId");
  const token = form.get("token");
  if (typeof id !== "string" || typeof token !== "string") return null;
  return getOrderByToken(id.slice(0, 20), token.slice(0, 80));
}

/** "Pay now" or "Try payment again". */
async function pay(order: Order): Promise<PaymentActionState> {
  const payment = await beginPayment(order);
  if (payment.kind === "redirect") redirect(payment.url);
  revalidatePath(`/order/${order.id}`);
  if (payment.kind === "blocked") return { message: payment.message };
  return { message: "Your payment status is shown above. No new payment is needed." };
}

/** "Check payment status": asks SSLCommerz directly, for when its notification has not reached us. */
async function check(order: Order): Promise<PaymentActionState> {
  const { result } = await reconcileOrder(order);
  revalidatePath(`/order/${order.id}`);
  switch (result) {
    case "paid":
      return { message: "Payment received. Thank you." };
    case "review":
      return { message: "SSLCommerz has a payment for this order. We will check it by hand." };
    case "pending":
      return { message: "Your bank is still processing the payment. Check again in a few minutes." };
    case "unreachable":
      return { message: "We could not reach the payment service. Your order is saved. Try again in a few minutes." };
    default:
      return { message: "SSLCommerz has no completed payment for this order yet." };
  }
}

/** The two buttons on an unpaid online order. The order's token is what allows either. */
export async function orderPayment(_previous: PaymentActionState, form: FormData): Promise<PaymentActionState> {
  const id = form.get("orderId");
  const token = form.get("token");
  const order = typeof id === "string" && typeof token === "string" ? await getOrderByToken(id.slice(0, 20), token.slice(0, 80)) : null;
  if (!order) return { message: "This order link is not valid. Use the tracking page to find your order." };
  if (order.paymentMethod !== "sslcommerz") return { message: "This order does not use online payment." };
  return form.get("intent") === "check" ? check(order) : pay(order);
}
