import { gatewayConfigured } from "../orders";
import { saveSettings } from "../settings";
import type { StoreSettings } from "../types";
import { fieldErrors } from "./input";
import { settingsSchema } from "./settings-input";

export type SaveSettingsResult =
  | { ok: true; settings: StoreSettings }
  | { ok: false; message: string; errors: Record<string, string> };

export async function updateSettings(input: unknown): Promise<SaveSettingsResult> {
  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Some settings need fixing. Check the marked fields.", errors: fieldErrors(parsed.error) };
  }
  const next = parsed.data;
  if (!next.codEnabled && !next.bkashNumber && !next.nagadNumber && !gatewayConfigured()) {
    const message = "Shoppers need at least one way to pay. Turn on cash on delivery or add a bKash or Nagad number.";
    return { ok: false, message, errors: { codEnabled: message } };
  }
  await saveSettings(next);
  return { ok: true, settings: next };
}

/** What the settings page may say about online payment. Never includes the credentials themselves. */
export function gatewayState(): "off" | "sandbox" | "live" {
  if (!gatewayConfigured()) return "off";
  return process.env.SSLCZ_LIVE === "true" ? "live" : "sandbox";
}
