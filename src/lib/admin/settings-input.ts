import { z } from "zod";
import type { StoreSettings } from "../types";
import { normalisePhone } from "../validation";
import { toAsciiDigits, wholeNumber } from "./input";

const optionalPhone = z.string().trim().transform((value, ctx) => {
  if (!value) return "";
  const phone = normalisePhone(toAsciiDigits(value));
  if (!phone) {
    ctx.addIssue({ code: "custom", message: "Enter a mobile number like 01712345678, or leave it empty." });
    return z.NEVER;
  }
  return phone;
});

const httpsUrl = z.string().trim().max(300, "That link is too long.").transform((value, ctx) => {
  if (!value) return "";
  const full = /^(www\.|m\.)?(facebook|fb)\.com\//i.test(value) ? `https://${value}` : value;
  try {
    const url = new URL(full);
    if (url.protocol === "https:" && url.hostname.includes(".") && !url.username && !url.password) return url.href;
  } catch {
    // Fall through to the message below.
  }
  ctx.addIssue({ code: "custom", message: "Paste the full link, starting with https://, or leave it empty." });
  return z.NEVER;
});

const charge = wholeNumber({ empty: "Enter the delivery charge in taka, or 0 for free delivery.", min: 0, max: 10_000 });
const eta = z.string().trim().min(1, "Say how long delivery takes, like 1–3 days.").max(40, "Keep this under 40 characters.");

export const settingsSchema = z.object({
  deliveryDhaka: charge,
  deliveryOutside: charge,
  etaDhaka: eta,
  etaOutside: eta,
  bkashNumber: optionalPhone,
  nagadNumber: optionalPhone,
  codEnabled: z.boolean(),
  supportPhone: optionalPhone,
  supportEmail: z.union([z.literal(""), z.email("Check the email address, or leave it empty.")]),
  whatsappNumber: optionalPhone,
  facebookUrl: httpsUrl,
  announcement: z.string().trim().max(120, "Keep the announcement under 120 characters."),
}) satisfies z.ZodType<StoreSettings, unknown>;
