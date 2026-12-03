import { describe, expect, it } from "vitest";
import { csvCell, ordersCsv, toCsv } from "@/lib/admin/csv";
import { allowedPaymentActions, allowedStatuses, changePayment, changeStatus } from "@/lib/admin/order-actions";
import { orderPage, ordersNeedingAction, readOrderQuery } from "@/lib/admin/order-queries";
import { confirmGatewayPayment, createOrder, getOrder, orderStats, setOrderStatus, startGatewayAttempt } from "@/lib/orders";
import { saveSettings } from "@/lib/settings";
import { checkoutSchema, type CheckoutInput } from "@/lib/validation";
import { useTestStore } from "./admin-helpers";

useTestStore();

let n = 0;
const place = (over: Partial<CheckoutInput> = {}) =>
  createOrder(checkoutSchema.parse({
    customerName: "Test Shopper", phone: `017123456${String(10 + (n % 80))}`, district: "Dhaka", zone: "dhaka",
    address: "House 1, Road 2, Dhanmondi", paymentMethod: "cod", lines: [{ variantId: "phone-grip-pad--0", qty: 1 }],
    idempotencyKey: `orders-test-${++n}`, ...over,
  }));

describe("courier spreadsheet", () => {
  it("stops cells being read as formulas", () => {
    for (const attack of ['=HYPERLINK("http://evil")', "+1+1", "-2+3", "@SUM(A1)", "\tcmd", "\r=1", "  =1+1", "＝1"]) {
      expect(csvCell(attack).replace(/^"/, ""), JSON.stringify(attack)).toMatch(/^'/);
    }
    expect(csvCell("House 5, Road 2")).toBe('"House 5, Road 2"');
    expect(csvCell('a "big" box')).toBe('"a ""big"" box"');
    expect(csvCell("01712345678")).toBe("01712345678");
    expect(csvCell(-5)).toBe("-5");
    expect(toCsv([["a", 1]])).toBe("﻿a,1\r\n");
  });

  it("protects what a shopper typed and says what to collect", async () => {
    const order = await place({ customerName: "=cmd|' /C calc'!A0", note: "@evil" });
    const csv = ordersCsv([order]);
    expect(csv).toContain("'=cmd|");
    expect(csv).toContain("'@evil");
    expect(csv).toContain(`,${order.total},${order.total},Cash on delivery,`);
  });
});

describe("order changes", () => {
  it("verifies or rejects a bKash payment", async () => {
    await saveSettings({ bkashNumber: "01700000000" });
    const order = await place({ paymentMethod: "bkash", trxId: "TRX1234567" });
    expect(allowedPaymentActions(order)).toEqual(["received", "not-received"]);
    const rejected = await changePayment(order.id, "review", "not-received", "no message");
    expect(rejected.paymentStatus).toBe("failed");
    expect((await changePayment(order.id, "failed", "received")).paymentStatus).toBe("paid");
    expect((await changePayment(order.id, "paid", "refunded")).paymentStatus).toBe("refunded");
    await expect(changePayment(order.id, "refunded", "received")).rejects.toThrow(/not possible/);
  });

  it("refuses a change made from an out-of-date page", async () => {
    const order = await place();
    await changeStatus(order.id, "pending", "confirmed");
    await expect(changeStatus(order.id, "pending", "cancelled")).rejects.toThrow(/changed since/);
    await expect(changeStatus(order.id, "confirmed", "nonsense")).rejects.toThrow(/not possible/);
    await expect(changePayment(order.id, "paid", "refunded")).rejects.toThrow(/changed since/);
  });

  it("only lets an unfinished online payment be cancelled, and never marked paid by hand", async () => {
    process.env.SSLCZ_STORE_ID = "testbox";
    process.env.SSLCZ_STORE_PASSWORD = "qwerty";
    const order = await place({ paymentMethod: "sslcommerz" });
    expect(allowedStatuses(order)).toEqual(["cancelled"]);
    expect(allowedPaymentActions(order)).toEqual([]);
    await expect(changeStatus(order.id, "pending", "confirmed")).rejects.toThrow(/not finished paying/);
    await expect(changePayment(order.id, "awaiting", "received")).rejects.toThrow(/not possible/);
  });

  it("keeps a refund when the gateway repeats its notice", async () => {
    process.env.SSLCZ_STORE_ID = "testbox";
    process.env.SSLCZ_STORE_PASSWORD = "qwerty";
    const order = await startGatewayAttempt((await place({ paymentMethod: "sslcommerz" })).id);
    const notice = { tranId: order.gatewayTranId!, amount: order.total, reference: "BANK1" };
    await confirmGatewayPayment(notice);
    await setOrderStatus(order.id, "cancelled");
    await changePayment(order.id, "paid", "refunded");
    expect(await confirmGatewayPayment(notice)).toMatchObject({ paymentStatus: "refunded", status: "cancelled" });
  });

  it("can undo cash marked as collected, and counts only money received", async () => {
    const order = await place();
    await setOrderStatus(order.id, "delivered");
    expect((await orderStats()).collected).toBe(order.total);
    await changePayment(order.id, "paid", "not-collected");
    expect((await orderStats()).collected).toBe(0);
    await changePayment(order.id, "unpaid", "received");
    await changePayment(order.id, "paid", "refunded");
    expect((await orderStats()).collected).toBe(0);
    expect((await getOrder(order.id))!.paymentStatus).toBe("refunded");
  });
});

describe("finding orders", () => {
  it("filters, searches and pages", async () => {
    const orders = [];
    for (let i = 0; i < 23; i++) orders.push(await place());
    await setOrderStatus(orders[0].id, "confirmed");
    await setOrderStatus(orders[1].id, "packed");
    await setOrderStatus(orders[2].id, "cancelled");
    expect((await orderPage(readOrderQuery({ status: "to-ship" }))).total).toBe(2);
    const second = await orderPage(readOrderQuery({ page: "2" }));
    expect(second).toMatchObject({ total: 23 });
    expect(second.orders).toHaveLength(3);
    expect((await orderPage(readOrderQuery({ q: `+88 ${orders[5].phone}` }))).orders.map((o) => o.id)).toContain(orders[5].id);
    expect(readOrderQuery({ status: "bogus", page: "-4", payment: ["paid", "x"] })).toEqual({ status: undefined, payment: undefined, search: "", page: 1 });
    expect((await ordersNeedingAction()).toConfirm).toHaveLength(20);
  });
});
