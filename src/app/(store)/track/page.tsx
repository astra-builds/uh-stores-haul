import type { Metadata } from "next";
import { SupportLinks } from "@/components/checkout/SupportLinks";
import { TrackForm } from "@/components/checkout/TrackForm";
import { getSettings } from "@/lib/settings";

export const metadata: Metadata = {
  title: "Track your order",
  description: "See where your UH Store's Haul order is with your order number and mobile number.",
};

export default async function TrackPage() {
  const settings = await getSettings();
  return (
    <div className="shell pt-28 pb-24 md:pt-36">
      <h1 className="t-1">Track your order</h1>
      <p className="t-lead mt-4 mb-10">Enter the order number from your confirmation and the mobile number you ordered with.</p>
      <TrackForm />
      <section aria-labelledby="lost-title" className="mt-16 max-w-xl border-t border-line pt-8">
        <h2 id="lost-title" className="t-3 mb-3">Lost your order number?</h2>
        <p className="mb-4">Message us from the mobile number you ordered with and we will look it up.</p>
        <SupportLinks contact={settings} message="Hello, I need help finding my order number." />
      </section>
    </div>
  );
}
