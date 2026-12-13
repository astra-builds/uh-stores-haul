import { randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import type { Row, Transaction } from "@libsql/client";
import { db, writeTx } from "./db";
import { deliveryFee } from "./delivery";
import { getSettings } from "./settings";
import type {
  Order, OrderItem, OrderStatus, PaymentMethod, PaymentStatus, ProductImage, StoreSettings, Zone,
} from "./types";
import type { CheckoutData } from "./validation";

/** A gateway order that never came back releases its stock after this long. */
export const GATEWAY_HOLD_MINUTES = 45;
const MAX_OPEN_ORDERS_PER_PHONE_PER_HOUR = 5;

/**
 * Sandbox payments cost the shopper nothing yet mark orders paid, so a production build offers
 * online payment only with live credentials, unless a test deployment opts in explicitly.
 * It also needs a public SITE_URL, or the gateway would send shoppers back to localhost.
 */
export function gatewayConfigured(): boolean {
  if (!process.env.SSLCZ_STORE_ID || !process.env.SSLCZ_STORE_PASSWORD) return false;
  if (process.env.NODE_ENV !== "production") return true;
  const site = process.env.SITE_URL ?? "";
  if (process.env.SSLCZ_LIVE === "true") return site.startsWith("https://") && !site.includes("localhost");
  return process.env.SSLCZ_ALLOW_SANDBOX === "true" && site !== "";
}

export function availablePaymentMethods(settings: StoreSettings): PaymentMethod[] {
  const methods: PaymentMethod[] = [];
  if (settings.codEnabled) methods.push("cod");
  if (settings.bkashNumber) methods.push("bkash");
  if (settings.nagadNumber) methods.push("nagad");
  if (gatewayConfigured()) methods.push("sslcommerz");
  return methods;
}

/** An error whose message is safe and useful to show to the person who caused it. */
export class OrderError extends Error {
  constructor(
    message: string,
    readonly field?: string,
  ) {
    super(message);
    this.name = "OrderError";
  }
}

const ID_ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
const newOrderId = () => `UH-${Array.from({ length: 6 }, () => ID_ALPHABET[randomInt(ID_ALPHABET.length)]).join("")}`;
const token = (bytes: number) => randomBytes(bytes).toString("base64url");
const now = () => new Date().toISOString();

function parseOrder(row: Row): Order {
  return {
    id: String(row.id),
    accessToken: String(row.access_token),
    customerName: String(row.customer_name),
    phone: String(row.phone),
    email: row.email == null ? null : String(row.email),
    address: String(row.address),
    district: String(row.district),
    zone: String(row.zone) as Zone,
    note: row.note == null ? null : String(row.note),
    paymentMethod: String(row.payment_method) as PaymentMethod,
    paymentStatus: String(row.payment_status) as PaymentStatus,
    status: String(row.status) as OrderStatus,
    subtotal: Number(row.subtotal),
    deliveryFee: Number(row.delivery_fee),
    total: Number(row.total),
    trxId: row.trx_id == null ? null : String(row.trx_id),
    gatewayTranId: row.gateway_tran_id == null ? null : String(row.gateway_tran_id),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    items: JSON.parse(String(row.items)),
  };
}

async function logEvent(tx: Transaction, orderId: string, kind: string, detail?: string) {
  await tx.execute({
    sql: "INSERT INTO order_events (order_id, kind, detail, created_at) VALUES (?,?,?,?)",
    args: [orderId, kind, detail?.slice(0, 2000) ?? null, now()],
  });
}

/** Takes stock for every line, or throws without taking any (the transaction rolls back). */
async function takeStock(tx: Transaction, items: Pick<OrderItem, "variantId" | "qty" | "name">[]) {
  for (const item of items) {
    const result = await tx.execute({
      sql: "UPDATE variants SET stock = stock - ? WHERE id = ? AND stock >= ?",
      args: [item.qty, item.variantId, item.qty],
    });
    if (result.rowsAffected !== 1) throw new OrderError(`${item.name} no longer has enough stock.`, "lines");
  }
}

/**
 * An order whose stock was released can be revived days later, so it must still match the shelf:
 * a new order could not buy a hidden item or pay an old price either.
 */
async function assertStillOffered(tx: Transaction, items: OrderItem[]) {
  for (const item of items) {
    const { rows } = await tx.execute({
      sql: `SELECT p.price FROM variants v JOIN products p ON p.id = v.product_id
            WHERE v.id = ? AND v.archived = 0 AND p.active = 1`,
      args: [item.variantId],
    });
    if (!rows[0]) throw new OrderError(`${item.name} is no longer sold. Place a new order without it.`, "lines");
    if (Number(rows[0].price) !== item.unitPrice) {
      throw new OrderError(`The price of ${item.name} has changed. Place a new order, or message us.`, "lines");
    }
  }
}

async function returnStock(tx: Transaction, items: Pick<OrderItem, "variantId" | "qty">[]) {
  for (const item of items) {
    await tx.execute({ sql: "UPDATE variants SET stock = stock + ? WHERE id = ?", args: [item.qty, item.variantId] });
  }
}

async function readOrder(tx: Transaction, where: "id" | "gateway_tran_id", value: string) {
  const { rows } = await tx.execute({ sql: `SELECT * FROM orders WHERE ${where} = ?`, args: [value] });
  return rows[0] ? { row: rows[0], order: parseOrder(rows[0]), stockHeld: Boolean(rows[0].stock_held) } : null;
}

const STALE = "payment_method = 'sslcommerz' AND payment_status = 'awaiting' AND stock_held = 1 AND updated_at < ?";
const staleBefore = () => new Date(Date.now() - GATEWAY_HOLD_MINUTES * 60_000).toISOString();

async function expireStale(tx: Transaction) {
  const { rows } = await tx.execute({ sql: `SELECT * FROM orders WHERE ${STALE}`, args: [staleBefore()] });
  for (const row of rows) {
    const order = parseOrder(row);
    await returnStock(tx, order.items);
    await tx.execute({
      sql: `UPDATE orders SET stock_held = 0, status = 'cancelled', cancel_reason = 'payment',
            payment_status = 'failed', updated_at = ? WHERE id = ?`,
      args: [now(), order.id],
    });
    await logEvent(tx, order.id, "payment-expired", "Online payment was not completed in time.");
  }
  return rows.length;
}

/** Looks before locking, because shop pages call this on every view. */
export async function releaseStaleGatewayOrders(): Promise<number> {
  const client = await db();
  const { rows } = await client.execute({ sql: `SELECT 1 FROM orders WHERE ${STALE} LIMIT 1`, args: [staleBefore()] });
  return rows.length ? writeTx(expireStale) : 0;
}

/**
 * Places an order. Prices, delivery charge and stock all come from the database;
 * nothing the browser says about money is trusted.
 */
export async function createOrder(data: CheckoutData): Promise<Order> {
  const settings = await getSettings();
  if (!availablePaymentMethods(settings).includes(data.paymentMethod)) {
    throw new OrderError("That payment method is not available right now. Choose another.", "paymentMethod");
  }
  const manual = data.paymentMethod === "bkash" || data.paymentMethod === "nagad";
  const trxId = manual ? data.trxId!.toUpperCase() : null;

  const quantities = new Map<string, number>();
  for (const line of data.lines) quantities.set(line.variantId, (quantities.get(line.variantId) ?? 0) + line.qty);

  return writeTx(async (tx) => {
    const repeat = await tx.execute({ sql: "SELECT * FROM orders WHERE idempotency_key = ?", args: [data.idempotencyKey] });
    if (repeat.rows[0]) {
      const existing = parseOrder(repeat.rows[0]);
      if (existing.phone !== data.phone) throw new OrderError("Refresh the page and place the order again.");
      const sameBag =
        existing.items.length === quantities.size && existing.items.every((i) => quantities.get(i.variantId) === i.qty);
      if (!sameBag || existing.paymentMethod !== data.paymentMethod || existing.zone !== data.zone) {
        // The first press got through but its answer was lost, and the order has been edited since.
        throw new OrderError(
          `Your earlier order ${existing.id} already went through, without these changes. Check it under Track order, or refresh this page to place another.`,
        );
      }
      return existing;
    }

    await expireStale(tx);

    const recent = await tx.execute({
      sql: `SELECT COUNT(*) AS n FROM orders WHERE phone = ? AND created_at > ? AND status = 'pending' AND payment_status != 'paid'`,
      args: [data.phone, new Date(Date.now() - 3_600_000).toISOString()],
    });
    if (Number(recent.rows[0].n) >= MAX_OPEN_ORDERS_PER_PHONE_PER_HOUR) {
      throw new OrderError("This number already has several orders waiting. Message us to add more.", "phone");
    }

    if (trxId) {
      const used = await tx.execute({
        sql: "SELECT 1 FROM orders WHERE trx_id = ? AND status != 'cancelled' LIMIT 1",
        args: [trxId],
      });
      if (used.rows.length) throw new OrderError("That transaction ID is already on another order.", "trxId");
    }

    const items: OrderItem[] = [];
    for (const [variantId, qty] of quantities) {
      if (qty > 10) throw new OrderError("You can order up to 10 of one item.", "lines");
      const { rows } = await tx.execute({
        sql: `SELECT v.id AS variant_id, v.name AS variant_name, v.image AS variant_image, v.swatch,
                p.id AS product_id, p.slug, p.name, p.price, p.images
              FROM variants v JOIN products p ON p.id = v.product_id
              WHERE v.id = ? AND v.archived = 0 AND p.active = 1`,
        args: [variantId],
      });
      const row = rows[0];
      if (!row) throw new OrderError("Something in your bag is no longer sold. Remove it and try again.", "lines");
      const images: ProductImage[] = JSON.parse(String(row.images));
      items.push({
        productId: String(row.product_id),
        variantId,
        slug: String(row.slug),
        name: String(row.name),
        variantName: row.swatch == null ? null : String(row.variant_name),
        image: row.variant_image == null ? (images[0]?.src ?? "") : String(row.variant_image),
        unitPrice: Number(row.price),
        qty,
      });
    }

    await takeStock(tx, items);

    const subtotal = items.reduce((sum, i) => sum + i.unitPrice * i.qty, 0);
    const fee = deliveryFee(data.zone, settings);
    const timestamp = now();
    const paymentStatus: PaymentStatus = manual ? "review" : data.paymentMethod === "sslcommerz" ? "awaiting" : "unpaid";
    const id = newOrderId();

    await tx.execute({
      sql: `INSERT INTO orders (id, access_token, idempotency_key, customer_name, phone, email, address, district, zone,
              note, payment_method, payment_status, status, subtotal, delivery_fee, total, trx_id, gateway_tran_id,
              stock_held, items, created_at, updated_at)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,'pending',?,?,?,?,NULL,1,?,?,?)`,
      args: [
        id, token(24), data.idempotencyKey, data.customerName, data.phone, data.email, data.address, data.district,
        data.zone, data.note, data.paymentMethod, paymentStatus, subtotal, fee, subtotal + fee, trxId,
        JSON.stringify(items), timestamp, timestamp,
      ],
    });
    await logEvent(tx, id, "placed");
    return (await readOrder(tx, "id", id))!.order;
  });
}

export async function getOrder(id: string): Promise<Order | null> {
  const client = await db();
  const { rows } = await client.execute({ sql: "SELECT * FROM orders WHERE id = ?", args: [id] });
  return rows[0] ? parseOrder(rows[0]) : null;
}

const sameSecret = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/** For the confirmation page: the order number alone is not enough to read someone's address. */
export async function getOrderByToken(id: string, accessToken: string): Promise<Order | null> {
  const order = await getOrder(id);
  return order && sameSecret(order.accessToken, accessToken) ? order : null;
}

/** For the tracking page. `phone` must already be normalised. */
export async function findOrderForTracking(id: string, phone: string): Promise<Order | null> {
  const order = await getOrder(id.trim().toUpperCase());
  return order && order.phone === phone ? order : null;
}

export type OrderFilter = {
  status?: OrderStatus;
  paymentStatus?: PaymentStatus;
  search?: string;
  limit?: number;
  offset?: number;
};

export async function listOrders(filter: OrderFilter = {}): Promise<{ orders: Order[]; total: number }> {
  const where: string[] = [];
  const args: (string | number)[] = [];
  if (filter.status) {
    where.push("status = ?");
    args.push(filter.status);
  }
  if (filter.paymentStatus) {
    where.push("payment_status = ?");
    args.push(filter.paymentStatus);
  }
  const search = filter.search?.trim().slice(0, 60);
  if (search) {
    where.push("(id LIKE ? OR phone LIKE ? OR customer_name LIKE ? OR trx_id LIKE ?)");
    args.push(...Array<string>(4).fill(`%${search}%`));
  }
  const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const client = await db();
  const [page, count] = await Promise.all([
    client.execute({
      sql: `SELECT * FROM orders ${clause} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      args: [...args, filter.limit ?? 50, filter.offset ?? 0],
    }),
    client.execute({ sql: `SELECT COUNT(*) AS n FROM orders ${clause}`, args }),
  ]);
  return { orders: page.rows.map(parseOrder), total: Number(count.rows[0].n) };
}

export async function orderStats() {
  const client = await db();
  const { rows } = await client.execute(`SELECT
      COALESCE(SUM(status = 'pending' AND payment_status != 'awaiting'), 0) AS to_confirm,
      COALESCE(SUM(payment_status = 'review' AND status != 'cancelled'), 0) AS to_verify,
      COALESCE(SUM(status IN ('confirmed','packed')), 0) AS to_ship,
      COALESCE(SUM(CASE WHEN status != 'cancelled' AND payment_status = 'paid' THEN total END), 0) AS collected,
      COUNT(*) AS all_orders
    FROM orders`);
  const r = rows[0];
  return {
    toConfirm: Number(r.to_confirm),
    toVerify: Number(r.to_verify),
    toShip: Number(r.to_ship),
    collected: Number(r.collected),
    allOrders: Number(r.all_orders),
  };
}

/** True for the first caller only, so a job tied to an order runs once. */
export async function claimEvent(orderId: string, kind: string): Promise<boolean> {
  return writeTx(async (tx) => {
    const seen = await tx.execute({ sql: "SELECT 1 FROM order_events WHERE order_id = ? AND kind = ? LIMIT 1", args: [orderId, kind] });
    if (seen.rows.length) return false;
    await logEvent(tx, orderId, kind);
    return true;
  });
}

export async function releaseEvent(orderId: string, kind: string): Promise<void> {
  await writeTx((tx) => tx.execute({ sql: "DELETE FROM order_events WHERE order_id = ? AND kind = ?", args: [orderId, kind] }));
}

export async function orderEvents(orderId: string) {
  const client = await db();
  const { rows } = await client.execute({ sql: "SELECT * FROM order_events WHERE order_id = ? ORDER BY id", args: [orderId] });
  return rows.map((r) => ({
    kind: String(r.kind),
    detail: r.detail == null ? null : String(r.detail),
    createdAt: String(r.created_at),
  }));
}

/** Owner changes fulfilment status. Cancelling returns stock; reopening takes it again. */
export async function setOrderStatus(id: string, status: OrderStatus): Promise<Order> {
  return writeTx(async (tx) => {
    const found = await readOrder(tx, "id", id);
    if (!found) throw new OrderError("Order not found.");
    const { order, stockHeld } = found;
    if (order.status === status) return order;
    const unfinished = order.paymentStatus === "awaiting" || order.paymentStatus === "failed";
    if (order.paymentMethod === "sslcommerz" && unfinished && status !== "cancelled") {
      throw new OrderError("The online payment for this order is not finished. Wait for it, or cancel the order.");
    }
    let held = stockHeld;
    if (status === "cancelled" && held) {
      await returnStock(tx, order.items);
      held = false;
    } else if (status !== "cancelled" && !held) {
      await takeStock(tx, order.items);
      held = true;
    }
    const collected = status === "delivered" && order.paymentMethod === "cod" && order.paymentStatus === "unpaid";
    await tx.execute({
      sql: "UPDATE orders SET status = ?, cancel_reason = ?, stock_held = ?, payment_status = ?, updated_at = ? WHERE id = ?",
      args: [status, status === "cancelled" ? "owner" : null, held ? 1 : 0, collected ? "paid" : order.paymentStatus, now(), id],
    });
    await logEvent(tx, id, `status:${status}`);
    return (await readOrder(tx, "id", id))!.order;
  });
}

export async function setPaymentStatus(id: string, paymentStatus: PaymentStatus, note?: string): Promise<Order> {
  return writeTx(async (tx) => {
    const found = await readOrder(tx, "id", id);
    if (!found) throw new OrderError("Order not found.");
    await tx.execute({ sql: "UPDATE orders SET payment_status = ?, updated_at = ? WHERE id = ?", args: [paymentStatus, now(), id] });
    await logEvent(tx, id, `payment:${paymentStatus}`, note);
    return (await readOrder(tx, "id", id))!.order;
  });
}

/**
 * Prepares a trip to the online gateway with a fresh transaction ID. Works for a new order and for
 * a retry after a failed or abandoned payment.
 */
export async function startGatewayAttempt(id: string): Promise<Order> {
  return writeTx(async (tx) => {
    const found = await readOrder(tx, "id", id);
    if (!found) throw new OrderError("Order not found.");
    const { order, stockHeld, row } = found;
    if (order.paymentMethod !== "sslcommerz") throw new OrderError("This order does not use online payment.");
    if (order.paymentStatus === "paid" || order.paymentStatus === "refunded") throw new OrderError("This order is already paid.");
    if (order.paymentStatus === "review") throw new OrderError("We are checking a payment for this order. Message us before paying again.");
    if (order.status === "cancelled" && row.cancel_reason !== "payment") {
      throw new OrderError("This order was cancelled. Message us if that is a mistake.");
    }
    if (!stockHeld) {
      await assertStillOffered(tx, order.items);
      await takeStock(tx, order.items);
    }
    // Hex only: SSLCommerz loses a transaction ID containing "--", which base64url can produce.
    // 30 characters in total, the gateway's limit.
    const tranId = `${order.id}-${randomBytes(10).toString("hex")}`;
    await tx.execute({
      sql: `UPDATE orders SET gateway_tran_id = ?, payment_status = 'awaiting',
            status = CASE WHEN status = 'cancelled' THEN 'pending' ELSE status END, cancel_reason = NULL,
            stock_held = 1, updated_at = ? WHERE id = ?`,
      args: [tranId, now(), id],
    });
    await logEvent(tx, id, "payment-started", tranId);
    return (await readOrder(tx, "id", id))!.order;
  });
}

/** Every transaction ID ever issued for an order, so a late result from an earlier attempt still counts. */
async function findByTranId(tx: Transaction, tranId: string) {
  const current = await readOrder(tx, "gateway_tran_id", tranId);
  if (current) return current;
  const { rows } = await tx.execute({
    sql: "SELECT order_id FROM order_events WHERE kind = 'payment-started' AND detail = ?",
    args: [tranId],
  });
  return rows[0] ? readOrder(tx, "id", String(rows[0].order_id)) : null;
}

export async function getOrderByTranId(tranId: string): Promise<Order | null> {
  return writeTx(async (tx) => (await findByTranId(tx, tranId))?.order ?? null);
}

/** A second, different charge for a paid order is money the owner has to send back. */
async function noteSecondCharge(tx: Transaction, order: Order, reference: string) {
  const short = reference.slice(0, 80);
  if (short === order.trxId) return;
  const seen = await tx.execute({
    sql: "SELECT 1 FROM order_events WHERE order_id = ? AND kind = 'payment-duplicate' AND detail = ? LIMIT 1",
    args: [order.id, short],
  });
  if (!seen.rows.length) await logEvent(tx, order.id, "payment-duplicate", short);
}

/**
 * Money may have moved but a person has to look at it. The order is kept (or brought back) with its
 * stock so it shows up for the owner. The same finding reported twice changes nothing, so a replayed
 * callback cannot undo the owner's decision.
 */
async function holdForReview(
  tx: Transaction,
  found: NonNullable<Awaited<ReturnType<typeof readOrder>>>,
  reference: string,
  reason: string,
): Promise<Order> {
  const { order, stockHeld } = found;
  if (order.paymentStatus === "paid") await noteSecondCharge(tx, order, reference);
  if (order.paymentStatus === "paid" || order.paymentStatus === "refunded") return order;
  const detail = `${reference.slice(0, 80)}: ${reason}`;
  const seen = await tx.execute({
    sql: "SELECT 1 FROM order_events WHERE order_id = ? AND kind = 'payment:review' AND detail = ? LIMIT 1",
    args: [order.id, detail],
  });
  if (seen.rows.length) return order;
  let held = stockHeld;
  if (!held) {
    try {
      await takeStock(tx, order.items);
      held = true;
    } catch (error) {
      if (!(error instanceof OrderError)) throw error;
      await logEvent(tx, order.id, "stock-short", error.message);
    }
  }
  await tx.execute({
    sql: `UPDATE orders SET payment_status = 'review', status = CASE WHEN status = 'cancelled' THEN 'pending' ELSE status END,
          cancel_reason = NULL, stock_held = ?, trx_id = ?, updated_at = ? WHERE id = ?`,
    args: [held ? 1 : 0, reference.slice(0, 80), now(), order.id],
  });
  await logEvent(tx, order.id, "payment:review", detail);
  return (await readOrder(tx, "id", order.id))!.order;
}

/** For a validated payment the gateway marks as risky. Call only after server-side validation. */
export async function holdGatewayPayment(input: { tranId: string; reference: string; reason: string }): Promise<Order> {
  return writeTx(async (tx) => {
    const found = await findByTranId(tx, input.tranId);
    if (!found) throw new OrderError("No order matches that payment.");
    return holdForReview(tx, found, input.reference, input.reason);
  });
}

/**
 * Records money the gateway has confirmed. Call only after server-side validation with the gateway.
 * Safe to call repeatedly (browser redirect and IPN both arrive).
 */
export async function confirmGatewayPayment(input: { tranId: string; amount: number; reference: string }): Promise<Order> {
  return writeTx(async (tx) => {
    const found = await findByTranId(tx, input.tranId);
    if (!found) throw new OrderError("No order matches that payment.");
    const { order, stockHeld } = found;
    if (order.paymentStatus === "refunded") return order;
    if (order.paymentStatus === "paid") {
      await noteSecondCharge(tx, order, input.reference);
      return order;
    }
    if (!(Math.abs(input.amount - order.total) <= 0.01)) {
      return holdForReview(tx, found, input.reference, `Gateway amount ${input.amount}, order total ${order.total}`);
    }
    let held = stockHeld;
    if (!held) {
      try {
        await takeStock(tx, order.items);
        held = true;
      } catch (error) {
        if (!(error instanceof OrderError)) throw error;
        // The money is real even if the shelf is empty: keep the payment and flag it for the owner.
        await logEvent(tx, order.id, "stock-short", error.message);
      }
    }
    await tx.execute({
      sql: `UPDATE orders SET payment_status = 'paid', status = CASE WHEN status = 'cancelled' THEN 'pending' ELSE status END,
            cancel_reason = NULL, stock_held = ?, trx_id = ?, updated_at = ? WHERE id = ?`,
      args: [held ? 1 : 0, input.reference.slice(0, 80), now(), order.id],
    });
    await logEvent(tx, order.id, "payment:paid", input.reference);
    return (await readOrder(tx, "id", order.id))!.order;
  });
}

/** The gateway reported failure or the shopper backed out. Only touches a payment still in flight. */
export async function failGatewayPayment(tranId: string, reason: string): Promise<Order | null> {
  return writeTx(async (tx) => {
    const found = await readOrder(tx, "gateway_tran_id", tranId);
    if (!found) return null;
    const { order, stockHeld } = found;
    // An order the owner already cancelled keeps that reason, so a callback cannot make it payable again.
    if (order.paymentStatus !== "awaiting" || order.status === "cancelled") return order;
    if (stockHeld) await returnStock(tx, order.items);
    await tx.execute({
      sql: `UPDATE orders SET payment_status = 'failed', status = 'cancelled', cancel_reason = 'payment',
            stock_held = 0, updated_at = ? WHERE id = ?`,
      args: [now(), order.id],
    });
    await logEvent(tx, order.id, "payment:failed", reason);
    return (await readOrder(tx, "id", order.id))!.order;
  });
}
