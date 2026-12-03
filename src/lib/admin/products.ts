import { randomBytes } from "node:crypto";
import type { Transaction } from "@libsql/client";
import { parseProduct } from "../catalog";
import { db, writeTx } from "../db";
import type { ProductImage } from "../types";
import { fieldErrors } from "./input";
import { deleteIfUnused, mediaId } from "./media";
import type { ProductForm, SaveProductResult } from "./product-form";
import { productSchema, type ProductData } from "./product-input";

export const LOW_STOCK = 3;

const SHOP_PHOTO_SUFFIX = ", photographed by the shop";

class SaveError extends Error {
  constructor(
    message: string,
    readonly field = "form",
  ) {
    super(message);
  }
}

const newId = (bytes: number) => randomBytes(bytes).toString("hex");

/** Keeps a description someone wrote; rewrites the automatic ones so they match the picture's label. */
function altText(image: ProductImage, name: string, previousName: string): string {
  const automatic = ["", name, previousName].flatMap((n) => [n, n + SHOP_PHOTO_SUFFIX]);
  if (!automatic.includes(image.alt)) return image.alt;
  return image.kind === "photo" ? name + SHOP_PHOTO_SUFFIX : name;
}

async function checkImages(tx: Transaction, images: ProductImage[], existing: ProductImage[]) {
  const kept = new Set(existing.map((i) => i.src));
  for (const image of images) {
    if (kept.has(image.src)) continue;
    const id = mediaId(image.src);
    const found = id ? (await tx.execute({ sql: "SELECT 1 FROM media WHERE id = ?", args: [id] })).rows.length : 0;
    if (!found) throw new SaveError("A picture is missing. Remove it and upload it again.", "images");
  }
}

async function saveVariants(tx: Transaction, productId: string, data: ProductData, notes: string[]) {
  const { rows } = await tx.execute({
    sql: "SELECT id, stock FROM variants WHERE product_id = ? AND archived = 0",
    args: [productId],
  });
  const current = new Map(rows.map((r) => [String(r.id), Number(r.stock)]));
  const mentioned = new Set([...data.variants.flatMap((v) => (v.id ? [v.id] : [])), ...data.removed]);
  if (mentioned.size !== current.size || [...mentioned].some((id) => !current.has(id))) {
    throw new SaveError("The options changed in another window. Reload this page, then make your changes again.", "variants");
  }

  for (const id of data.removed) {
    await tx.execute({ sql: "UPDATE variants SET archived = 1 WHERE id = ?", args: [id] });
  }

  for (const [index, v] of data.variants.entries()) {
    if (v.id === null) {
      await tx.execute({
        sql: "INSERT INTO variants (id, product_id, name, swatch, image, stock, sort) VALUES (?,?,?,?,?,?,?)",
        args: [`${productId.slice(0, 60)}--${newId(5)}`, productId, v.name, v.swatch, v.image, v.stock, index],
      });
      continue;
    }
    // Apply the owner's change to today's figure, so sales made while the form was open still count.
    const now = current.get(v.id)!;
    const change = v.stock - v.loadedStock!;
    const next = now + change;
    const label = v.swatch === null ? "this product" : v.name;
    if (next < 0) {
      throw new SaveError(
        `Stock for ${label} changed while you were editing and is now ${now}. Reload this page and enter the new figure.`,
        `variants.${index}.stock`,
      );
    }
    if (now !== v.loadedStock) {
      notes.push(
        change === 0
          ? `Stock for ${label} changed while you were editing. It is ${next}.`
          : `Stock for ${label} changed while you were editing. Your ${change > 0 ? "addition" : "reduction"} of ${Math.abs(change)} was applied, so it is now ${next}.`,
      );
    }
    await tx.execute({
      sql: "UPDATE variants SET name = ?, swatch = ?, image = ?, sort = ?, stock = stock + ? WHERE id = ?",
      args: [v.name, v.swatch, v.image, index, change, v.id],
    });
  }
}

