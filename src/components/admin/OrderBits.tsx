import Link from "next/link";
import { METHOD_LABEL, PAYMENT_LABEL, STATUS_LABEL, formatShortDateTime, itemCount } from "@/lib/admin/labels";
import { formatBDT } from "@/lib/money";
import type { Order } from "@/lib/types";

export function StatusChip({ order }: { order: Pick<Order, "status"> }) {
  return <span className="adm-chip" data-status={order.status}>{STATUS_LABEL[order.status]}</span>;
}

export function PaymentChip({ order }: { order: Pick<Order, "paymentStatus" | "paymentMethod"> }) {
  const label = order.paymentStatus === "unpaid" && order.paymentMethod === "cod" ? "Cash due" : PAYMENT_LABEL[order.paymentStatus];
  return <span className="adm-chip" data-payment={order.paymentStatus}>{label}</span>;
}

export function OrderList({ orders }: { orders: Order[] }) {
  return (
    <ul className="panel adm-rows">
      {orders.map((order) => (
        <li key={order.id}>
          <Link href={`/admin/orders/${order.id}`} className="adm-order">
            <span className="truncate font-semibold">{order.customerName}</span>
            <span className="text-right font-semibold tabular-nums">{formatBDT(order.total)}</span>
            <span className="hint adm-order-wide">{order.id}, {formatShortDateTime(order.createdAt)}</span>
            <span className="hint adm-order-wide">{itemCount(order)} {itemCount(order) === 1 ? "piece" : "pieces"} to {order.district}</span>
            <span className="adm-order-wide adm-order-chips">
              <StatusChip order={order} />
              <PaymentChip order={order} />
              {order.paymentMethod !== "cod" && (
                <span className="hint">
                  {METHOD_LABEL[order.paymentMethod]}
                  {order.paymentStatus === "review" && order.trxId && <> ID <strong className="adm-code">{order.trxId}</strong></>}
                </span>
              )}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
