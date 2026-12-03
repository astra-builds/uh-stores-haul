"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { saveProductAction } from "@/app/admin/(dash)/products/actions";
import type { ProductForm, VariantForm } from "@/lib/admin/product-form";
import { slugify } from "@/lib/admin/slug";
import { CATEGORIES, type CategoryId, type ProductImage } from "@/lib/types";
import { Field } from "./Field";
import { PictureManager } from "./PictureManager";
import { VariantEditor } from "./VariantEditor";
import { useUnsavedWarning } from "./use-unsaved-warning";

export function ProductEditor({ initial, justAdded = false }: { initial: ProductForm; justAdded?: boolean }) {
  const router = useRouter();
  const isNew = initial.id === null;
  const [form, setForm] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [removedVariants, setRemovedVariants] = useState<VariantForm[]>([]);
  const [removedImages, setRemovedImages] = useState<ProductImage[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<{ ok: boolean; message: string; notes: string[] } | null>(
    justAdded ? { ok: true, message: "Product added.", notes: [] } : null,
  );
  const [uploading, setUploading] = useState(false);
  const [saving, startSaving] = useTransition();
  const [attemptNumber, setAttemptNumber] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);
  useUnsavedWarning(dirty && !saving);

  const set = (patch: Partial<ProductForm>) => {
    setForm((f) => ({ ...f, ...patch }));
    setStatus(null);
    // A mark goes away as soon as its field is touched; the next save checks everything again.
    const touched = Object.keys(patch).filter((key) => patch[key as keyof ProductForm] !== form[key as keyof ProductForm]);
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([path]) => !touched.includes(path.split(".")[0]))));
  };

  // After a refused save, bring the first marked field into view.
  useEffect(() => {
    if (!attemptNumber) return;
    formRef.current?.querySelector("[data-error]")?.closest(".field, fieldset, section")?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [attemptNumber]);

  function save(event: React.FormEvent) {
    event.preventDefault();
    if (uploading) return;
    startSaving(async () => {
      try {
        const result = await saveProductAction(form);
        if (!result.ok) {
          setErrors(result.errors);
          setStatus({ ok: false, message: result.message, notes: [] });
          setAttemptNumber((n) => n + 1);
          return;
        }
        setErrors({});
        setForm(result.product);
        setSaved(result.product);
        setRemovedVariants([]);
        setRemovedImages([]);
        setStatus({ ok: true, message: "Saved.", notes: result.notes });
        if (isNew) router.replace(`/admin/products/${result.product.id}?added=1`);
      } catch {
        setStatus({ ok: false, message: "Could not save. Check your internet connection and try again.", notes: [] });
      }
    });
  }

  function removeImage(index: number) {
    const image = form.images[index];
    setRemovedImages((list) => [...list, image]);
    set({
      images: form.images.filter((_, i) => i !== index),
      variants: form.variants.map((v) => (v.image === image.src ? { ...v, image: null } : v)),
    });
  }

  function removeVariant(index: number) {
    const variant = form.variants[index];
    if (variant.id) setRemovedVariants((list) => [...list, variant]);
    set({ variants: form.variants.filter((_, i) => i !== index), removed: variant.id ? [...form.removed, variant.id] : form.removed });
  }

  function restoreVariant(index: number) {
    const variant = removedVariants[index];
    setRemovedVariants((list) => list.filter((_, i) => i !== index));
    // A single plain product gaining an option back needs a colour on both.
    const current = form.variants.map((v) => (v.swatch === null ? { ...v, name: "", swatch: "#b98f55" } : v));
    set({ variants: [...current, variant], removed: form.removed.filter((id) => id !== variant.id) });
  }

  const text = (key: "name" | "price" | "compareAt" | "summary" | "description" | "details" | "slug" | "sort") => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set({ [key]: e.target.value }),
  });

  return (
    <form ref={formRef} onSubmit={save} noValidate className="adm-form grid gap-5">
      <section className="panel adm-card">
        <h2 className="t-3">Name and price</h2>
        <Field label="Product name" error={errors.name}>
          {(props) => (
            <input
              {...props} value={form.name} maxLength={80}
              onChange={(e) => {
                const name = e.target.value;
                // Keep suggesting a web address for a new product until the owner writes their own.
                const follow = isNew && (form.slug === "" || form.slug === slugify(form.name));
                set(follow ? { name, slug: slugify(name) } : { name });
              }}
            />
          )}
        </Field>
        <Field label="Category" error={errors.category}>
          {(props) => (
            <select {...props} value={form.category} onChange={(e) => set({ category: e.target.value as CategoryId })}>
              <option value="" disabled>Choose a category</option>
              {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          )}
        </Field>
        <div className="adm-pair">
          <Field label="Price in taka" error={errors.price}>
            {(props) => <input {...props} inputMode="numeric" {...text("price")} />}
          </Field>
          <Field label="Old price (optional)" hint="Shown crossed out. Only use a price you really charged." error={errors.compareAt}>
            {(props) => <input {...props} inputMode="numeric" {...text("compareAt")} />}
          </Field>
        </div>
      </section>

      <section className="panel adm-card">
        <h2 className="t-3">Pictures</h2>
        <PictureManager
          images={form.images} removed={removedImages} error={errors.images} onBusy={setUploading}
          onAdd={(image) => {
            setForm((f) => ({ ...f, images: [...f.images, image] }));
            setStatus(null);
          }}
          onChange={(images) => set({ images })}
          onRemove={removeImage}
          onRestore={(index) => {
            set({ images: [...form.images, removedImages[index]] });
            setRemovedImages((list) => list.filter((_, i) => i !== index));
          }}
        />
      </section>

      <section className="panel adm-card" id="stock">
        <h2 className="t-3">Stock and options</h2>
        <VariantEditor
          variants={form.variants} removed={removedVariants} images={form.images} errors={errors}
          onChange={(variants) => set({ variants })} onRemove={removeVariant} onRestore={restoreVariant}
        />
      </section>

      <section className="panel adm-card">
        <h2 className="t-3">Description</h2>
        <Field label="One short line" hint="Shown under the name in the shop." error={errors.summary}>
          {(props) => <input {...props} maxLength={160} {...text("summary")} />}
        </Field>
        <Field label="Full description" error={errors.description}>
          {(props) => <textarea {...props} rows={5} maxLength={3000} {...text("description")} />}
        </Field>
        <Field label="Details" hint="One on each line, such as size or what is in the set. Only write what you know is true." error={errors.details}>
          {(props) => <textarea {...props} rows={4} {...text("details")} />}
        </Field>
      </section>

      <section className="panel adm-card">
        <h2 className="t-3">In the shop</h2>
        <label className="adm-switch">
          <input type="checkbox" checked={form.active} onChange={(e) => set({ active: e.target.checked })} />
          <span><strong>Show in the shop</strong><span className="hint block">Turn off to hide it without losing anything.</span></span>
        </label>
        <label className="adm-switch">
          <input type="checkbox" checked={form.featured} onChange={(e) => set({ featured: e.target.checked })} />
          <span><strong>Feature it</strong><span className="hint block">Featured products are listed first and can appear on the front page.</span></span>
        </label>
        <Field label="Position" hint="Lower numbers come first." error={errors.sort}>
          {(props) => <input {...props} inputMode="numeric" {...text("sort")} />}
        </Field>
        <Field
          label="Web address"
          hint={isNew ? "The end of the product's link. Filled in from the name." : "The end of the product's link. Changing it breaks links you have already shared."}
          error={errors.slug}
        >
          {(props) => <input {...props} autoCapitalize="none" spellCheck={false} maxLength={80} {...text("slug")} />}
        </Field>
        {!isNew && saved.active && <Link href={`/product/${saved.slug}`} target="_blank" className="link justify-self-start">See it in the shop</Link>}
      </section>

      <div className="adm-savebar">
        <div className="adm-grow" role="status">
          {status ? (
            <>
              <p className={status.ok ? "font-semibold" : "error-text"}>{status.message}</p>
              {status.notes.map((n) => <p key={n} className="text-[0.95rem]">{n}</p>)}
            </>
          ) : (
            <p className="hint">{dirty ? "You have changes that are not saved." : isNew ? "Fill in the details, then add it." : "No changes yet."}</p>
          )}
        </div>
        <button type="submit" className="btn btn-primary btn-sm" disabled={saving || uploading || (!dirty && !isNew)}>
          {uploading ? "Uploading…" : saving ? "Saving…" : isNew ? "Add product" : "Save product"}
        </button>
      </div>
    </form>
  );
}
