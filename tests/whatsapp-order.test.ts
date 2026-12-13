import { describe, expect, it } from "vitest";
import { orderLink, orderNumber } from "@/lib/whatsapp-order";

describe("WhatsApp ordering", () => {
  it("writes each item and quantity into the message", () => {
    const url = new URL(orderLink("8801700000000", [{ name: "Saddle Bag", variantName: "Camel", qty: 2 }, { name: "Ring", variantName: null, qty: 1 }]));
    expect(url.pathname).toBe("/8801700000000");
    expect(url.searchParams.get("text")).toBe("Hello UH Store's Haul, I would like to order:\n- Saddle Bag (Camel) x 2\n- Ring x 1");
  });

  it("is off without a number and adds the country code with one", () => {
    delete process.env.ORDER_WHATSAPP_NUMBER;
    expect(orderNumber()).toBe("");
    process.env.ORDER_WHATSAPP_NUMBER = "01700-000000";
    expect(orderNumber()).toBe("8801700000000");
    delete process.env.ORDER_WHATSAPP_NUMBER;
  });
});
