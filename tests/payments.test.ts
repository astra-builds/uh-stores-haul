import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getProduct } from "@/lib/catalog";
import { resetDbForTests } from "@/lib/db";
import { createOrder, getOrder, orderEvents, setOrderStatus, setPaymentStatus, startGatewayAttempt } from "@/lib/orders";
import { handleNotification, handleReturn } from "@/lib/payments/callbacks";
import { GatewayError, createSession } from "@/lib/payments/sslcommerz";
import { beginPayment, reconcileOrder, settleFailure, settleSuccess } from "@/lib/payments/verify";
import { checkoutSchema } from "@/lib/validation";

const BAG = "buckle-saddle-bag--0";
let dir: string;
let key = 0;

/** What the pretend SSLCommerz knows. Tests change these, the code under test only sees `fetch`. */
let validations: Record<string, Record<string, string>>;
let transactions: Record<string, Record<string, string>[]>;
let down: boolean;
let calls: { url: URL; body: URLSearchParams | null }[];

const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });

async function gateway(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const url = new URL(String(input));
  calls.push({ url, body: init?.body instanceof URLSearchParams ? init.body : null });
  if (down) throw new TypeError("fetch failed");
  if (url.pathname.endsWith("/gwprocess/v4/api.php")) {
    return json({ status: "SUCCESS", GatewayPageURL: "https://sandbox.sslcommerz.com/EasyCheckOut/testsession" });
  }
  if (url.pathname.endsWith("/validationserverAPI.php")) {
    const found = validations[url.searchParams.get("val_id")!];
    return json(found ? { APIConnect: "DONE", ...found } : { APIConnect: "DONE", status: "INVALID_TRANSACTION", tran_id: "" });
  }
  const element = transactions[url.searchParams.get("tran_id")!] ?? [];
  return json({ APIConnect: "DONE", no_of_trans_found: element.length, element });
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "uh-pay-"));
  process.env.DATABASE_URL = `file:${join(dir, "store.db")}`;
  process.env.SSLCZ_STORE_ID = "testbox";
  process.env.SSLCZ_STORE_PASSWORD = "qwerty";
  process.env.SSLCZ_LIVE = "false";
  process.env.SITE_URL = "https://shop.example";
  validations = {};
  transactions = {};
  down = false;
  calls = [];
  vi.stubGlobal("fetch", vi.fn(gateway));
  vi.spyOn(console, "error").mockImplementation(() => {});
  resetDbForTests();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  resetDbForTests();
  rmSync(dir, { recursive: true, force: true });
});

const stock = async () => (await getProduct("buckle-saddle-bag"))!.variants[0].stock;

const place = () =>
  createOrder(
    checkoutSchema.parse({
      customerName: "Test Shopper",
      phone: "01712345678",
      district: "Dhaka",
      zone: "dhaka",
      address: "House 1, Road 2, Dhanmondi",
      paymentMethod: "sslcommerz",
      lines: [{ variantId: BAG, qty: 2 }],
      idempotencyKey: `pay-key-${++key}`,
    }),
  );
const started = async () => startGatewayAttempt((await place()).id);

type Started = Awaited<ReturnType<typeof started>>;

/** A record as SSLCommerz describes a good payment for this order. */
const record = (order: Started, over: Record<string, string> = {}) => ({
  status: "VALID",
  tran_id: order.gatewayTranId!,
  val_id: "VAL1",
  amount: `${order.total}.00`,
  currency: "BDT",
  currency_type: "BDT",
  bank_tran_id: "BANK1",
  risk_level: "0",
  ...over,
});

const post = (fields: Record<string, string>) =>
  new Request("https://shop.example/api/payments/sslcommerz/x", { method: "POST", body: new URLSearchParams(fields) });

const read = async (id: string) => (await getOrder(id))!;

