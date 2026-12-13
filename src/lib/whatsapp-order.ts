/**
 * Ordering by WhatsApp chat: when ORDER_WHATSAPP_NUMBER is set, the order buttons open a chat with
 * the shop instead of the checkout. Unset it to bring the checkout back.
 * The number is kept out of the repository, but shoppers do see it once they open the chat.
 */
export function orderNumber(): string {
  return (process.env.ORDER_WHATSAPP_NUMBER ?? "").replace(/\D/g, "").replace(/^0/, "880");
}

export function orderLink(number: string, items: { name: string; variantName: string | null; qty: number }[]): string {
  const lines = items.map((i) => `- ${i.name}${i.variantName ? ` (${i.variantName})` : ""} x ${i.qty}`);
  const text = ["Hello UH Store's Haul, I would like to order:", ...lines].join("\n");
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}
