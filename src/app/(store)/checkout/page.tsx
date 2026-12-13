import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { orderNumber } from "@/lib/whatsapp-order";
import { CheckoutForm } from "@/components/checkout/CheckoutForm";
import { availablePaymentMethods } from "@/lib/orders";
import { isTestMode } from "@/lib/payments/sslcommerz";
import { getSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

export default async function CheckoutPage() {
  if (orderNumber()) redirect("/shop");
  const settings = await getSettings();
  const {
    deliveryDhaka, deliveryOutside, etaDhaka, etaOutside, bkashNumber, nagadNumber, whatsappNumber, supportPhone, supportEmail, facebookUrl,
  } = settings;
  return (
    <div className="shell pt-28 pb-24 md:pt-36">
      <h1 className="t-1 mb-8 md:mb-12">Checkout</h1>
      <CheckoutForm
        methods={availablePaymentMethods(settings)}
        settings={{ deliveryDhaka, deliveryOutside, etaDhaka, etaOutside, bkashNumber, nagadNumber, whatsappNumber, supportPhone, supportEmail, facebookUrl }}
        testMode={isTestMode()}
      />
    </div>
  );
}
