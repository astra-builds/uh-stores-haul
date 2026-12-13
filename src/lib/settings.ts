import { db, writeTx } from "./db";
import type { StoreSettings } from "./types";

/** Delivery charges and times are placeholders until the owner confirms them in /admin. */
export const DEFAULT_SETTINGS: StoreSettings = {
  deliveryDhaka: 70,
  deliveryOutside: 130,
  etaDhaka: "1–3 days",
  etaOutside: "3–5 days",
  bkashNumber: "",
  nagadNumber: "",
  codEnabled: true,
  supportPhone: "",
  supportEmail: "taimurrahaman149@gmail.com",
  whatsappNumber: "",
  facebookUrl: "",
  announcement: "Cash on delivery available across Bangladesh",
};

export async function getSettings(): Promise<StoreSettings> {
  const client = await db();
  const { rows } = await client.execute("SELECT key, value FROM settings");
  const saved = Object.fromEntries(rows.map((r) => [String(r.key), JSON.parse(String(r.value))]));
  return { ...DEFAULT_SETTINGS, ...saved };
}

export async function saveSettings(patch: Partial<StoreSettings>): Promise<void> {
  await writeTx(async (tx) => {
    for (const [key, value] of Object.entries(patch)) {
      if (!(key in DEFAULT_SETTINGS) || value === undefined) continue;
      await tx.execute({
        sql: "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        args: [key, JSON.stringify(value)],
      });
    }
  });
}
