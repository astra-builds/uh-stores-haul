"use server";

import { revalidatePath } from "next/cache";
import { changePayment, changeStatus } from "@/lib/admin/order-actions";
import { requireAdmin } from "@/lib/admin/session";
import { OrderError, getOrder } from "@/lib/orders";
import { reconcileOrder } from "@/lib/payments/verify";

export type ActionState = { error?: string };

const field = (data: FormData, key: string) => {
  const value = data.get(key);
  return typeof value === "string" ? value : "";
};

async function attempt(work: () => Promise<unknown>): Promise<ActionState> {
  try {
    await work();
    return {};
  } catch (error) {
    if (!(error instanceof OrderError)) throw error;
    return { error: error.message };
  } finally {
    // Refresh even after a refusal, so a stale page catches up.
    revalidatePath("/", "layout");
  }
}

export async function changeStatusAction(_previous: ActionState, data: FormData): Promise<ActionState> {
  await requireAdmin();
  return attempt(() => changeStatus(field(data, "id"), field(data, "from"), field(data, "to")));
}

export async function changePaymentAction(_previous: ActionState, data: FormData): Promise<ActionState> {
  await requireAdmin();
  return attempt(() => changePayment(field(data, "id"), field(data, "from"), field(data, "action"), field(data, "note")));
}

/** Asks SSLCommerz directly, for when a payment notification never arrived. */
export async function checkGatewayAction(_previous: ActionState, data: FormData): Promise<ActionState> {
  await requireAdmin();
  return attempt(async () => {
    const order = await getOrder(field(data, "id"));
    if (!order || order.paymentMethod !== "sslcommerz") throw new OrderError("This order does not use online payment.");
    const { result } = await reconcileOrder(order);
    if (result === "unreachable") throw new OrderError("SSLCommerz did not answer. Try again in a few minutes.");
    if (result === "pending") throw new OrderError("SSLCommerz is still processing this payment. Check again shortly.");
    if (result !== "paid" && result !== "review") throw new OrderError("SSLCommerz has no new completed payment for this order.");
  });
}
