import type { Metadata } from "next";
import Link from "next/link";
import { ProductCard } from "@/components/product/ProductCard";
import { SortSelect } from "@/components/shop/SortSelect";
import { listProducts, type ProductSort } from "@/lib/catalog";
import { CATEGORIES, type CategoryId } from "@/lib/types";

type Search = { category?: string; search?: string; sort?: string };

const SORTS: ProductSort[] = ["featured", "price-asc", "price-desc", "name"];

function read(params: Search) {
  const category = CATEGORIES.find((c) => c.id === params.category);
  const search = typeof params.search === "string" ? params.search.trim().slice(0, 60) : undefined;
  const sort = SORTS.find((s) => s === params.sort) ?? "featured";
  return { category, search, sort };
}

export async function generateMetadata({ searchParams }: { searchParams: Promise<Search> }): Promise<Metadata> {
  const { category, search } = read(await searchParams);
  return {
    title: category?.name ?? "Shop all",
    description: category?.blurb ?? "Every piece from UH Store's Haul, priced in taka.",
    alternates: { canonical: category ? `/shop?category=${category.id}` : "/shop" },
    robots: search ? { index: false } : undefined,
  };
}

function href(category?: CategoryId, search?: string, sort?: ProductSort) {
  const q = new URLSearchParams();
  if (category) q.set("category", category);
  if (search) q.set("search", search);
  if (sort && sort !== "featured") q.set("sort", sort);
  return q.size ? `/shop?${q}` : "/shop";
}

export default async function Shop({ searchParams }: { searchParams: Promise<Search> }) {
  const raw = await searchParams;
  const { category, search, sort } = read(raw);
  const products = await listProducts({ category: category?.id, search, sort });

  return (
    <div className="shell pt-32 pb-28 md:pt-40">
      <header className="grid gap-6 md:grid-cols-[1fr_minmax(0,22rem)] md:items-end">
        <div>
          <h1 className="t-1">{category?.name ?? "The whole haul"}</h1>
          <p className="t-lead mt-3 text-muted">{category?.blurb ?? "Every piece we have right now."}</p>
        </div>
        <form action="/shop" role="search" className="flex gap-2">
          {category && <input type="hidden" name="category" value={category.id} />}
          <label htmlFor="q" className="sr-only">Search products</label>
          <input key={search ?? ""} id="q" name="search" type="search" defaultValue={search} placeholder="Search, for example pearl" maxLength={60} autoFocus={raw.search === ""} className="input !rounded-full !px-5" />
          <button type="submit" className="btn btn-primary">Search</button>
        </form>
      </header>

      <nav aria-label="Categories" className="chips mt-10">
        <Link href={href(undefined, search, sort)} aria-current={!category ? "page" : undefined} className="chip">All</Link>
        {CATEGORIES.map((c) => (
          <Link key={c.id} href={href(c.id, search, sort)} aria-current={category?.id === c.id ? "page" : undefined} className="chip">{c.name}</Link>
        ))}
      </nav>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5">
        <p className="text-muted" role="status">
          {products.length} {products.length === 1 ? "piece" : "pieces"}
          {search ? ` matching “${search}”` : ""}
        </p>
        <SortSelect value={sort} />
      </div>

      {products.length ? (
        <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 md:gap-x-6 md:gap-y-14 xl:grid-cols-4">
          {products.map((p, i) => <li key={p.id}><ProductCard product={p} priority={i < 4} /></li>)}
        </ul>
      ) : (
        <div className="grid justify-items-center gap-4 py-24 text-center">
          <h2 className="t-2">Nothing matches yet</h2>
          <p className="max-w-md text-muted">Try a shorter word such as “bag” or “ring”, or look through everything.</p>
          <Link href="/shop" className="btn btn-primary">Show everything</Link>
        </div>
      )}
    </div>
  );
}
