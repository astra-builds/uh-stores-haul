import type { MetadataRoute } from "next";
import { listProducts } from "@/lib/catalog";
import { siteUrl } from "@/lib/site";
import { CATEGORIES } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const products = await listProducts();
  return [
    { url: base },
    { url: `${base}/shop` },
    ...CATEGORIES.map((c) => ({ url: `${base}/shop?category=${c.id}` })),
    ...products.map((p) => ({ url: `${base}/product/${p.slug}` })),
    { url: `${base}/delivery` },
  ];
}
