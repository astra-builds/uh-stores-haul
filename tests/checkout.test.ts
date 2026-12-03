import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLimiter } from "@/app/(store)/track/limit";
import { placeOrder } from "@/app/actions/checkout";
import { describeBagChanges } from "@/components/checkout/bag-changes";
import { canPayOnline, cancelledByShop, timeline } from "@/components/checkout/order-copy";
import { normaliseOrderId } from "@/components/checkout/track-view";
import { getProduct } from "@/lib/catalog";
import { resetDbForTests } from "@/lib/db";
import { confirmGatewayPayment, createOrder, failGatewayPayment, getOrder, listOrders, orderEvents, setOrderStatus, startGatewayAttempt } from "@/lib/orders";
import { saveSettings } from "@/lib/settings";
import { checkoutSchema } from "@/lib/validation";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "uh-checkout-"));
  process.env.DATABASE_URL = `file:${join(dir, "store.db")}`;
  process.env.SSLCZ_STORE_ID = "testbox";
  process.env.SSLCZ_STORE_PASSWORD = "qwerty";
  resetDbForTests();
});
afterEach(() => {
  vi.unstubAllGlobals();
  resetDbForTests();
  rmSync(dir, { recursive: true, force: true });
});

const BAG = "buckle-saddle-bag--0";
const form = (over: Record<string, unknown> = {}) => ({
  customerName: "Test Shopper",
  phone: "01712345678",
  email: "",
  district: "Dhaka",
  zone: "dhaka",
  address: "House 1, Road 2, Dhanmondi",
  note: "",
  paymentMethod: "cod",
  trxId: "",
  lines: [{ variantId: BAG, qty: 1 }],
  idempotencyKey: "checkout-key-1",
  ...over,
});
const TOTAL = 1520;

describe("the checkout action", () => {
  it("places an order and gives back its private address", async () => {
    const result = await placeOrder(form(), TOTAL);
    expect(result).toMatchObject({ ok: true, payUrl: null, orderPath: expect.stringMatching(/^\/order\/UH-\w{6}\?t=.{32}$/) });
  });

  it("reports every field problem at once", async () => {
    const result = await placeOrder(form({ customerName: "", phone: "12", paymentMethod: "bkash" }), TOTAL);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(Object.keys(result.errors).sort()).toEqual(["customerName", "phone", "trxId"]);
  });

  it("survives nonsense input", async () => {
    for (const input of [null, "x", 5, {}]) expect((await placeOrder(input, 0)).ok).toBe(false);
  });

  it("asks again when the total moved, without placing the order", async () => {
    await saveSettings({ deliveryDhaka: 90 });
    const result = await placeOrder(form(), TOTAL);
    expect(result).toMatchObject({ ok: false, message: expect.stringContaining("৳1,540") });
    expect((await listOrders()).total).toBe(0);
  });

  it("returns a refreshed bag when stock ran out", async () => {
    const result = await placeOrder(form({ lines: [{ variantId: BAG, qty: 10 }] }), 14570);
    expect(result).toMatchObject({ ok: false, errors: { lines: expect.stringContaining("stock") }, lines: [{ qty: 8 }] });
    expect((await getProduct("buckle-saddle-bag"))!.variants[0].stock).toBe(8);
  });

  it("does not order twice when the same checkout is sent again after the last item went", async () => {
    const data = form({ lines: [{ variantId: BAG, qty: 8 }] });
    const first = await placeOrder(data, 8 * 1450 + 70);
    const second = await placeOrder(data, 8 * 1450 + 70);
    expect(second).toEqual(first);
    expect((await listOrders()).total).toBe(1);
  });

  it("strips spaces from a pasted transaction ID", async () => {
    await saveSettings({ bkashNumber: "01700000000" });
    expect((await placeOrder(form({ paymentMethod: "bkash", trxId: " abc 123 xyz9 " }), TOTAL)).ok).toBe(true);
    expect((await listOrders()).orders[0].trxId).toBe("ABC123XYZ9");
  });

  it("still gives the shopper their order when SSLCommerz is down", async () => {
    vi.stubGlobal("fetch", async () => { throw new TypeError("fetch failed"); });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await placeOrder(form({ paymentMethod: "sslcommerz" }), TOTAL);
    expect(result).toMatchObject({ ok: true, payUrl: null });
    expect((await listOrders()).orders[0].paymentStatus).toBe("awaiting");
  });
});

describe("order status in words", () => {
  const place = async () =>
    startGatewayAttempt((await createOrder(checkoutSchema.parse(form({ paymentMethod: "sslcommerz" })))).id);

  it("offers payment again after a failure but not after the shop cancels", async () => {
    const order = await place();
    await failGatewayPayment(order.gatewayTranId!, "declined");
    const failed = (await getOrder(order.id))!;
    expect(canPayOnline(failed, cancelledByShop(failed, await orderEvents(order.id)))).toBe(true);
    await startGatewayAttempt(order.id);
    const shut = await setOrderStatus(order.id, "cancelled");
    expect(canPayOnline(shut, cancelledByShop(shut, await orderEvents(order.id)))).toBe(false);
  });

  it("marks earlier steps done on the timeline, even skipped ones", async () => {
    const order = await place();
    await confirmGatewayPayment({ tranId: order.gatewayTranId!, amount: order.total, reference: "BANK1" });
    const shipped = await setOrderStatus(order.id, "shipped");
    expect(timeline(shipped, await orderEvents(order.id)).map((s) => s.state)).toEqual(["done", "done", "done", "current", "upcoming"]);
  });
});

describe("small helpers", () => {
  it("reads order numbers however they are typed", () => {
    expect(normaliseOrderId(" uh-7k2m9q ")).toBe("UH-7K2M9Q");
    expect(normaliseOrderId("7K2M9Q")).toBe("UH-7K2M9Q");
    expect(normaliseOrderId("hello")).toBeNull();
  });

  it("says what changed in a bag", () => {
    const line = { variantId: "a", slug: "a", name: "Bag", variantName: null, price: 100, image: "", qty: 3, max: 5 };
    expect(describeBagChanges([line], [])).toEqual([expect.stringContaining("sold out")]);
    expect(describeBagChanges([line], [{ ...line, qty: 1, price: 120 }])).toHaveLength(2);
    expect(describeBagChanges([line], [line])).toEqual([]);
  });

  it("limits repeated guesses and forgets them after the window", () => {
    let time = 0;
    const limiter = createLimiter({ max: 2, windowMs: 1000, now: () => time });
    limiter.record("k");
    limiter.record("k");
    expect(limiter.blocked("k")).toBe(true);
    expect(limiter.blocked("other")).toBe(false);
    time = 1001;
    expect(limiter.blocked("k")).toBe(false);
  });
});
