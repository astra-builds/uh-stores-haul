import { listOrders } from "../orders";
import { ORDER_STATUSES, PAYMENT_STATUSES, type Order, type OrderStatus, type PaymentStatus } from "../types";
import { normalisePhone } from "../validation";
import { toAsciiDigits } from "./input";

export const PAGE_SIZE = 20;
const EXPORT_LIMIT = 5000;

export type OrderQuery = { status?: OrderStatus | "to-ship"; payment?: PaymentStatus; search: string; page: number };

type Params = Record<string, string | string[] | undefined>;

export function readOrderQuery(params: Params): OrderQuery {
  const one = (key: string) => (typeof params[key] === "string" ? (params[key] as string) : "");
  const status = one("status");
  const payment = one("payment");
  const page = Number(one("page"));
  return {
    status: status === "to-ship" ? status : ORDER_STATUSES.find((s) => s === status),
    payment: PAYMENT_STATUSES.find((s) => s === payment),
    search: one("q").trim().slice(0, 60),
    page: Number.isInteger(page) && page > 1 ? Math.min(page, 10_000) : 1,
  };
}

export function orderQueryString(query: OrderQuery, page = query.page): string {
  const params = new URLSearchParams();
  if (query.status) params.set("status", query.status);
  if (query.payment) params.set("payment", query.payment);
  if (query.search) params.set("q", query.search);
  if (page > 1) params.set("page", String(page));
  const text = params.toString();
  return text ? `?${text}` : "";
}

/** A number pasted with +880, spaces or Bangla digits should still find the order. */
const searchTerm = (search: string) => normalisePhone(toAsciiDigits(search)) ?? toAsciiDigits(search);

async function fetchOrders(query: OrderQuery, offset: number, limit: number): Promise<{ orders: Order[]; total: number }> {
  const base = { paymentStatus: query.payment, search: searchTerm(query.search) };
  if (query.status !== "to-ship") return listOrders({ ...base, status: query.status, limit, offset });
  // "To ship" is two statuses: take enough of each from the top to cover the requested slice.
  const parts = await Promise.all(
    (["confirmed", "packed"] as const).map((status) => listOrders({ ...base, status, limit: offset + limit })),
  );
  const orders = parts.flatMap((p) => p.orders).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return { orders: orders.slice(offset, offset + limit), total: parts[0].total + parts[1].total };
}

export const orderPage = (query: OrderQuery) => fetchOrders(query, (query.page - 1) * PAGE_SIZE, PAGE_SIZE);

export const ordersForExport = (query: OrderQuery) => fetchOrders(query, 0, EXPORT_LIMIT);

/** Everything waiting on the owner, oldest first so nobody is left waiting longest. */
export async function ordersNeedingAction() {
  const [review, pending, refunds] = await Promise.all([
    listOrders({ paymentStatus: "review", limit: 200 }),
    listOrders({ status: "pending", limit: 200 }),
    listOrders({ status: "cancelled", paymentStatus: "paid", limit: 50 }),
  ]);
  return {
    toVerify: review.orders.filter((o) => o.status !== "cancelled").reverse(),
    toConfirm: pending.orders.filter((o) => o.paymentStatus !== "awaiting" && o.paymentStatus !== "review").reverse(),
    toRefund: refunds.orders.reverse(),
  };
}
