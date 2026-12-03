"use server";

import { revalidatePath } from "next/cache";
import { changePayment, changeStatus } from "@/lib/admin/order-actions";
import { requireAdmin } from "@/lib/admin/session";
import { OrderError } from "@/lib/orders";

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