describe("opening a payment session", () => {
  it("issues transaction IDs the gateway will not mangle", async () => {
    // The sandbox loses IDs containing "--" and allows at most 30 characters.
    expect((await started()).gatewayTranId).toMatch(/^UH-[2-9A-Z]{6}-[0-9a-f]{20}$/);
  });

  it("sends the server's total and our callback addresses to the sandbox", async () => {
    const order = await started();
    await expect(createSession(order)).resolves.toContain("sandbox.sslcommerz.com");
    const { url, body } = calls[0];
    expect(url.href).toBe("https://sandbox.sslcommerz.com/gwprocess/v4/api.php");
    expect(body!.get("total_amount")).toBe("2970.00");
    expect(body!.get("currency")).toBe("BDT");
    expect(body!.get("tran_id")).toBe(order.gatewayTranId);
    expect(body!.get("tran_id")!.length).toBeLessThanOrEqual(30);
    expect(body!.get("success_url")).toBe("https://shop.example/api/payments/sslcommerz/success");
    expect(body!.get("ipn_url")).toBe("https://shop.example/api/payments/sslcommerz/ipn");
  });

  it("uses the live host only when told to", async () => {
    process.env.SSLCZ_LIVE = "true";
    // The pretend gateway answers with a sandbox page, which is still an sslcommerz.com address.
    await createSession(await started());
    expect(calls[0].url.host).toBe("securepay.sslcommerz.com");
  });

  it("refuses to send the shopper anywhere but SSLCommerz", async () => {
    vi.stubGlobal("fetch", async () => json({ status: "SUCCESS", GatewayPageURL: "https://sslcommerz.com.evil.example/pay" }));
    await expect(createSession(await started())).rejects.toBeInstanceOf(GatewayError);
  });

  it("never puts the store password in an error", async () => {
    down = true;
    const result = await createSession(await started()).catch((e: Error) => e.message);
    expect(result).not.toContain("qwerty");
  });

  it("leaves a recoverable order when the gateway is down, then pays on retry", async () => {
    const order = await place();
    down = true;
    expect(await beginPayment(order)).toMatchObject({ kind: "blocked", message: expect.stringContaining("saved") });
    expect(await read(order.id)).toMatchObject({ status: "pending", paymentStatus: "awaiting" });
    expect(await stock()).toBe(6);
    down = false;
    expect(await beginPayment(await read(order.id))).toMatchObject({ kind: "redirect" });
    expect(await stock()).toBe(6);
  });

  it("does not open a second payment when the first one already went through", async () => {
    const order = await started();
    transactions[order.gatewayTranId!] = [record(order)];
    expect(await beginPayment(order)).toEqual({ kind: "settled" });
    expect((await read(order.id)).paymentStatus).toBe("paid");
    expect(calls.some((c) => c.url.pathname.endsWith("/api.php"))).toBe(false);
  });

  it("waits while the bank has not decided", async () => {
    const order = await started();
    transactions[order.gatewayTranId!] = [record(order, { status: "PENDING" })];
    expect(await beginPayment(order)).toMatchObject({ kind: "blocked" });
  });

  it("retries past a session the shopper never finished", async () => {
    const order = await started();
    transactions[order.gatewayTranId!] = [record(order, { status: "PROCESSING", val_id: "", bank_tran_id: "" })];
    expect(await beginPayment(order)).toMatchObject({ kind: "redirect" });
  });
});

