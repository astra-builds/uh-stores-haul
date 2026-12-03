import { randomBytes } from "node:crypto";
import type { Transaction } from "@libsql/client";
import { db, writeTx } from "../db";
import { MAX_IMAGE_BYTES } from "./product-form";

export type ImageMime = "image/jpeg" | "image/png" | "image/webp";

export const MEDIA_PREFIX = "/api/media/";
const MEDIA_ID = /^[a-f0-9]{32}$/;
/** Pictures uploaded but never saved onto a product are cleared after this long. */
const ORPHAN_HOURS = 24;

const startsWith = (bytes: Uint8Array, signature: number[], at = 0) => signature.every((b, i) => bytes[at + i] === b);

/** Trusts the file's own first bytes, never the name or type the browser claims. */
export function sniffImage(bytes: Uint8Array): ImageMime | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  // "RIFF", four bytes of length, then "WEBP".
  if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)) return "image/webp";
  return null;
}

export class ImageError extends Error {}

export async function storeImage(bytes: Uint8Array): Promise<string> {
  if (!bytes.length) throw new ImageError("That file is empty. Choose another picture.");
  if (bytes.length > MAX_IMAGE_BYTES) throw new ImageError("That picture is larger than 4 MB. Choose a smaller one.");
  const mime = sniffImage(bytes);
  if (!mime) throw new ImageError("Use a JPG, PNG or WebP picture.");
  const id = randomBytes(16).toString("hex");
  await writeTx(async (tx) => {
    await deleteUnused(tx, new Date(Date.now() - ORPHAN_HOURS * 3_600_000).toISOString());
    await tx.execute({
      sql: "INSERT INTO media (id, mime, data, created_at) VALUES (?,?,?,?)",
      args: [id, mime, bytes, new Date().toISOString()],
    });
  });
  return MEDIA_PREFIX + id;
}

export const mediaId = (src: string) => {
  const id = src.startsWith(MEDIA_PREFIX) ? src.slice(MEDIA_PREFIX.length) : "";
  return MEDIA_ID.test(id) ? id : null;
};

export async function readMedia(id: string): Promise<{ mime: string; data: Uint8Array<ArrayBuffer> } | null> {
  if (!MEDIA_ID.test(id)) return null;
  const client = await db();
  const { rows } = await client.execute({ sql: "SELECT mime, data FROM media WHERE id = ?", args: [id] });
  if (!rows[0]) return null;
  return { mime: String(rows[0].mime), data: new Uint8Array(rows[0].data as ArrayBuffer) };
}

// A picture stays while any product, option or past order still points at it.
const UNUSED = `NOT EXISTS (SELECT 1 FROM products WHERE instr(products.images, media.id) > 0)
  AND NOT EXISTS (SELECT 1 FROM variants WHERE instr(COALESCE(variants.image, ''), media.id) > 0)
  AND NOT EXISTS (SELECT 1 FROM orders WHERE instr(orders.items, media.id) > 0)`;

async function deleteUnused(tx: Transaction, olderThan: string) {
  await tx.execute({ sql: `DELETE FROM media WHERE created_at < ? AND ${UNUSED}`, args: [olderThan] });
}

/** Deletes pictures just taken off a product, unless something else still shows them. */
export async function deleteIfUnused(tx: Transaction, sources: string[]) {
  for (const src of sources) {
    const id = mediaId(src);
    if (id) await tx.execute({ sql: `DELETE FROM media WHERE id = ? AND ${UNUSED}`, args: [id] });
  }
}
