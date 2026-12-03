import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getProduct } from "@/lib/catalog";
import { db, resetDbForTests } from "@/lib/db";
import { formatBDT } from "@/lib/money";
import {
  GATEWAY_HOLD_MINUTES, OrderError, confirmGatewayPayment, createOrder, failGatewayPayment, findOrderForTracking,
  gatewayConfigured, getOrderByToken, releaseStaleGatewayOrders, setOrderStatus, startGatewayAttempt,
} from "@/lib/orders";
import { saveSettings } from "@/lib/settings";
import { checkoutSchema, normalisePhone, type CheckoutInput } from "@/lib/validation";

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "uh-test-"));
  process.env.DATABASE_URL = `file:${join(dir, "store.db")}`;
  process.env.SSLCZ_STORE_ID = "testbox";
  process.env.SSLCZ_STORE_PASSWORD = "qwerty";
  resetDbForTests();
});
afterEach(() => {
  resetDbForTests();
  rmSync(dir, { recursive: true, force: true });
});

const BAG = "buckle-saddle-bag--0";
let key = 0;
const input = (over: Partial<CheckoutInput> = {}) =>
  checkoutSchema.parse({
    customerName: "Test Shopper",
    phone: "01712-345678",
    district: "Dhaka",
    zone: "dhaka",
    address: "House 1, Road 2, Dhanmondi",
    paymentMethod: "cod",
    lines: [{ variantId: BAG, qty: 2 }],
    idempotencyKey: `test-key-${++key}`,
    ...over,
  });

const stockOf = async () => (await getProduct("buckle-saddle-bag"))!.variants[0].stock;

describe("money and phone numbers", () => {
  it("groups taka the South Asian way", () => expect(formatBDT(145000)).toBe("৳1,45,000"));
  it("normalises Bangladeshi mobiles", () => {
    expect(normalisePhone("+880 1712-345678")).toBe("01712345678");
    expect(normalisePhone("8801912345678")).toBe("01912345678");
    expect(normalisePhone("01212345678")).toBeNull();
    expect(normalisePhone("12345")).toBeNull();
  });
});

describe("placing orders", () => {
  it("prices from the database, adds delivery and takes stock", async () => {
    const before = await stockOf();
    const order = await createOrder(input());
    expect(order.subtotal).toBe(2900);
    expect(order.deliveryFee).toBe(70);
    expect(order.total).toBe(2970);
    expect(order.paymentStatus).toBe("unpaid");
    expect(await stockOf()).toBe(before - 2);
  });

  it("never oversells and rolls back the whole order", async () => {
    const before = await stockOf();
    const lines = [{ variantId: "pearl-link-bracelet--0", qty: 1 }, { variantId: BAG, qty: 9 }];
    await expect(createOrder(input({ lines }))).rejects.toBeInstanceOf(OrderError);
    expect(await stockOf()).toBe(before);
    expect((await getProduct("pearl-link-bracelet"))!.variants[0].stock).toBe(15);
  });

  it("returns the same order for a double submit", async () => {
    const data = input();
    const [a, b] = await Promise.all([createOrder(data), createOrder(data)]);
    expect(a.id).toBe(b.id);
    expect(await stockOf()).toBe(6);
  });

  it("hides bKash until the owner adds a number, then refuses a reused transaction ID", async () => {
    await expect(createOrder(input({ paymentMethod: "bkash", trxId: "ABC123XYZ9" }))).rejects.toThrow(/not available/);
    await saveSettings({ bkashNumber: "01700000000" });
    const first = await createOrder(input({ paymentMethod: "bkash", trxId: "abc123xyz9" }));
    expect(first.paymentStatus).toBe("review");
    await expect(createOrder(input({ paymentMethod: "bkash", trxId: "ABC123XYZ9" }))).rejects.toThrow(/already/);
  });

  it("only shows an order to someone with its token or phone", async () => {
    const order = await createOrder(input());
    expect(await getOrderByToken(order.id, "wrong")).toBeNull();
    expect((await getOrderByToken(order.id, order.accessToken))?.id).toBe(order.id);
    expect(await findOrderForTracking(order.id, "01999999999")).toBeNull();
    expect((await findOrderForTracking(order.id.toLowerCase(), "01712345678"))?.id).toBe(order.id);
  });

  it("returns stock on cancel and marks cash collected on delivery", async () => {
    const before = await stockOf();
    const order = await createOrder(input());
    await setOrderStatus(order.id, "cancelled");
    expect(await stockOf()).toBe(before);
    await setOrderStatus(order.id, "confirmed");
    expect(await stockOf()).toBe(before - 2);
    expect((await setOrderStatus(order.id, "delivered")).paymentStatus).toBe("paid");
  });
});

