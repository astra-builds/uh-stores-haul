import type { Metadata } from "next";
import Link from "next/link";
import { OrderList } from "@/components/admin/OrderBits";
import { ordersNeedingAction } from "@/lib/admin/order-queries";
import { LOW_STOCK, lowStockItems } from "@/lib/admin/products";
import { requireAdmin } from "@/lib/admin/session";
import { formatBDT } from "@/lib/money";
import { orderStats, releaseStaleGatewayOrders } from "@/lib/orders";
import { getSettings } from "@/lib/settings";
import type { Order } from "@/lib/types";

export const metadata: Metadata = { title: "Overview" };

const SHOWN = 8;

function Queue({ title, help, orders, more }: { title: string; help: string; orders: Order[]; more: string }) {
  if (!orders.length) return null;
  return (
    <section className="grid gap-3">
      <div>
        <h2 className="t-3">{title}</h2>
        <p className="hint">{help}</p>
      </div>
      <OrderList orders={orders.slice(0, SHOWN)} />
      {orders.length > SHOWN && <Link href={more} className="link justify-self-start">See all {orders.length}</Link>}
    </section>
  );
}

export default async function OverviewPage() {
  await requireAdmin();
  await releaseStaleGatewayOrders();
  const [stats, queues, low, settings] = await Promise.all([orderStats(), ordersNeedingAction(), lowStockItems(), getSettings()]);

  const missing = [
    !settings.supportPhone && "a support phone number",
    !settings.whatsappNumber && "your WhatsApp number",
    !settings.facebookUrl && "your Facebook page link",
    !settings.bkashNumber && !settings.nagadNumber && "a bKash or Nagad number, if you take those",
  ].filter(Boolean);

  const tiles = [
    { label: "New orders to confirm", value: String(stats.toConfirm), href: "/admin/orders?status=pending" },
    { label: "Payments to check", value: String(stats.toVerify), href: "/admin/orders?payment=review" },
    { label: "Orders to pack and send", value: String(stats.toShip), href: "/admin/orders?status=to-ship" },
    { label: "Money received so far", value: formatBDT(stats.collected), href: "/admin/orders?payment=paid" },
  ];
  const waiting = queues.toVerify.length + queues.toConfirm.length + queues.toRefund.length;

  return (
    <div className="grid gap-8">
      <h1 className="t-2">Overview</h1>

      <ul className="tray adm-stats">
        {tiles.map((t) => (
          <li key={t.label}>
            <Link href={t.href}>
              <span className="adm-stat-value">{t.value}</span>
              <span className="hint">{t.label}</span>
            </Link>
          </li>
        ))}
      </ul>

      <Queue title="Check these payments" help="Find each transaction ID in your bKash or Nagad messages before you send anything." orders={queues.toVerify} more="/admin/orders?payment=review" />
      <Queue title="Confirm these orders" help="Call or message the customer, then confirm. The longest waiting is first." orders={queues.toConfirm} more="/admin/orders?status=pending" />
      <Queue title="Return money for these" help="They are cancelled but marked as paid." orders={queues.toRefund} more="/admin/orders?status=cancelled&payment=paid" />

      {!waiting && (
        <div className="panel adm-empty">
          <p className="font-semibold">Nothing is waiting for you.</p>
          <p className="hint">{stats.allOrders ? "New orders and payments to check will show here." : "When a shopper places the first order, it will show here."}</p>
        </div>
      )}

      <section className="grid gap-3">
        <div>
          <h2 className="t-3">Running low</h2>
          <p className="hint">Visible products with {LOW_STOCK} or fewer left.</p>
        </div>
        {low.length ? (
          <ul className="panel adm-rows">
            {low.map((item) => (
              <li key={item.variantId}>
                <Link href={`/admin/products/${item.productId}#stock`} className="adm-line">
                  <span className="flex min-w-0 items-center gap-2.5">
                    {item.swatch && <span className="adm-dot" style={{ background: item.swatch }} />}
                    <span className="truncate">{item.name}{item.variantName ? `, ${item.variantName}` : ""}</span>
                  </span>
                  <span className={item.stock ? "shrink-0 font-semibold" : "error-text shrink-0"}>{item.stock ? `${item.stock} left` : "Sold out"}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="panel adm-empty hint">Everything on sale has more than {LOW_STOCK} in stock.</p>
        )}
      </section>

      {missing.length > 0 && (
        <p className="adm-alert">
          Your shop is still missing {new Intl.ListFormat("en-GB").format(missing as string[])}.{" "}
          <Link href="/admin/settings" className="link">Add them in settings</Link>
        </p>
      )}
    </div>
  );
}
