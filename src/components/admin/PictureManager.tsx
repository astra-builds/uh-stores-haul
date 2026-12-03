"use client";

import { useState } from "react";
import { uploadImageAction } from "@/app/admin/(dash)/products/actions";
import { MAX_IMAGES } from "@/lib/admin/product-form";
import type { ProductImage } from "@/lib/types";
import { shrinkImage } from "./shrink-image";

type Props = {
  images: ProductImage[];
  removed: ProductImage[];
  onAdd: (image: ProductImage) => void;
  onChange: (images: ProductImage[]) => void;
  onRemove: (index: number) => void;
  onRestore: (index: number) => void;
  onBusy: (busy: boolean) => void;
  error?: string;
};

export function PictureManager({ images, removed, onAdd, onChange, onRemove, onRestore, onBusy, error }: Props) {
  const [progress, setProgress] = useState("");
  const [problems, setProblems] = useState<string[]>([]);

  async function upload(files: File[]) {
    const room = MAX_IMAGES - images.length;
    const chosen = files.slice(0, Math.max(room, 0));
    const failed = files.length > chosen.length ? [`A product can have ${MAX_IMAGES} pictures. The rest were left out.`] : [];
    setProblems(failed);
    onBusy(true);
    for (const [index, file] of chosen.entries()) {
      setProgress(`Uploading picture ${index + 1} of ${chosen.length}…`);
      try {
        const smaller = await shrinkImage(file).catch(() => null);
        if (!smaller) {
          failed.push(`${file.name} could not be opened. Choose a JPG, PNG or WebP picture.`);
          continue;
        }
        const data = new FormData();
        data.set("file", smaller, "picture");
        const result = await uploadImageAction(data);
        if (result.ok) onAdd({ src: result.src, alt: "", kind: "photo" });
        else failed.push(`${file.name}: ${result.message}`);
      } catch {
        failed.push(`${file.name} did not upload. Check your internet connection and try again.`);
      }
    }
    setProblems([...failed]);
    setProgress("");
    onBusy(false);
  }

  const move = (from: number, to: number) => {
    const next = [...images];
    next.splice(to, 0, ...next.splice(from, 1));
    onChange(next);
  };

  return (
    <div className="grid gap-4">
      <p className="hint">The first picture is the main one. Mark computer-made pictures as illustrations so shoppers are not misled.</p>
      {images.length > 0 && (
        <ul className="adm-pictures">
          {images.map((image, index) => (
            <li key={image.src} className="adm-picture">
              <div className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={image.src} alt={`Picture ${index + 1}`} />
                {index === 0 && <span className="adm-chip adm-main-tag">Main picture</span>}
              </div>
              <label className="field">
                <span className="sr-only">Type of picture {index + 1}</span>
                <select
                  className="input adm-input-sm" value={image.kind}
                  onChange={(e) => onChange(images.map((x, i) => (i === index ? { ...x, kind: e.target.value as ProductImage["kind"] } : x)))}
                >
                  <option value="photo">Shop photo</option>
                  <option value="studio">Illustration</option>
                </select>
              </label>
              <div className="adm-picture-actions">
                <button type="button" className="adm-mini" onClick={() => move(index, index - 1)} disabled={index === 0} aria-label={`Move picture ${index + 1} earlier`}>Earlier</button>
                <button type="button" className="adm-mini" onClick={() => move(index, index + 1)} disabled={index === images.length - 1} aria-label={`Move picture ${index + 1} later`}>Later</button>
                <button type="button" className="adm-mini adm-mini-danger" onClick={() => onRemove(index)} aria-label={`Remove picture ${index + 1}`}>Remove</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {removed.length > 0 && (
        <ul className="grid gap-2" aria-label="Pictures to be removed">
          {removed.map((image, index) => (
            <li key={image.src} className="adm-removed">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={image.src} alt="" className="adm-thumb" />
              <span className="adm-grow">Removed when you save</span>
              <button type="button" className="adm-mini" onClick={() => onRestore(index)}>Undo</button>
            </li>
          ))}
        </ul>
      )}
      <div>
        <label className="btn btn-line btn-sm adm-upload" aria-disabled={Boolean(progress) || images.length >= MAX_IMAGES}>
          Add pictures
          <input
            type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only"
            disabled={Boolean(progress) || images.length >= MAX_IMAGES}
            onChange={(e) => {
              const files = [...(e.target.files ?? [])];
              e.target.value = "";
              if (files.length) void upload(files);
            }}
          />
        </label>
      </div>
      <p role="status" className="hint">{progress}</p>
      {problems.map((p) => <p key={p} className="error-text" role="alert">{p}</p>)}
      {error && <p className="error-text" data-error>{error}</p>}
    </div>
  );
}