describe("success callbacks", () => {
  it("marks a validated payment paid", async () => {
    const order = await started();
    validations.VAL1 = record(order);
    expect((await settleSuccess({ tranId: order.gatewayTranId!, valId: "VAL1" })).result).toBe("paid");
    expect(await read(order.id)).toMatchObject({ paymentStatus: "paid", trxId: "BANK1", status: "pending" });
  });

  it("accepts a replay without changing anything", async () => {
    const order = await started();
    validations.VAL1 = record(order, { status: "VALIDATED" });
    for (let i = 0; i < 3; i++) await settleSuccess({ tranId: order.gatewayTranId!, valId: "VAL1" });
    expect((await orderEvents(order.id)).filter((e) => e.kind === "payment:paid")).toHaveLength(1);
    expect(await stock()).toBe(6);
  });

  it("ignores an invented validation ID", async () => {
    const order = await started();
    expect((await settleSuccess({ tranId: order.gatewayTranId!, valId: "FORGED" })).result).toBe("rejected");
    expect((await read(order.id)).paymentStatus).toBe("awaiting");
  });

  it("ignores a real validation ID borrowed from another order", async () => {
    const paid = await started();
    const target = await started();
    validations.VAL1 = record(paid);
    expect((await settleSuccess({ tranId: target.gatewayTranId!, valId: "VAL1" })).result).toBe("rejected");
    expect((await read(target.id)).paymentStatus).toBe("awaiting");
  });

  it("ignores a success claim that the transaction query does not back up", async () => {
    const order = await started();
    expect((await settleSuccess({ tranId: order.gatewayTranId!, valId: "" })).result).toBe("rejected");
    expect((await read(order.id)).paymentStatus).toBe("awaiting");
  });

  it("knows nothing about a made-up transaction", async () => {
    expect(await settleSuccess({ tranId: "UH-NOPE00-aaaa", valId: "VAL1" })).toEqual({ result: "unknown", order: null });
    expect(calls).toHaveLength(0);
  });

  it("holds a wrong amount for review", async () => {
    const order = await started();
    validations.VAL1 = record(order, { amount: "10.00" });
    expect((await settleSuccess({ tranId: order.gatewayTranId!, valId: "VAL1" })).result).toBe("review");
    expect((await read(order.id)).paymentStatus).toBe("review");
  });

  it.each([
    ["another currency", { currency: "USD", currency_type: "USD" }],
    ["a foreign original currency", { currency_type: "USD" }],
    ["no currency", { currency: "", currency_type: "" }],
    ["a risk flag", { risk_level: "1" }],
    ["no risk level", { risk_level: "" }],
  ])("never marks %s as paid", async (_name, over) => {
    const order = await started();
    validations.VAL1 = record(order, over);
    expect((await settleSuccess({ tranId: order.gatewayTranId!, valId: "VAL1" })).result).toBe("review");
    expect((await read(order.id)).paymentStatus).toBe("review");
    expect(await stock()).toBe(6);
  });

  it("keeps the owner's decision when a risky payment is replayed", async () => {
    const order = await started();
    validations.VAL1 = record(order, { risk_level: "1" });
    const claim = { tranId: order.gatewayTranId!, valId: "VAL1" };
    await settleSuccess(claim);
    await setPaymentStatus(order.id, "paid");
    await settleSuccess(claim);
    expect((await read(order.id)).paymentStatus).toBe("paid");
    await setPaymentStatus(order.id, "failed");
    await settleSuccess(claim);
    expect((await read(order.id)).paymentStatus).toBe("failed");
  });

  it("does not turn a refund back into a payment", async () => {
    const order = await started();
    validations.VAL1 = record(order);
    const claim = { tranId: order.gatewayTranId!, valId: "VAL1" };
    await settleSuccess(claim);
    await setPaymentStatus(order.id, "refunded");
    await settleSuccess(claim);
    expect((await read(order.id)).paymentStatus).toBe("refunded");
  });

  it("brings back a released order when a risky payment arrives late, so the owner sees it", async () => {
    const order = await started();
    await settleFailure({ tranId: order.gatewayTranId!, reason: "cancelled" });
    expect(await stock()).toBe(8);
    validations.VAL1 = record(order, { risk_level: "1" });
    await settleSuccess({ tranId: order.gatewayTranId!, valId: "VAL1" });
    expect(await read(order.id)).toMatchObject({ status: "pending", paymentStatus: "review" });
    expect(await stock()).toBe(6);
    await expect(startGatewayAttempt(order.id)).rejects.toThrow(/checking a payment/);
  });

  it("notes a second charge on a paid order", async () => {
    const first = await started();
    const second = await startGatewayAttempt(first.id);
    validations.VAL1 = record(first);
    validations.VAL2 = record(second, { val_id: "VAL2", bank_tran_id: "BANK2" });
    await settleSuccess({ tranId: first.gatewayTranId!, valId: "VAL1" });
    await settleSuccess({ tranId: second.gatewayTranId!, valId: "VAL2" });
    await settleSuccess({ tranId: second.gatewayTranId!, valId: "VAL2" });
    expect((await orderEvents(first.id)).filter((e) => e.kind === "payment-duplicate")).toHaveLength(1);
  });

  it("changes nothing while the gateway is unreachable", async () => {
    const order = await started();
    down = true;
    expect((await settleSuccess({ tranId: order.gatewayTranId!, valId: "VAL1" })).result).toBe("unreachable");
    expect((await read(order.id)).paymentStatus).toBe("awaiting");
  });

  it("treats refused credentials as unreachable, not as a failed payment", async () => {
    const order = await started();
    vi.stubGlobal("fetch", async () => json({ APIConnect: "FAILED" }));
    expect((await settleFailure({ tranId: order.gatewayTranId!, reason: "x" })).result).toBe("unreachable");
    expect((await read(order.id)).paymentStatus).toBe("awaiting");
  });
});

