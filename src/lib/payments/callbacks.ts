/**
 * Shared handling for the four addresses SSLCommerz posts to. They are public, so each one treats
 * the form data as a hint and leaves the decision to verify.ts.
 */
import { siteUrl } from "@/lib/site";
import type { Order } from "@/lib/types";
import { settleFailure, settleSuccess, type Settlement } from "./verify";

export type Callback = { tranId: string; valId: string; status: string };

const MAX_BODY_BYTES = 32_000;

export async function readCallback(request: Request): Promise<Callback> {
  const empty = { tranId: "", valId: "", status: "" };
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return empty;
  try {
    const form = await request.formData();
    const field = (name: string) => {
      const value = form.get(name);
      return typeof value === "string" ? value.trim().slice(0, 120) : "";
    };
    return { tranId: field("tran_id"), valId: field("val_id"), status: field("status").toUpperCase() };
  } catch {
    return empty;
  }
}

/**
 * 303 turns the gateway's POST into a GET. The order link, with its token, is only handed to a caller
 * who knows the random transaction ID we gave to SSLCommerz; everyone else lands on tracking.
 */
export function redirectToOrder(order: Order | null): Response {
  const path = order ? `/order/${order.id}?t=${encodeURIComponent(order.accessToken)}` : "/track";
  return new Response(null, {
    status: 303,
    headers: { Location: `${siteUrl()}${path}`, "Cache-Control": "no-store" },
  });
}

/** A browser coming back from the gateway. It always ends on a page, whatever went wrong. */
export async function handleReturn(request: Request, outcome: "success" | "fail" | "cancel"): Promise<Response> {
  const { tranId, valId } = await readCallback(request);
  try {
    const settlement =
      outcome === "success"
        ? await settleSuccess({ tranId, valId })
        : await settleFailure({
            tranId,
            reason: outcome === "cancel" ? "The shopper cancelled at the gateway." : "The gateway reported a failed payment.",
          });
    return redirectToOrder(settlement.order);
  } catch (error) {
    console.error(`[sslcommerz] ${outcome} callback failed`, error);
    return redirectToOrder(null);
  }
}

const IPN_STATUS: Record<Settlement["result"], number> = {
  paid: 200, review: 200, failed: 200, pending: 200, unchanged: 200,
  rejected: 400,
  unknown: 404,
  // Anything but success, so the gateway may send it again.
  unreachable: 503,
};

/** The gateway's own server-to-server notification. The answer never includes order details. */
export async function handleNotification(request: Request): Promise<Response> {
  const { tranId, valId, status } = await readCallback(request);
  try {
    const settlement =
      status === "VALID" || status === "VALIDATED"
        ? await settleSuccess({ tranId, valId })
        : await settleFailure({ tranId, reason: `Gateway notification: ${status.slice(0, 30) || "no status"}.` });
    return Response.json({ result: settlement.result }, { status: IPN_STATUS[settlement.result] });
  } catch (error) {
    console.error("[sslcommerz] notification failed", error);
    return Response.json({ result: "error" }, { status: 500 });
  }
}
