import type { StoreSettings } from "@/lib/types";

export type Contact = Pick<StoreSettings, "whatsappNumber" | "supportPhone" | "supportEmail" | "facebookUrl">;

/** Ways to reach the shop that the owner has actually filled in. */
export function SupportLinks({ contact, message, className = "" }: { contact: Contact; message?: string; className?: string }) {
  const whatsapp = contact.whatsappNumber.replace(/\D/g, "").replace(/^0/, "880");
  const none = !whatsapp && !contact.supportPhone && !contact.supportEmail && !contact.facebookUrl;
  if (none) return <p className={className}>Message us on our Facebook page.</p>;
  return (
    <div className={`flex flex-wrap gap-3 ${className}`}>
      {whatsapp && (
        <a className="btn btn-line btn-sm" target="_blank" rel="noopener noreferrer" href={`https://wa.me/${whatsapp}${message ? `?text=${encodeURIComponent(message)}` : ""}`}>
          Message us on WhatsApp
        </a>
      )}
      {contact.supportPhone && <a className="btn btn-line btn-sm" href={`tel:${contact.supportPhone}`}>Call {contact.supportPhone}</a>}
      {contact.supportEmail && <a className="btn btn-line btn-sm" href={`mailto:${contact.supportEmail}`}>Email us</a>}
      {contact.facebookUrl && <a className="btn btn-line btn-sm" target="_blank" rel="noopener noreferrer" href={contact.facebookUrl}>Message us on Facebook</a>}
    </div>
  );
}