describe("fail and cancel callbacks", () => {
  it("releases the order when the gateway has no successful payment", async () => {
    const order = await started();
    transactions[order.gatewayTranId!] = [record(order, { status: "FAILED", val_id: "" })];
    expect((await settleFailure({ tranId: order.gatewayTranId!, reason: "declined" })).result).toBe("failed");
    expect(await read(order.id)).toMatchObject({ status: "cancelled", paymentStatus: "failed" });
    expect(await stock()).toBe(8);
  });

  it("confirms instead of cancelling when the money actually arrived", async () => {
    const order = await started();
    transactions[order.gatewayTranId!] = [record(order, { status: "FAILED" }), record(order)];
    expect((await settleFailure({ tranId: order.gatewayTranId!, reason: "forged" })).result).toBe("paid");
    expect((await read(order.id)).paymentStatus).toBe("paid");
  });

  it("cannot cancel a paid order", async () => {
    const order = await started();
    validations.VAL1 = record(order);
    await settleSuccess({ tranId: order.gatewayTranId!, valId: "VAL1" });
    expect((await settleFailure({ tranId: order.gatewayTranId!, reason: "replay" })).result).toBe("unchanged");
    expect((await read(order.id)).paymentStatus).toBe("paid");
  });

  it.each([["pending"], ["unreachable"]])("waits when the outcome is %s", async (expected) => {
    const order = await started();
    if (expected === "pending") transactions[order.gatewayTranId!] = [record(order, { status: "PENDING" })];
    else down = true;
    expect((await settleFailure({ tranId: order.gatewayTranId!, reason: "x" })).result).toBe(expected);
    expect((await read(order.id)).paymentStatus).toBe("awaiting");
    expect(await stock()).toBe(6);
  });

  it("ignores a callback for an earlier attempt", async () => {
    const first = await started();
    await startGatewayAttempt(first.id);
    expect((await settleFailure({ tranId: first.gatewayTranId!, reason: "old tab" })).result).toBe("unchanged");
    expect((await read(first.id)).paymentStatus).toBe("awaiting");
  });

  it("cannot make an order the owner cancelled payable again", async () => {
    const order = await started();
    await setOrderStatus(order.id, "cancelled");
    await settleFailure({ tranId: order.gatewayTranId!, reason: "late" });
    await expect(startGatewayAttempt(order.id)).rejects.toThrow(/cancelled/);
  });

  it("finds a payment made on an earlier attempt that no callback reported", async () => {
    const first = await started();
    await startGatewayAttempt(first.id);
    transactions[first.gatewayTranId!] = [record(first)];
    expect((await reconcileOrder(await read(first.id))).result).toBe("paid");
  });
});

describe("callback addresses", () => {
  it("sends the browser to the order with a 303", async () => {
    const order = await started();
    validations.VAL1 = record(order);
    const response = await handleReturn(post({ tran_id: order.gatewayTranId!, val_id: "VAL1", status: "VALID" }), "success");
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(`https://shop.example/order/${order.id}?t=${order.accessToken}`);
  });

  it("gives away no order link to someone guessing", async () => {
    const order = await started();
    for (const fields of [{ tran_id: order.id }, { tran_id: "" }, { value_a: order.id }] as Record<string, string>[]) {
      const response = await handleReturn(post(fields), "success");
      expect(response.headers.get("location")).toBe("https://shop.example/track");
    }
    const junk = new Request("https://shop.example/x", { method: "POST", body: "{", headers: { "Content-Type": "application/json" } });
    expect((await handleReturn(junk, "fail")).headers.get("location")).toBe("https://shop.example/track");
  });

  it("does not believe the status a notification claims", async () => {
    const order = await started();
    const response = await handleNotification(post({ tran_id: order.gatewayTranId!, val_id: "FORGED", status: "VALID", amount: `${order.total}` }));
    expect(response.status).toBe(400);
    expect(await response.text()).not.toContain(order.accessToken);
    expect((await read(order.id)).paymentStatus).toBe("awaiting");
  });

  it("asks for a repeat notification when it could not check", async () => {
    const order = await started();
    down = true;
    expect((await handleNotification(post({ tran_id: order.gatewayTranId!, val_id: "VAL1", status: "VALID" }))).status).toBe(503);
  });
});
