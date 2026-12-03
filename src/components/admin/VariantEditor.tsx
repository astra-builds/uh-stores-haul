"use client";

import { MAX_VARIANTS, PLAIN_VARIANT, type VariantForm } from "@/lib/admin/product-form";
import { toAsciiDigits } from "@/lib/admin/input";
import type { ProductImage } from "@/lib/types";
import { Field } from "./Field";

const NEW_SWATCH = "#b98f55";

type Props = {
  variants: VariantForm[];
  removed: VariantForm[];
  images: ProductImage[];
  errors: Record<string, string>;
  onChange: (variants: VariantForm[]) => void;
  onRemove: (index: number) => void;
  onRestore: (index: number) => void;
};

function StockInput({ value, onChange, error, label }: { value: string; onChange: (v: string) => void; error?: string; label: string }) {
  const step = (by: number) => {
    const current = Number(toAsciiDigits(value).trim() || 0);
    if (Number.isInteger(current)) onChange(String(Math.max(0, current + by)));
  };
  return (
    <Field label={label} error={error}>
      {(props) => (
        <span className="adm-stepper">
          <button type="button" onClick={() => step(-1)} aria-label={`One fewer, ${label.toLowerCase()}`}>−</button>
          <input {...props} inputMode="numeric" value={value} onChange={(e) => onChange(e.target.value)} onFocus={(e) => e.target.select()} />
          <button type="button" onClick={() => step(1)} aria-label={`One more, ${label.toLowerCase()}`}>+</button>
        </span>
      )}
    </Field>
  );
}

export function VariantEditor({ variants, removed, images, errors, onChange, onRemove, onRestore }: Props) {
  const plain = variants.length === 1 && variants[0].swatch === null;
  const update = (index: number, patch: Partial<VariantForm>) => onChange(variants.map((v, i) => (i === index ? { ...v, ...patch } : v)));
  const blank = (): VariantForm => ({ id: null, name: "", swatch: NEW_SWATCH, image: null, stock: "0", loadedStock: null });

  const startOptions = () => onChange([{ ...variants[0], name: "", swatch: NEW_SWATCH }, blank()]);
  const stopOptions = () => onChange([{ ...variants[0], name: PLAIN_VARIANT, swatch: null }]);

  return (
    <div className="grid gap-4">
      {errors.variants && <p className="error-text" data-error>{errors.variants}</p>}

      {plain ? (
        <>
          <StockInput label="How many in stock" value={variants[0].stock} onChange={(stock) => update(0, { stock })} error={errors["variants.0.stock"]} />
          <div className="grid justify-items-start gap-2">
            <button type="button" className="btn btn-line btn-sm" onClick={startOptions}>Add colours or options</button>
            <p className="hint">For products that come in more than one colour or style.</p>
          </div>
        </>
      ) : (
        <>
          <p className="hint">Each option has its own stock. The colour is the dot shoppers tap.</p>
          <ul className="grid gap-3">
            {variants.map((v, index) => {
              const error = (key: string) => errors[`variants.${index}.${key}`];
              const title = v.name.trim() || `Option ${index + 1}`;
              return (
                <li key={v.id ?? `new-${index}`} className="adm-variant" role="group" aria-label={title}>
                  <div className="adm-variant-fields">
                    <Field label="Option name" error={error("name")}>
                      {(props) => <input {...props} value={v.name} maxLength={40} placeholder="For example, Black" onChange={(e) => update(index, { name: e.target.value })} />}
                    </Field>
                    <Field label="Colour" error={error("swatch")} className="adm-colour">
                      {(props) => <input {...props} type="color" value={v.swatch ?? NEW_SWATCH} onChange={(e) => update(index, { swatch: e.target.value })} />}
                    </Field>
                  </div>
                  <StockInput label="In stock" value={v.stock} onChange={(stock) => update(index, { stock })} error={error("stock")} />
                  {images.length > 0 && (
                    <fieldset className="grid gap-1.5">
                      <legend className="label mb-1.5">Picture shown for this option</legend>
                      <div className="adm-pick">
                        {[null, ...images.map((i) => i.src)].map((src, choice) => (
                          <label key={src ?? "main"} data-chosen={v.image === src || undefined}>
                            <input type="radio" className="sr-only" name={`picture-${index}`} checked={v.image === src} onChange={() => update(index, { image: src })} />
                            {src ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={src} alt={`Picture ${choice}`} />
                            ) : (
                              <span>Main</span>
                            )}
                          </label>
                        ))}
                      </div>
                      {error("image") && <p className="error-text" data-error>{error("image")}</p>}
                    </fieldset>
                  )}
                  {variants.length > 1 && (
                    <button type="button" className="adm-mini adm-mini-danger justify-self-start" onClick={() => onRemove(index)}>Remove {title}</button>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn btn-line btn-sm" onClick={() => onChange([...variants, blank()])} disabled={variants.length >= MAX_VARIANTS}>Add another option</button>
            {variants.length === 1 && <button type="button" className="btn btn-line btn-sm" onClick={stopOptions}>Sell without options</button>}
          </div>
        </>
      )}

      {removed.length > 0 && (
        <ul className="grid gap-2" aria-label="Options to be removed">
          {removed.map((v, index) => (
            <li key={v.id} className="adm-removed">
              <span className="adm-grow">{v.name} is removed when you save. Past orders keep it.</span>
              <button type="button" className="adm-mini" onClick={() => onRestore(index)}>Undo</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
