import type { Metadata } from "next";
import { SettingsForm } from "@/components/admin/SettingsForm";
import { requireAdmin } from "@/lib/admin/session";
import { gatewayState } from "@/lib/admin/settings";
import { getSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Settings" };

const GATEWAY = {
  off: {
    title: "Online payment is off",
    body: "To take cards and online banking, open an SSLCommerz merchant account. Whoever looks after your website then adds the live store ID and password to the hosting settings and switches live mode on.",
    tone: undefined,
  },
  sandbox: {
    title: "Online payment is in test mode",
    body: "Shoppers can choose it, but no real money moves. Do not send an order paid this way. Switch to your live SSLCommerz account before taking real orders.",
    tone: "warn",
  },
  live: { title: "Online payment is live", body: "Shoppers can pay by card or online banking through SSLCommerz, and real money moves.", tone: undefined },
} as const;

export default async function SettingsPage() {
  await requireAdmin();
  const gateway = GATEWAY[gatewayState()];
  return (
    <div className="grid gap-5">
      <h1 className="t-2">Settings</h1>
      <SettingsForm initial={await getSettings()} />
      <section className="adm-alert adm-form" data-tone={gateway.tone} aria-labelledby="gateway-title">
        <h2 id="gateway-title" className="t-3">{gateway.title}</h2>
        <p>{gateway.body}</p>
      </section>
    </div>
  );
}
