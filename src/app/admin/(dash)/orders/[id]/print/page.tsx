import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/admin/PrintButton";
import { METHOD_LABEL, PAYMENT_LABEL, amountToCollect, formatDateTime } from "@/lib/admin/labels";
import { requireAdmin } from "@/lib/admin/session";
import { ZONE_LABEL } from "@/lib/delivery";
import { formatBDT } from "@/lib/money";
import { getOrder } from "@/lib/orders";
import { getSettings } from "@/lib/settings";
import { SITE } from "@/lib/site";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await requireAdmin();
  return { title: `Packing slip ${(await params).id}` };
}

export default async function PackingSlipPage({ params }: Props) {
  await requireAdmin();
  const order = await getOrder((await params).id);
  if (!order) notFound();
  const settings = await getSettings();
  const collect = amountToCollect(order);

  return (
    <div className="grid gap-5">
      <div className="adm-noprint flex flex-wrap items-center justify-between gap-3">
        <Link href={`/admin/orders/${order.id}`} className="link">Back to the order</Link>
        <PrintButton />
      </div>
      <article className="panel adm-slip">
        <header className="flex flex-wrap justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl">{SITE.name}</h1>
            {settings.supportPhone && <p>{settings.supportPhone}</p>}
          </div>
          <div className="sm:text-right">
            <p className="text-lg font-semibold">Order {order.id}</p>
            <p>{formatDateTime(order.createdAt)}</p>
            {order.status === "cancelled" && <p className="error-text">Cancelled. Do not send.</p>}
          </div>
        </header>
        <div className="adm-slip-to">
          <h2 className="t-3">Deliver to</h2>
          <p className="text-xl font-semibold">{order.customerName}</p>
          <p className="text-xl tabular-nums">{order.phone}</p>
          <p className="whitespace-pre-line break-words">{order.address}</p>
          <p>{order.district} ({ZONE_LABEL[order.zone]})</p>
          {order.note && <p className="break-words">Note: {order.note}</p>}
        </div>
        <table className="adm-table">
          <thead>
            <tr><th scope="col">Item</th><th scope="col">Qty</th><th scope="col">Price</th><th scope="col">Amount</th></tr>
          </thead>
          <tbody>
            {order.items.map((i) => (
              <tr key={i.variantId}>
                <td>{i.name}{i.variantName ? `, ${i.variantName}` : ""}</td>
                <td>{i.qty}</td>
                <td>{formatBDT(i.unitPrice)}</td>
                <td>{formatBDT(i.unitPrice * i.qty)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr><th scope="row" colSpan={3}>Items</th><td>{formatBDT(order.subtotal)}</td></tr>
            <tr><th scope="row" colSpan={3}>Delivery</th><td>{formatBDT(order.deliveryFee)}</td></tr>
            <tr className="font-semibold"><th scope="row" colSpan={3}>Total</th><td>{formatBDT(order.total)}</td></tr>
          </tfoot>
        </table>
        <p className="adm-collect">
          {collect ? `Collect ${formatBDT(collect)} in cash` : order.paymentStatus === "paid" ? "Already paid. Collect nothing." : `Payment: ${PAYMENT_LABEL[order.paymentStatus].toLowerCase()}`}
        </p>
        <p>Paid by: {METHOD_LABEL[order.paymentMethod]}{order.trxId ? ` (transaction ID ${order.trxId})` : ""}</p>
      </article>
    </div>
  );
}
