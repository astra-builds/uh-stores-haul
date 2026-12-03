import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PaymentChip, StatusChip } from "@/components/admin/OrderBits";
import { ActionButton } from "@/components/admin/ActionButton";
import { PaymentControls, StatusControls } from "@/components/admin/OrderControls";
import { METHOD_LABEL, PAYMENT_LABEL, describeEvent, formatDateTime, telLink, whatsappLink } from "@/lib/admin/labels";
import { requireAdmin } from "@/lib/admin/session";
import { ZONE_LABEL } from "@/lib/delivery";
import { formatBDT } from "@/lib/money";
import { getOrder, orderEvents } from "@/lib/orders";
import { SITE } from "@/lib/site";
import { checkGatewayAction } from "../actions";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await requireAdmin();
  return { title: `Order ${(await params).id}` };
}

export default async function OrderPage({ params }: Props) {
  await requireAdmin();
  const order = await getOrder((await params).id);
  if (!order) notFound();
  const events = await orderEvents(order.id);
  const message = `Hello ${order.customerName}, this is ${SITE.name} about your order ${order.id} (${formatBDT(order.total)}).`;
  const shortStock = order.status !== "cancelled" && order.status === "pending" && events.some((e) => e.kind === "stock-short");
  const online = order.paymentMethod === "sslcommerz";
  const held = online && order.paymentStatus === "review" ? events.findLast((e) => e.kind === "payment:review" && e.detail) : undefined;
  const duplicate = events.findLast((e) => e.kind === "payment-duplicate");

  return (
    <div className="grid gap-5">
      <div className="grid gap-2">
        <Link href="/admin/orders" className="link justify-self-start text-[0.95rem]">All orders</Link>
        <h1 className="t-2">Order <span className="adm-id">{order.id}</span></h1>
        <div className="flex flex-wrap items-center gap-2">
          <StatusChip order={order} />
          <PaymentChip order={order} />
          <span className="hint">Placed {formatDateTime(order.createdAt)}</span>
        </div>
      </div>

      {shortStock && (
        <p className="adm-alert" data-tone="warn" role="alert">
          This customer paid after the items had sold to someone else. Restock the item, or cancel the order and return the money.
        </p>
      )}
      {order.status === "cancelled" && order.paymentStatus === "paid" && (
        <p className="adm-alert" data-tone="warn" role="alert">This order is cancelled but paid. Return {formatBDT(order.total)} to the customer, then mark it as refunded.</p>
      )}

      {duplicate && (
        <p className="adm-alert" data-tone="warn" role="alert">
          This customer was charged a second time (reference {duplicate.detail}). Return the extra payment from your SSLCommerz panel.
        </p>
      )}

      <div className="adm-detail">
        <div className="adm-detail-side">
          <StatusControls order={order} />

          <section className="panel adm-card" aria-labelledby="payment-title">
            <h2 id="payment-title" className="t-3">Payment</h2>
            <dl className="adm-facts">
              <dt>Method</dt><dd>{METHOD_LABEL[order.paymentMethod]}</dd>
              <dt>State</dt><dd>{PAYMENT_LABEL[order.paymentStatus]}</dd>
              <dt>Amount</dt><dd className="font-semibold">{formatBDT(order.total)}</dd>
              {order.trxId && <><dt>Transaction ID</dt><dd><strong className="adm-code adm-code-big">{order.trxId}</strong></dd></>}
            </dl>
            {held && <p className="adm-alert break-words" data-tone="warn">Held for you to check. {held.detail}</p>}
            <PaymentControls order={order} />
            {online && ["awaiting", "failed", "review"].includes(order.paymentStatus) && (
              <ActionButton action={checkGatewayAction} fields={{ id: order.id }} label="Check with SSLCommerz" />
            )}
          </section>
        </div>

        <div className="adm-detail-main">
          <section className="panel adm-card" aria-labelledby="customer-title">
            <h2 id="customer-title" className="t-3">Customer</h2>
            <div>
              <p className="text-lg font-semibold">{order.customerName}</p>
              <p className="tabular-nums">{order.phone}</p>
              {order.email && <p><a className="link break-all" href={`mailto:${order.email}`}>{order.email}</a></p>}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:flex">
              <a className="btn btn-primary btn-sm" href={telLink(order.phone)}>Call</a>
              <a className="btn btn-line btn-sm" href={whatsappLink(order.phone, message)} target="_blank" rel="noopener noreferrer">Message on WhatsApp</a>
            </div>
            <div>
              <p className="whitespace-pre-line break-words">{order.address}</p>
              <p>{order.district}</p>
              <p className="hint">{ZONE_LABEL[order.zone]}</p>
            </div>
            {order.note && <p className="adm-alert whitespace-pre-line break-words">Customer note: {order.note}</p>}
          </section>

          <section className="panel adm-card" aria-labelledby="items-title">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="items-title" className="t-3">Items</h2>
              <Link href={`/admin/orders/${order.id}/print`} className="btn btn-line btn-sm">Print packing slip</Link>
            </div>
            <ul className="adm-rows">
              {order.items.map((item) => (
                <li key={item.variantId} className="adm-item">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {item.image ? <img src={item.image} alt="" className="adm-thumb" /> : <span className="adm-thumb" />}
                  <span className="min-w-0">
                    <span className="block font-medium leading-snug">{item.name}</span>
                    <span className="hint block">{item.variantName ? `${item.variantName}, ` : ""}{item.qty} × {formatBDT(item.unitPrice)}</span>
                  </span>
                  <span className="font-semibold tabular-nums">{formatBDT(item.unitPrice * item.qty)}</span>
                </li>
              ))}
            </ul>
            <dl className="adm-totals">
              <dt>Items</dt><dd>{formatBDT(order.subtotal)}</dd>
              <dt>Delivery</dt><dd>{formatBDT(order.deliveryFee)}</dd>
              <dt>Total</dt><dd>{formatBDT(order.total)}</dd>
            </dl>
          </section>

          <section className="panel adm-card" aria-labelledby="history-title">
            <h2 id="history-title" className="t-3">History</h2>
            <ol className="adm-rows">
              {events.toReversed().map((e, i) => {
                const event = describeEvent(e.kind, e.detail);
                return (
                  <li key={i} className="py-2.5">
                    <p className="font-medium">{event.title}</p>
                    {event.detail && <p className="break-words">{event.detail}</p>}
                    <p className="hint">{formatDateTime(e.createdAt)}</p>
                  </li>
                );
              })}
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
}
