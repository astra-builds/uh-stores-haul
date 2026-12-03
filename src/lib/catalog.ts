import type { Row } from "@libsql/client";
import { db } from "./db";
import { releaseStaleGatewayOrders } from "./orders";
import type { CategoryId, Product, Variant } from "./types";

export function parseProduct(row: Row, variants: Variant[]): Product {
  return {
    id: String(row.id),
    slug: String(row.slug),
    name: String(row.name),
    category: String(row.category) as CategoryId,
    price: Number(row.price),
    compareAt: row.compare_at == null ? null : Number(row.compare_at),
    summary: String(row.summary),
    description: String(row.description),
    details: JSON.parse(String(row.details)),
    images: JSON.parse(String(row.images)),
    featured: Boolean(row.featured),
    active: Boolean(row.active),
    sort: Number(row.sort),
    variants,
  };
}

const parseVariant = (row: Row): Variant => ({
  id: String(row.id),
  name: String(row.name),
  swatch: row.swatch == null ? null : String(row.swatch),
  image: row.image == null ? null : String(row.image),
  stock: Number(row.stock),
});

export type ProductSort = "featured" | "price-asc" | "price-desc" | "name";

export type ProductQuery = {
  category?: CategoryId;
  search?: string;
  sort?: ProductSort;
  featured?: boolean;
  /** Include products hidden from shoppers. Admin only. */
  includeHidden?: boolean;
  limit?: number;
};

const ORDER_BY: Record<ProductSort, string> = {
  featured: "featured DESC, sort ASC",
  "price-asc": "price ASC, sort ASC",
  "price-desc": "price DESC, sort ASC",
  name: "name COLLATE NOCASE ASC",
};

/**
 * Abandoned online orders are also released while people browse. Otherwise the last piece would
 * look sold out, nobody could order it, and only a new order or the owner would free it.
 */
export async function freeAbandonedStock(): Promise<void> {
  // A page can still be shown if this fails.
  await releaseStaleGatewayOrders().catch((error) => console.error("[stock] could not release abandoned orders", error));
}

async function attachVariants(rows: Row[]): Promise<Product[]> {
  if (!rows.length) return [];
  const client = await db();
  const ids = rows.map((r) => String(r.id));
  const result = await client.execute({
    sql: `SELECT * FROM variants WHERE archived = 0 AND product_id IN (${ids.map(() => "?").join(",")}) ORDER BY sort`,
    args: ids,
  });
  const byProduct = new Map<string, Variant[]>();
  for (const row of result.rows) {
    const key = String(row.product_id);
    byProduct.set(key, [...(byProduct.get(key) ?? []), parseVariant(row)]);
  }
  return rows.map((r) => parseProduct(r, byProduct.get(String(r.id)) ?? []));
}

export async function listProducts(query: ProductQuery = {}): Promise<Product[]> {
  const where: string[] = [];
  const args: (string | number)[] = [];
  if (!query.includeHidden) where.push("active = 1");
  if (query.category) {
    where.push("category = ?");
    args.push(query.category);
  }
  if (query.featured) where.push("featured = 1");
  const search = query.search?.trim().slice(0, 60);
  if (search) {
    where.push("(name LIKE ? ESCAPE '\\' OR summary LIKE ? ESCAPE '\\' OR category LIKE ? ESCAPE '\\')");
    const like = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
    args.push(like, like, like);
  }
  let sql = `SELECT * FROM products ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY ${ORDER_BY[query.sort ?? "featured"]}`;
  if (query.limit) {
    sql += " LIMIT ?";
    args.push(query.limit);
  }
  await freeAbandonedStock();
  const client = await db();
  return attachVariants((await client.execute({ sql, args })).rows);
}

export async function getProduct(slug: string, options: { includeHidden?: boolean } = {}): Promise<Product | null> {
  await freeAbandonedStock();
  const client = await db();
  const { rows } = await client.execute({
    sql: `SELECT * FROM products WHERE slug = ? ${options.includeHidden ? "" : "AND active = 1"}`,
    args: [slug],
  });
  return (await attachVariants(rows))[0] ?? null;
}

export const totalStock = (product: Product) => product.variants.reduce((sum, v) => sum + v.stock, 0);
