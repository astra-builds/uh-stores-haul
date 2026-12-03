import { beforeEach, describe, expect, it, vi } from "vitest";
import { placeOrder } from "@/app/actions/checkout";
import { quoteCart } from "@/app/actions/quote";
import { MAX_ATTEMPTS_PER_CLIENT } from "@/lib/admin/auth-store";
import { signIn } from "@/lib/admin/session";
import { getProduct } from "@/lib/catalog";
import { db } from "@/lib/db";
import { confirmGatewayPayment, createOrder, failGatewayPayment, getOrder, holdGatewayPayment, orderEvents, startGatewayAttempt } from "@/lib/orders";
import { readCallback } from "@/lib/payments/callbacks";
import { beginPayment, settleSuccess } from "@/lib/payments/verify";
import { checkoutSchema } from "@/lib/validation";
import { ADMIN_ENV, useTestStore } from "./admin-helpers";

let forwardedFor = "";
vi.mock("next/headers", () => ({
  headers: async () => new Headers(forwardedFor ? { "x-forwarded-for": forwardedFor } : {}),
  cookies: async () => ({ get: () => undefined, set: () => {} }),
}));

useTestStore();
beforeEach(() => {
  forwardedFor = "";
});

const BAG = "buckle-saddle-bag--0";
let key = 0;
const input = (over: Record<string, unknown> = {}) => ({
  customerName: "Test Shopper",
  phone: `017${String(10_000_000 + ++key)}`,
  district: "Dhaka",
  zone: "dhaka",
  address: "House 1, Road 2, Dhanmondi",
  paymentMethod: "cod",
  lines: [{ variantId: BAG, qty: 1 }],
  idempotencyKey: `guard-key-${key}`,
  ...over,
});

const onlineOrder = async (qty: number) => {
  process.env.SSLCZ_STORE_ID = "testbox";
  process.env.SSLCZ_STORE_PASSWORD = "qwerty";
  const order = await createOrder(checkoutSchema.parse(input({ paymentMethod: "sslcommerz", lines: [{ variantId: BAG, qty }] })));
  return startGatewayAttempt(order.id);
};
const stock = async () => (await getProduct("buckle-saddle-bag"))!.variants[0].stock;

describe("rate limits", () => {
  it("cannot be escaped at sign-in by inventing the first forwarded address", async () => {
    const answers: (string | null)[] = [];
    for (let i = 0; i <= MAX_ATTEMPTS_PER_CLIENT; i++) {
      forwardedFor = `10.0.0.${i}, 203.0.113.9`;
      answers.push(await signIn("wrong-password"));
    }
    expect(answers.at(-1)).toMatch(/Too many/);
    forwardedFor = "198.51.100.1";
    expect(await signIn(ADMIN_ENV.ADMIN_PASSWORD)).toBeNull();
  });

  it("stops one connection from emptying the shelves with invented phone numbers", async () => {
    forwardedFor = "203.0.113.20";
    const results = [];
    for (let i = 0; i < 13; i++) results.push(await placeOrder(input({ lines: [{ variantId: "pearl-link-bracelet--0", qty: 1 }] }), 520));
    expect(results.filter((r) => r.ok)).toHaveLength(12);
    expect(results.at(-1)).toMatchObject({ ok: false, message: expect.stringContaining("connection") });
    forwardedFor = "203.0.113.21";
    expect((await placeOrder(input({ lines: [{ variantId: "pearl-link-bracelet--0", qty: 1 }] }), 520)).ok).toBe(true);
  });
});

describe("abandoned online orders", () => {
  it("give their stock back when someone looks at the shop", async () => {
    const order = await onlineOrder(8);
    expect(await stock()).toBe(0);
    await (await db()).execute({ sql: "UPDATE orders SET updated_at = ? WHERE id = ?", args: ["2000-01-01T00:00:00.000Z", order.id] });
    expect(await quoteCart([{ variantId: BAG, qty: 1 }])).toHaveLength(1);
    expect(await stock()).toBe(8);
    expect((await getOrder(order.id))!.paymentStatus).toBe("failed");
  });
});

describe("gateway money", () => {
  it("notes a second charge even when the gateway calls it risky", async () => {
    const order = await onlineOrder(1);
    await confirmGatewayPayment({ tranId: order.gatewayTranId!, amount: order.total, reference: "BANK1" });
    await holdGatewayPayment({ tranId: order.gatewayTranId!, reference: "BANK2", reason: "Gateway risk level 1" });
    await holdGatewayPayment({ tranId: order.gatewayTranId!, reference: "BANK2", reason: "Gateway risk level 1" });
    const duplicates = (await orderEvents(order.id)).filter((e) => e.kind === "payment-duplicate");
    expect(duplicates.map((e) => e.detail)).toEqual(["BANK2"]);
    expect((await getOrder(order.id))!.paymentStatus).toBe("paid");
  });

  it("cannot revive a released order at an old price or for a hidden item", async () => {
    const order = await onlineOrder(1);
    await failGatewayPayment(order.gatewayTranId!, "declined");
    const client = await db();
    await client.execute("UPDATE products SET price = price + 500 WHERE slug = 'buckle-saddle-bag'");
    await expect(startGatewayAttempt(order.id)).rejects.toThrow(/price of .* has changed/);
    await client.execute("UPDATE products SET price = price - 500, active = 0 WHERE slug = 'buckle-saddle-bag'");
    await expect(startGatewayAttempt(order.id)).rejects.toThrow(/no longer sold/);
    await client.execute("UPDATE products SET active = 1 WHERE slug = 'buckle-saddle-bag'");
    expect((await startGatewayAttempt(order.id)).paymentStatus).toBe("awaiting");
  });

  it("is never taken or trusted as paid once online payment is switched off", async () => {
    const order = await onlineOrder(1);
    vi.stubEnv("NODE_ENV", "production");
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({
      APIConnect: "DONE", status: "VALID", tran_id: order.gatewayTranId, amount: String(order.total),
      currency: "BDT", currency_type: "BDT", risk_level: "0", bank_tran_id: "SANDBOX1",
    })));
    try {
      expect((await beginPayment(order)).kind).toBe("blocked");
      expect((await settleSuccess({ tranId: order.gatewayTranId!, valId: "V1" })).result).toBe("review");
    } finally {
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
    }
  });

  it("reads small callbacks and drops oversized ones that hide their length", async () => {
    const post = (body: string) => {
      const stream = new Blob([body]).stream();
      return new Request("https://shop.example/ipn", {
        method: "POST", body: stream, duplex: "half", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      } as RequestInit);
    };
    expect(await readCallback(post("tran_id=abc&val_id=v&status=valid"))).toEqual({ tranId: "abc", valId: "v", status: "VALID" });
    expect((await readCallback(post(`tran_id=abc&pad=${"a".repeat(100_000)}`))).tranId).toBe("");
  });
});
