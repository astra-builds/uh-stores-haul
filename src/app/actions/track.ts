"use server";

import { headers } from "next/headers";
import { byAddress, byTarget } from "@/app/(store)/track/limit";
import { normaliseOrderId, toTrackView, type TrackState } from "@/components/checkout/track-view";
import { findOrderForTracking, orderEvents } from "@/lib/orders";
import { normalisePhone } from "@/lib/validation";

export async function trackOrder(_previous: TrackState, form: FormData): Promise<TrackState> {
  const read = (name: string) => String(form.get(name) ?? "").slice(0, 40);
  const values = { orderId: read("orderId"), phone: read("phone") };
  const id = normaliseOrderId(values.orderId);
  const phone = normalisePhone(values.phone);

  const errors: TrackState["errors"] = {};
  if (!id) errors.orderId = "Enter the order number from your confirmation, like UH-7K2M9Q.";
  if (!phone) errors.phone = "Enter the mobile number used for the order, like 01712345678.";
  if (!id || !phone) return { values, errors, message: "", view: null };

  // The proxy in front of the app appends the real address last; earlier entries can be typed by anyone.
  const address = (await headers()).get("x-forwarded-for")?.split(",").at(-1)?.trim() || "unknown";
  const targets = [`order:${id}`, `phone:${phone}`];
  if (byAddress.blocked(address) || targets.some((t) => byTarget.blocked(t))) {
    return { values, errors: {}, message: "Too many tries. Wait ten minutes, then try again, or message us.", view: null };
  }
  byAddress.record(address);

  const order = await findOrderForTracking(id, phone);
  if (!order) {
    targets.forEach((t) => byTarget.record(t));
    return {
      values,
      errors: {},
      message: "No order matches that number and mobile. Check both and try again.",
      view: null,
    };
  }
  return { values, errors: {}, message: "", view: toTrackView(order, await orderEvents(order.id)) };
}
