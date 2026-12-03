import type { Metadata } from "next";
import Link from "next/link";
import { CopyButton } from "@/components/checkout/CopyButton";
import { ItemList, Totals } from "@/components/checkout/ItemList";
import { METHOD_LABEL, canPayOnline, cancelledByShop, nextSteps, orderHeadline, paymentSentence, timeline } from "@/components/checkout/order-copy";
import { OrderTimeline } from "@/components/checkout/OrderTimeline";
import { PayActions } from "@/components/checkout/PayActions";
import { SupportLinks } from "@/components/checkout/SupportLinks";
import { TrackForm } from "@/components/checkout/TrackForm";
import { normaliseOrderId } from "@/components/checkout/track-view";
import { ZONE_LABEL } from "@/lib/delivery";
import { formatBDT } from "@/lib/money";
import { GATEWAY_HOLD_MINUTES, getOrderByToken, orderEvents } from "@/lib/orders";
import { isTestMode } from "@/lib/payments/sslcommerz";
import { getSettings } from "@/lib/settings";

// The address of this page contains the order's access token.
export const metadata: Metadata = { title: "Your order", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function OrderPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ t?: string | string[] }>;
}) {
  const [{ id }, { t }] = await Promise.all([params, searchParams]);
  const order = typeof t === "string" && t ? await getOrderByToken(id, t) : null;

  // Same answer whether the order is missing or the token is wrong.
  if (!order || typeof t !== "string") {
    return (
      <div className="shell pt-28 pb-24 md:pt-36">
        <h1 className="t-1">Find your order</h1>
        <p className="t-lead mt-4 mb-10">This link does not open an order. Enter your order number and mobile number instead.</p>
        <TrackForm orderId={normaliseOrderId(id) ?? ""} />
      </div>
    );
  }

  const [settings, events] = await Promise.all([getSettings(), orderEvents(order.id)]);
  const byShop = cancelledByShop(order, events);
  const { title, body } = orderHeadline(order, byShop);
  const canPay = canPayOnline(order, byShop);
  const moving = order.status !== "cancelled" && order.status !== "delivered";
  const steps = nextSteps(order, GATEWAY_HOLD_MINUTES);
  const eta = order.zone === "dhaka" ? settings.etaDhaka : settings.etaOutside;

  return (
    <div className="shell pt-28 pb-24 md:pt-36">
      <header className="max-w-3xl">
        <h1 className="t-1">{title}</h1>
        <p className="t-lead mt-4">{body}</p>
      </header>

      {canPay && (
        <div className="mt-8 grid gap-3">
          <PayActions
            orderId={order.id} token={t} amount={formatBDT(order.total)}
            retry={order.paymentStatus === "failed"} canCheck={events.some((e) => e.kind === "payment-started")}
          />
          {isTestMode() && <p className="font-semibold text-hibiscus">Test mode: no real money is taken.</p>}
        </div>
      )}

      <div className="tray mt-10 md:grid-cols-[1fr_1.35fr_1fr]">
        <section className="grid content-start justify-items-start gap-2 bg-velvet p-6 text-champagne md:p-8">
          <h2 className="font-body text-base font-medium">Order number</h2>
          {/* Body face on purpose: Bodoni's hairlines make letters like H hard to read back to someone. */}
          <p className="text-3xl font-semibold tracking-wider select-all">{order.id}</p>
          <CopyButton value={order.id} label="Copy order number" className="btn btn-line btn-sm mt-2" />
        </section>
        <section className="grid content-start gap-2 bg-porcelain p-6 md:p-8">
          <h2 className="font-body text-base font-medium text-muted">Payment</h2>
          <p className="t-3">{METHOD_LABEL[order.paymentMethod]}</p>
          <p>{paymentSentence(order)}</p>
        </section>
        <section className="grid content-start gap-2 bg-porcelain p-6 md:p-8">
          <h2 className="font-body text-base font-medium text-muted">{moving || canPay ? "Estimated delivery" : "Delivery"}</h2>
          <p className="t-3">{moving || canPay ? eta : order.status === "delivered" ? "Delivered" : "Cancelled"}</p>
          <p>{ZONE_LABEL[order.zone]}</p>
        </section>
      </div>

      <div className="mt-14 grid items-start gap-14 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:gap-20">
        <div className="grid gap-14">
          <section aria-labelledby="items-title">
            <h2 id="items-title" className="t-2 mb-6">What you ordered</h2>
            <div className="grid gap-4">
              <ItemList items={order.items} />
              <Totals subtotal={order.subtotal} fee={order.deliveryFee} total={order.total} />
            </div>
          </section>
          <section aria-labelledby="address-title" className="border-t border-line pt-8">
            <h2 id="address-title" className="t-3 mb-3">Delivering to</h2>
            <p>{order.customerName}</p>
            <p className="break-words whitespace-pre-line">{order.address}</p>
            <p>{order.district}</p>
            <p>{order.phone}</p>
            {order.email && <p className="break-all">{order.email}</p>}
            {order.note && <p className="mt-3 break-words text-muted">Your note: {order.note}</p>}
          </section>
        </div>

        <div className="grid gap-12">
          <section aria-labelledby="progress-title">
            <h2 id="progress-title" className="t-3 mb-5">Progress</h2>
            <OrderTimeline steps={timeline(order, events)} />
          </section>
          {steps.length > 0 && (
            <section aria-labelledby="next-title" className="border-t border-line pt-8">
              <h2 id="next-title" className="t-3 mb-4">What happens next</h2>
              <ol className="grid list-decimal gap-2 pl-5 marker:text-bronze">
                {steps.map((step) => <li key={step}>{step}</li>)}
              </ol>
            </section>
          )}
          <section aria-labelledby="help-title" className="border-t border-line pt-8">
            <h2 id="help-title" className="t-3 mb-3">Need to change something?</h2>
            <p className="mb-4">Message us with order number {order.id}. To come back later, bookmark this page or use <Link href="/track" className="link">order tracking</Link> with your mobile number.</p>
            <SupportLinks contact={settings} message={`Hello, I have a question about order ${order.id}.`} />
          </section>
          <Link href="/shop" className="btn btn-line justify-self-start">Continue shopping</Link>
        </div>
      </div>
    </div>
  );
}
