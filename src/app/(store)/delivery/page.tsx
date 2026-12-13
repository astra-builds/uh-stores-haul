import type { Metadata } from "next";
import Link from "next/link";
import { FIGURES } from "@/components/checkout/figures";
import { SupportLinks } from "@/components/checkout/SupportLinks";
import { ZONE_LABEL, deliveryFee } from "@/lib/delivery";
import { formatBDT } from "@/lib/money";
import { availablePaymentMethods } from "@/lib/orders";
import { getSettings } from "@/lib/settings";
import { ZONES, type PaymentMethod, type StoreSettings } from "@/lib/types";
import { orderNumber } from "@/lib/whatsapp-order";

export const metadata: Metadata = {
  title: "Delivery, payment and returns",
  description: "Delivery charges and estimated times inside and outside Dhaka city, ways to pay, and how to ask about returns or exchanges.",
};

function paymentCopy(method: PaymentMethod, settings: StoreSettings): { title: string; text: string } {
  switch (method) {
    case "cod":
      return { title: "Cash on delivery", text: "Place your order now and pay the courier in cash when the parcel arrives." };
    case "bkash":
      return { title: "bKash Send Money", text: `Send the order total to ${settings.bkashNumber} and enter the transaction ID at checkout. We check it by hand before confirming.` };
    case "nagad":
      return { title: "Nagad Send Money", text: `Send the order total to ${settings.nagadNumber} and enter the transaction ID at checkout. We check it by hand before confirming.` };
    case "sslcommerz":
      return { title: "Online payment", text: "Pay by card, mobile banking or internet banking on SSLCommerz's secure page. We never see or store your card details." };
  }
}

export default async function DeliveryPage() {
  const settings = await getSettings();
  const chatOrders = Boolean(orderNumber());
  const methods = chatOrders ? [] : availablePaymentMethods(settings);
  return (
    <div className="shell pt-28 pb-24 md:pt-36">
      <h1 className="t-1 max-w-4xl">Delivery, payment and returns</h1>

      <section aria-labelledby="delivery-title" className="mt-12 md:mt-16">
        <h2 id="delivery-title" className="t-2 mb-6">Delivery charges and times</h2>
        <div className="tray md:grid-cols-2">
          {ZONES.map((zone) => (
            <div key={zone} className="grid gap-3 bg-porcelain p-6 md:p-9">
              <h3 className="t-3">{ZONE_LABEL[zone]}</h3>
              <p className={`${FIGURES} text-5xl leading-tight`}>{formatBDT(deliveryFee(zone, settings))}</p>
              <p>Estimated time: {zone === "dhaka" ? settings.etaDhaka : settings.etaOutside}</p>
            </div>
          ))}
        </div>
        <p className="hint mt-4 max-w-2xl">The charge is per order. Times are estimates and can change with the courier, weather and holidays.</p>
      </section>

      <div className="mt-16 grid gap-16 lg:grid-cols-2 lg:gap-20">
        <section aria-labelledby="payment-title">
          <h2 id="payment-title" className="t-2 mb-6">Ways to pay</h2>
          {methods.length === 0 ? (
            <p>{chatOrders ? "Send your order to us on WhatsApp and we agree payment with you in the chat." : "Online checkout is paused for the moment. Message us to place an order."}</p>
          ) : (
            <dl className="divide-y divide-line border-y border-line">
              {methods.map((m) => {
                const copy = paymentCopy(m, settings);
                return (
                  <div key={m} className="py-5">
                    <dt className="font-semibold">{copy.title}</dt>
                    <dd className="mt-1 break-words">{copy.text}</dd>
                  </div>
                );
              })}
            </dl>
          )}
        </section>

        <section aria-labelledby="returns-title">
          <h2 id="returns-title" className="t-2 mb-6">Returns and exchanges</h2>
          <div className="grid gap-4 border-t border-line pt-5">
            <p>If something arrives damaged, is not what you ordered, or you would like to exchange it, message us with your order number and clear photos. We will reply with what can be done.</p>
            <p>Please message us before sending anything back.</p>
            <SupportLinks contact={settings} message="Hello, I need help with a return or exchange." />
          </div>
        </section>
      </div>

      <div className="mt-16 flex flex-wrap gap-3 border-t border-line pt-8">
        <Link href="/shop" className="btn btn-primary">Browse the shop</Link>
        {!chatOrders && <Link href="/track" className="btn btn-line">Track an order</Link>}
      </div>
    </div>
  );
}
