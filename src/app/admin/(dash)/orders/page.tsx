import type { Metadata } from "next";
import Link from "next/link";
import { OrderList } from "@/components/admin/OrderBits";
import { PAYMENT_LABEL, STATUS_LABEL } from "@/lib/admin/labels";
import { PAGE_SIZE, orderPage, orderQueryString, readOrderQuery, type OrderQuery } from "@/lib/admin/order-queries";
import { requireAdmin } from "@/lib/admin/session";
import { ORDER_STATUSES, PAYMENT_STATUSES } from "@/lib/types";

export const metadata: Metadata = { title: "Orders" };

const VIEWS: { label: string; query: Partial<OrderQuery> }[] = [
  { label: "All", query: {} },
  { label: "New", query: { status: "pending" } },
  { label: "Payments to check", query: { payment: "review" } },
  { label: "To pack and send", query: { status: "to-ship" } },
  { label: "Shipped", query: { status: "shipped" } },
];

export default async function OrdersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdmin();
  const query = readOrderQuery(await searchParams);
  const { orders, total } = await orderPage(query);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const filtered = Boolean(query.status || query.payment || query.search);

  return (
    <div className="grid gap-5">
      <h1 className="t-2">Orders</h1>

      <nav className="adm-views" aria-label="Quick filters">
        {VIEWS.map((v) => {
          const current = !query.search && query.status === v.query.status && query.payment === v.query.payment;
          return (
            <Link key={v.label} href={`/admin/orders${orderQueryString({ search: "", page: 1, ...v.query })}`} aria-current={current ? "page" : undefined}>
              {v.label}
            </Link>
          );
        })}
      </nav>

      {/* Keyed so the boxes follow the address when a quick filter is chosen. */}
      <form className="adm-filters" action="/admin/orders" key={orderQueryString(query, 1)}>
        <div className="field adm-grow">
          <label className="label" htmlFor="q">Search</label>
          <input className="input" id="q" name="q" type="search" defaultValue={query.search} placeholder="Name, phone, order or transaction ID" />
        </div>
        <div className="field">
          <label className="label" htmlFor="status">Order status</label>
          <select className="input" id="status" name="status" defaultValue={query.status ?? ""}>
            <option value="">Any status</option>
            <option value="to-ship">To pack and send</option>
            {ORDER_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
        </div>
        <div className="field">
          <label className="label" htmlFor="payment">Payment</label>
          <select className="input" id="payment" name="payment" defaultValue={query.payment ?? ""}>
            <option value="">Any payment</option>
            {PAYMENT_STATUSES.map((s) => <option key={s} value={s}>{PAYMENT_LABEL[s]}</option>)}
          </select>
        </div>
        <button type="submit" className="btn btn-primary btn-sm adm-filter-go">Show orders</button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="hint" role="status">{total} {total === 1 ? "order" : "orders"}{filtered ? " match" : ""}</p>
        {total > 0 && (
          <a className="btn btn-line btn-sm" href={`/api/admin/orders/export${orderQueryString(query, 1)}`} download>
            Download this list for the courier
          </a>
        )}
      </div>

      {orders.length ? (
        <OrderList orders={orders} />
      ) : (
        <div className="panel adm-empty">
          <p className="font-semibold">{total ? "This page is empty." : filtered ? "No orders match." : "No orders yet."}</p>
          {filtered || total ? <Link href="/admin/orders" className="link">Show all orders</Link> : <p className="hint">New orders from the shop will appear here.</p>}
        </div>
      )}

      {pages > 1 && (
        <nav className="flex items-center justify-between gap-3" aria-label="Pages">
          {query.page > 1 ? <Link className="btn btn-line btn-sm" href={`/admin/orders${orderQueryString(query, query.page - 1)}`}>Newer orders</Link> : <span />}
          <span className="hint">Page {query.page} of {pages}</span>
          {query.page < pages ? <Link className="btn btn-line btn-sm" href={`/admin/orders${orderQueryString(query, query.page + 1)}`}>Older orders</Link> : <span />}
        </nav>
      )}
    </div>
  );
}
