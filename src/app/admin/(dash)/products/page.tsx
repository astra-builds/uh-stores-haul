import type { Metadata } from "next";
import Link from "next/link";
import { LOW_STOCK } from "@/lib/admin/products";
import { requireAdmin } from "@/lib/admin/session";
import { listProducts, totalStock } from "@/lib/catalog";
import { formatBDT } from "@/lib/money";
import { CATEGORIES } from "@/lib/types";

export const metadata: Metadata = { title: "Products" };

type Params = Promise<Record<string, string | string[] | undefined>>;

export default async function ProductsPage({ searchParams }: { searchParams: Params }) {
  await requireAdmin();
  const params = await searchParams;
  const one = (key: string) => (typeof params[key] === "string" ? (params[key] as string) : "");
  const search = one("q").trim().slice(0, 60);
  const category = CATEGORIES.find((c) => c.id === one("category"))?.id;
  const show = ["visible", "hidden", "low"].includes(one("show")) ? one("show") : "";

  const all = await listProducts({ includeHidden: true, search, category });
  const products = all
    .filter((p) =>
      show === "visible" ? p.active : show === "hidden" ? !p.active : show === "low" ? p.variants.some((v) => v.stock <= LOW_STOCK) : true,
    )
    .sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
  const filtered = Boolean(search || category || show);

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="t-2">Products</h1>
        <Link href="/admin/products/new" className="btn btn-primary btn-sm">Add a product</Link>
      </div>

      <form className="adm-filters" action="/admin/products" key={`${search}|${category}|${show}`}>
        <div className="field adm-grow">
          <label className="label" htmlFor="q">Search</label>
          <input className="input" id="q" name="q" type="search" defaultValue={search} placeholder="Product name" />
        </div>
        <div className="field">
          <label className="label" htmlFor="category">Category</label>
          <select className="input" id="category" name="category" defaultValue={category ?? ""}>
            <option value="">All categories</option>
            {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div className="field">
          <label className="label" htmlFor="show">Show</label>
          <select className="input" id="show" name="show" defaultValue={show}>
            <option value="">Everything</option>
            <option value="visible">In the shop</option>
            <option value="hidden">Hidden</option>
            <option value="low">Running low</option>
          </select>
        </div>
        <button type="submit" className="btn btn-primary btn-sm adm-filter-go">Show products</button>
      </form>

      <p className="hint" role="status">{products.length} {products.length === 1 ? "product" : "products"}{filtered ? " match" : ""}</p>

      {products.length ? (
        <ul className="panel adm-rows">
          {products.map((p) => {
            const stock = totalStock(p);
            return (
              <li key={p.id}>
                <Link href={`/admin/products/${p.id}`} className="adm-item adm-item-link">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {p.images[0] ? <img src={p.images[0].src} alt="" className="adm-thumb" loading="lazy" /> : <span className="adm-thumb" />}
                  <span className="min-w-0">
                    <span className="block font-semibold leading-snug">{p.name}</span>
                    <span className="hint block">{CATEGORIES.find((c) => c.id === p.category)?.name ?? p.category}</span>
                    <span className="mt-1 flex flex-wrap gap-1.5">
                      {!p.active && <span className="adm-chip" data-status="cancelled">Hidden</span>}
                      {p.featured && <span className="adm-chip">Featured</span>}
                      {!p.images.length && <span className="adm-chip" data-payment="review">No picture</span>}
                    </span>
                  </span>
                  <span className="text-right">
                    <span className="block font-semibold tabular-nums">{formatBDT(p.price)}</span>
                    <span className={stock ? "hint block" : "error-text block"}>{stock ? `${stock} in stock` : "Sold out"}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="panel adm-empty">
          <p className="font-semibold">{filtered ? "No products match." : "No products yet."}</p>
          {filtered ? <Link href="/admin/products" className="link">Show all products</Link> : <Link href="/admin/products/new" className="link">Add your first product</Link>}
        </div>
      )}
    </div>
  );
}
