/**
 * Tells the owner on WhatsApp what was ordered, through CallMeBot. The number and key live only in
 * the server's environment. The message carries no customer details, since a third party relays it.
 */
import { after } from "next/server";
import { claimEvent, releaseEvent } from "./orders";
import type { Order } from "./types";

const SENT = "owner-notified";

export function orderMessage(order: Order): string {
  const items = order.items.map((i) => `${i.name}${i.variantName ? ` (${i.variantName})` : ""} x ${i.qty}`);
  return [`New order ${order.id}`, ...items].join("\n");
}

/** Accepts 01XXXXXXXXX or a number with a country code. */
const international = (value: string) => `+${value.replace(/\D/g, "").replace(/^0/, "880")}`;

/** Sends once per order. Never throws: a missed message must not break an order. */
export async function notifyOwner(order: Order): Promise<void> {
  const number = process.env.ORDER_WHATSAPP_NUMBER;
  const apikey = process.env.CALLMEBOT_API_KEY;
  if (!number || !apikey) return;
  try {
    if (!(await claimEvent(order.id, SENT))) return;
    const url = new URL("https://api.callmebot.com/whatsapp.php");
    url.search = new URLSearchParams({ phone: international(number), text: orderMessage(order), apikey }).toString();
    const sent = await fetch(url, { signal: AbortSignal.timeout(10_000) }).then((r) => r.ok, () => false);
    if (!sent) {
      // The address holds the number and key, so only the order is logged.
      console.error(`[notify] WhatsApp message for ${order.id} was not accepted`);
      await releaseEvent(order.id, SENT);
    }
  } catch (error) {
    console.error(`[notify] ${order.id}: ${error instanceof Error ? error.name : "failed"}`);
  }
}

/** Sends after the response, so the shopper never waits on WhatsApp. */
export function notifyOwnerLater(order: Order): void {
  try {
    after(() => notifyOwner(order));
  } catch {
    // Outside a request (tests, scripts) there is nothing to wait for.
    void notifyOwner(order);
  }
}
