"use server";

import { z } from "zod";
import type { CartLine } from "@/components/cart/cart-store";
import { freeAbandonedStock } from "@/lib/catalog";
import { db } from "@/lib/db";
import type { ProductImage } from "@/lib/types";
import { MAX_LINES, MAX_QTY_PER_LINE, cartLineSchema } from "@/lib/validation";

/** Brings a saved bag up to date: current prices and stock, without anything that has gone. */
export async function quoteCart(input: { variantId: string; qty: number }[]): Promise<CartLine[]> {
  const parsed = z.array(cartLineSchema).max(MAX_LINES).safeParse(input);
  if (!parsed.success || !parsed.data.length) return [];
  await freeAbandonedStock();
  const client = await db();
  const { rows } = await client.execute({
    sql: `SELECT v.id AS variant_id, v.name AS variant_name, v.image AS variant_image, v.swatch, v.stock,
            p.slug, p.name, p.price, p.images
          FROM variants v JOIN products p ON p.id = v.product_id
          WHERE v.archived = 0 AND p.active = 1 AND v.id IN (${parsed.data.map(() => "?").join(",")})`,
    args: parsed.data.map((l) => l.variantId),
  });
  return parsed.data.flatMap((line) => {
    const row = rows.find((r) => r.variant_id === line.variantId);
    if (!row || Number(row.stock) < 1) return [];
    const images: ProductImage[] = JSON.parse(String(row.images));
    const max = Number(row.stock);
    return [
      {
        variantId: line.variantId,
        slug: String(row.slug),
        name: String(row.name),
        variantName: row.swatch == null ? null : String(row.variant_name),
        price: Number(row.price),
        image: row.variant_image == null ? (images[0]?.src ?? "") : String(row.variant_image),
        max,
        qty: Math.min(line.qty, max, MAX_QTY_PER_LINE),
      },
    ];
  });
}