describe("online payment safety in production", () => {
  const env = process.env as Record<string, string | undefined>;
  const saved = { ...env };
  afterEach(() => {
    for (const key of ["NODE_ENV", "SITE_URL", "SSLCZ_LIVE", "SSLCZ_ALLOW_SANDBOX"]) {
      if (saved[key] === undefined) delete env[key];
      else env[key] = saved[key];
    }
  });
  const offered = (vars: Record<string, string>) => {
    Object.assign(env, { NODE_ENV: "production", SITE_URL: "", SSLCZ_LIVE: "false", SSLCZ_ALLOW_SANDBOX: "false" }, vars);
    return gatewayConfigured();
  };

  it("hides test mode unless a test site opts in", () => {
    expect(offered({ SITE_URL: "https://shop.example" })).toBe(false);
    expect(offered({ SITE_URL: "https://shop.example", SSLCZ_ALLOW_SANDBOX: "true" })).toBe(true);
  });

  it("needs a public https address when live", () => {
    expect(offered({ SSLCZ_LIVE: "true" })).toBe(false);
    expect(offered({ SSLCZ_LIVE: "true", SITE_URL: "http://localhost:3000" })).toBe(false);
    expect(offered({ SSLCZ_LIVE: "true", SITE_URL: "https://shop.example" })).toBe(true);
  });
});

describe("a changed retry", () => {
  it("says the first order went through instead of silently dropping the changes", async () => {
    const data = input();
    const first = await createOrder(data);
    await expect(createOrder({ ...data, lines: [{ variantId: BAG, qty: 3 }] })).rejects.toThrow(first.id);
  });
});

describe("online payment", () => {
  const online = async () => startGatewayAttempt((await createOrder(input({ paymentMethod: "sslcommerz" }))).id);

  it("marks paid once, even when told twice", async () => {
    const order = await online();
    const pay = { tranId: order.gatewayTranId!, amount: order.total, reference: "BANK1" };
    expect((await confirmGatewayPayment(pay)).paymentStatus).toBe("paid");
    expect((await confirmGatewayPayment(pay)).paymentStatus).toBe("paid");
    expect(await stockOf()).toBe(6);
    expect((await failGatewayPayment(order.gatewayTranId!, "late"))?.paymentStatus).toBe("paid");
  });

  it("holds an underpayment for review", async () => {
    const order = await online();
    const result = await confirmGatewayPayment({ tranId: order.gatewayTranId!, amount: 10, reference: "x" });
    expect(result.paymentStatus).toBe("review");
  });

  it("releases stock on failure and takes it back on retry", async () => {
    const order = await online();
    await failGatewayPayment(order.gatewayTranId!, "declined");
    expect(await stockOf()).toBe(8);
    const retry = await startGatewayAttempt(order.id);
    expect(retry.gatewayTranId).not.toBe(order.gatewayTranId);
    expect(await stockOf()).toBe(6);
    const paid = await confirmGatewayPayment({ tranId: order.gatewayTranId!, amount: order.total, reference: "first-attempt" });
    expect(paid.paymentStatus).toBe("paid");
  });

  it("expires abandoned payments but still honours a late success", async () => {
    const order = await online();
    const old = new Date(Date.now() - (GATEWAY_HOLD_MINUTES + 1) * 60_000).toISOString();
    await (await db()).execute({ sql: "UPDATE orders SET updated_at = ? WHERE id = ?", args: [old, order.id] });
    expect(await releaseStaleGatewayOrders()).toBe(1);
    expect(await stockOf()).toBe(8);
    const paid = await confirmGatewayPayment({ tranId: order.gatewayTranId!, amount: order.total, reference: "late" });
    expect(paid.status).toBe("pending");
    expect(await stockOf()).toBe(6);
  });

  it("will not let an unpaid online order be sent out", async () => {
    const order = await online();
    await expect(setOrderStatus(order.id, "confirmed")).rejects.toThrow(/not finished/);
  });

  it("does not let a shopper revive an order the owner cancelled", async () => {
    const order = await online();
    await setOrderStatus(order.id, "cancelled");
    await expect(startGatewayAttempt(order.id)).rejects.toThrow(/cancelled/);
  });
});
