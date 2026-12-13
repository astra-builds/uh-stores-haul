import Image from "next/image";
import Link from "next/link";
import { availablePaymentMethods } from "@/lib/orders";
import { getSettings } from "@/lib/settings";
import { SITE } from "@/lib/site";
import { CATEGORIES, type PaymentMethod } from "@/lib/types";
import { orderNumber } from "@/lib/whatsapp-order";

const PAYMENT_NAMES: Record<PaymentMethod, string> = {
  cod: "Cash on delivery",
  bkash: "bKash",
  nagad: "Nagad",
  sslcommerz: "Cards and online banking through SSLCommerz",
};

export async function Footer() {
  const settings = await getSettings();
  const chatOrders = Boolean(orderNumber());
  const methods = chatOrders ? [] : availablePaymentMethods(settings);
  const whatsapp = settings.whatsappNumber.replace(/\D/g, "").replace(/^0/, "880");
  return (
    <footer className="bg-velvet text-champagne">
      <div className="shell grid gap-12 py-20 md:grid-cols-[1.3fr_1fr_1fr]">
        <div>
          <Image src="/brand/logo-champagne.png" alt={`${SITE.name}, ${SITE.tagline.toLowerCase()}`} width={544} height={592} className="h-auto w-52" />
        </div>
        <nav aria-label="Shop by category">
          <h2 className="t-3 mb-4">Shop</h2>
          <ul className="grid gap-2 text-champagne/80">
            {CATEGORIES.map((c) => (
              <li key={c.id}><Link className="hover:text-champagne" href={`/shop?category=${c.id}`}>{c.name}</Link></li>
            ))}
          </ul>
        </nav>
        <div className="grid content-start gap-8">
          <div>
            <h2 className="t-3 mb-4">Help</h2>
            <ul className="grid gap-2 text-champagne/80">
              {!chatOrders && <li><Link className="hover:text-champagne" href="/track">Track your order</Link></li>}
              <li><Link className="hover:text-champagne" href="/delivery">Delivery, payment and returns</Link></li>
              {settings.supportPhone && <li><a className="hover:text-champagne" href={`tel:${settings.supportPhone}`}>Call {settings.supportPhone}</a></li>}
              {settings.supportEmail && <li><a className="break-all hover:text-champagne" href={`mailto:${settings.supportEmail}`}>{settings.supportEmail}</a></li>}
              {whatsapp && <li><a className="hover:text-champagne" href={`https://wa.me/${whatsapp}`} rel="noopener noreferrer" target="_blank">Message us on WhatsApp</a></li>}
              {settings.facebookUrl && <li><a className="hover:text-champagne" href={settings.facebookUrl} rel="noopener noreferrer" target="_blank">Follow us on Facebook</a></li>}
            </ul>
          </div>
          {methods.length > 0 && (
            <div>
              <h2 className="t-3 mb-3">Ways to pay</h2>
              <ul className="grid gap-1 text-champagne/80">{methods.map((m) => <li key={m}>{PAYMENT_NAMES[m]}</li>)}</ul>
            </div>
          )}
        </div>
      </div>
      <div className="border-t border-champagne/15">
        <p className="shell py-6 text-sm text-champagne/65">© {new Date().getFullYear()} {SITE.name}. Prices in Bangladeshi taka.</p>
      </div>
    </footer>
  );
}