/** Creates or updates a product. Input is untrusted: everything is validated here. */
export async function saveProduct(input: unknown): Promise<SaveProductResult> {
  const parsed = productSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Some details need fixing. Check the marked fields.", errors: fieldErrors(parsed.error) };
  }
  const data = parsed.data;
  const notes: string[] = [];

  try {
    const id = await writeTx(async (tx) => {
      let existing: { id: string; name: string; images: ProductImage[] } | null = null;
      if (data.id !== null) {
        const { rows } = await tx.execute({ sql: "SELECT id, name, images FROM products WHERE id = ?", args: [data.id] });
        if (!rows[0]) throw new SaveError("This product no longer exists. Go back to the product list.");
        existing = { id: String(rows[0].id), name: String(rows[0].name), images: JSON.parse(String(rows[0].images)) };
      }
      const productId = existing?.id ?? `p-${newId(8)}`;
      // A name written only in Bangla gives no Latin web address, so make one up.
      let slug = data.slug || `item-${newId(4)}`;
      const taken = async (value: string) =>
        (await tx.execute({ sql: "SELECT 1 FROM products WHERE slug = ? AND id != ?", args: [value, productId] })).rows.length > 0;
      if (await taken(slug)) {
        const chosenByOwner = existing !== null || Boolean((input as { slug?: string }).slug?.trim());
        if (chosenByOwner) throw new SaveError("Another product already uses this web address. Change it.", "slug");
        slug = `${slug.slice(0, 70)}-${newId(3)}`;
      }

      await checkImages(tx, data.images, existing?.images ?? []);
      const images = data.images.map((i) => ({ src: i.src, kind: i.kind, alt: altText(i, data.name, existing?.name ?? data.name) }));
      const values = [
        slug, data.name, data.category, data.price, data.compareAt, data.summary, data.description,
        JSON.stringify(data.details), JSON.stringify(images), data.featured ? 1 : 0, data.active ? 1 : 0, data.sort,
      ];

      if (existing) {
        await tx.execute({
          sql: `UPDATE products SET slug = ?, name = ?, category = ?, price = ?, compare_at = ?, summary = ?, description = ?,
                details = ?, images = ?, featured = ?, active = ?, sort = ? WHERE id = ?`,
          args: [...values, productId],
        });
      } else {
        if (data.variants.some((v) => v.id !== null) || data.removed.length) throw new SaveError("Reload this page and try again.");
        await tx.execute({
          sql: `INSERT INTO products (slug, name, category, price, compare_at, summary, description, details, images,
                featured, active, sort, id, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          args: [...values, productId, new Date().toISOString()],
        });
      }

      await saveVariants(tx, productId, data, notes);
      const kept = new Set(images.map((i) => i.src));
      await deleteIfUnused(tx, (existing?.images ?? []).map((i) => i.src).filter((src) => !kept.has(src)));
      return productId;
    });
    return { ok: true, product: (await getProductForm(id))!, notes };
  } catch (error) {
    if (!(error instanceof SaveError)) throw error;
    return { ok: false, message: error.message, errors: { [error.field]: error.message } };
  }
}

export async function getProductForm(id: string): Promise<ProductForm | null> {
  const client = await db();
  const [product, variants] = await client.batch(
    [
      { sql: "SELECT * FROM products WHERE id = ?", args: [id] },
      { sql: "SELECT * FROM variants WHERE product_id = ? AND archived = 0 ORDER BY sort", args: [id] },
    ],
    "read",
  );
  if (!product.rows[0]) return null;
  const p = parseProduct(product.rows[0], []);
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    category: p.category,
    price: String(p.price),
    compareAt: p.compareAt === null ? "" : String(p.compareAt),
    summary: p.summary,
    description: p.description,
    details: p.details.join("\n"),
    featured: p.featured,
    active: p.active,
    sort: String(p.sort),
    images: p.images,
    variants: variants.rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      swatch: r.swatch == null ? null : String(r.swatch),
      image: r.image == null ? null : String(r.image),
      stock: String(Number(r.stock)),
      loadedStock: Number(r.stock),
    })),
    removed: [],
  };
}

export async function nextSort(): Promise<number> {
  const client = await db();
  const { rows } = await client.execute("SELECT COALESCE(MAX(sort), -1) + 1 AS n FROM products");
  return Number(rows[0].n);
}

export async function lowStockItems(limit = 30) {
  const client = await db();
  const { rows } = await client.execute({
    sql: `SELECT p.id AS product_id, p.name, v.id AS variant_id, v.name AS variant_name, v.swatch, v.stock
          FROM variants v JOIN products p ON p.id = v.product_id
          WHERE v.archived = 0 AND p.active = 1 AND v.stock <= ?
          ORDER BY v.stock, p.sort, v.sort LIMIT ?`,
    args: [LOW_STOCK, limit],
  });
  return rows.map((r) => ({
    productId: String(r.product_id),
    variantId: String(r.variant_id),
    name: String(r.name),
    variantName: r.swatch == null ? null : String(r.variant_name),
    swatch: r.swatch == null ? null : String(r.swatch),
    stock: Number(r.stock),
  }));
}
