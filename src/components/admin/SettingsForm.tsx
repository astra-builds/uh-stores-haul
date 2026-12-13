"use client";

import { useState, useTransition } from "react";
import { saveSettingsAction } from "@/app/admin/(dash)/settings/actions";
import type { StoreSettings } from "@/lib/types";
import { Field } from "./Field";
import { useUnsavedWarning } from "./use-unsaved-warning";

type Values = Omit<StoreSettings, "deliveryDhaka" | "deliveryOutside"> & { deliveryDhaka: string; deliveryOutside: string };

const toValues = (s: StoreSettings): Values => ({ ...s, deliveryDhaka: String(s.deliveryDhaka), deliveryOutside: String(s.deliveryOutside) });

export function SettingsForm({ initial }: { initial: StoreSettings }) {
  const [form, setForm] = useState(() => toValues(initial));
  const [saved, setSaved] = useState(form);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<{ ok: boolean; message: string } | null>(null);
  const [saving, startSaving] = useTransition();
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);
  useUnsavedWarning(dirty && !saving);

  const set = (patch: Partial<Values>) => {
    setForm((f) => ({ ...f, ...patch }));
    setStatus(null);
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !(key in patch))));
  };

  function save(event: React.FormEvent) {
    event.preventDefault();
    startSaving(async () => {
      try {
        const result = await saveSettingsAction(form);
        if (!result.ok) {
          setErrors(result.errors);
          setStatus({ ok: false, message: result.message });
          return;
        }
        const next = toValues(result.settings);
        setErrors({});
        setForm(next);
        setSaved(next);
        setStatus({ ok: true, message: "Saved. The shop shows the new settings now." });
      } catch {
        setStatus({ ok: false, message: "Could not save. Check your internet connection and try again." });
      }
    });
  }

  const input = (key: Exclude<keyof Values, "codEnabled">, label: string, options: { hint?: string; mode?: "numeric" | "tel" | "url"; placeholder?: string; max?: number } = {}) => (
    <Field label={label} hint={options.hint} error={errors[key]}>
      {(props) => (
        <input
          {...props} value={form[key]} inputMode={options.mode} placeholder={options.placeholder} maxLength={options.max}
          onChange={(e) => set({ [key]: e.target.value })}
        />
      )}
    </Field>
  );

  return (
    <form onSubmit={save} noValidate className="adm-form grid gap-5">
      <section className="panel adm-card">
        <h2 className="t-3">Delivery</h2>
        <div className="adm-pair">
          {input("deliveryDhaka", "Charge inside Dhaka (taka)", { mode: "numeric" })}
          {input("etaDhaka", "Time inside Dhaka", { max: 40, placeholder: "1–3 days" })}
          {input("deliveryOutside", "Charge outside Dhaka (taka)", { mode: "numeric" })}
          {input("etaOutside", "Time outside Dhaka", { max: 40, placeholder: "3–5 days" })}
        </div>
      </section>

      <section className="panel adm-card">
        <h2 className="t-3">Ways to pay</h2>
        <div className="grid gap-1">
          <label className="adm-switch">
            <input type="checkbox" checked={form.codEnabled} onChange={(e) => set({ codEnabled: e.target.checked })} />
            <span><strong>Cash on delivery</strong><span className="hint block">Shoppers pay the courier.</span></span>
          </label>
          {errors.codEnabled && <p className="error-text">{errors.codEnabled}</p>}
        </div>
        <div className="adm-pair">
          {input("bkashNumber", "bKash number", { mode: "tel", placeholder: "01XXXXXXXXX", hint: "Leave empty to hide bKash." })}
          {input("nagadNumber", "Nagad number", { mode: "tel", placeholder: "01XXXXXXXXX", hint: "Leave empty to hide Nagad." })}
        </div>
        <p className="hint">Check these digit by digit. Shoppers send money to exactly these numbers.</p>
      </section>

      <section className="panel adm-card">
        <h2 className="t-3">Contact and messages</h2>
        <div className="adm-pair">
          {input("supportPhone", "Support phone", { mode: "tel", placeholder: "01XXXXXXXXX", hint: "Leave empty to hide it." })}
          {input("whatsappNumber", "WhatsApp number", { mode: "tel", placeholder: "01XXXXXXXXX", hint: "Leave empty to hide it." })}
        </div>
        {input("supportEmail", "Contact email", { max: 120, hint: "Shown to shoppers. Leave empty to hide it." })}
        {input("facebookUrl", "Facebook page link", { mode: "url", placeholder: "https://www.facebook.com/yourpage", hint: "Leave empty to hide it." })}
        {input("announcement", "Announcement", { max: 120, hint: "A short line shown to shoppers. Leave empty for none." })}
      </section>

      <div className="adm-savebar">
        <div className="adm-grow" role="status">
          {status ? <p className={status.ok ? "font-semibold" : "error-text"}>{status.message}</p> : <p className="hint">{dirty ? "You have changes that are not saved." : "No changes yet."}</p>}
        </div>
        <button type="submit" className="btn btn-primary btn-sm" disabled={saving || !dirty}>{saving ? "Saving…" : "Save settings"}</button>
      </div>
    </form>
  );
}
