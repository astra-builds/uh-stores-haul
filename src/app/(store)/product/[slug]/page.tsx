import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ProductCard } from "@/components/product/ProductCard";
import { ProductView } from "@/components/product/ProductView";
import { getProduct, listProducts, totalStock } from "@/lib/catalog";
import { formatBDT } from "@/lib/money";
import { availablePaymentMethods } from "@/lib/orders";
import { getSettings } from "@/lib/settings";
import { SITE, siteUrl } from "@/lib/site";
import { CATEGORIES } from "@/lib/types";
import { orderNumber } from "@/lib/whatsapp-order";

type Props = { params: Promise<{ slug: string }> };

const load = cache((slug: string) => getProduct(slug));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = await load((await params).slug);
  if (!product) return { title: "Product not found" };
  return {
    title: product.name,
    description: `${product.summary} ${formatBDT(product.price)} at ${SITE.name}.`,
    alternates: { canonical: `/product/${product.slug}` },
    openGraph: { title: product.name, description: product.summary, images: product.images[0] ? [product.images[0].src] : undefined },
  };
}

export default async function ProductPage({ params }: Props) {
  const product = await load((await params).slug);
  if (!product) notFound();
  const category = CATEGORIES.find((c) => c.id === product.category);
  const [same, settings] = await Promise.all([listProducts({ category: product.category }), getSettings()]);
  let related = same.filter((p) => p.id !== product.id);
  if (related.length < 4) {
    const more = await listProducts({ featured: true });
    related = [...related, ...more.filter((p) => p.id !== product.id && !related.some((r) => r.id === p.id))];
  }
  const methods = availablePaymentMethods(settings);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description,
    image: product.images.map((i) => new URL(i.src, siteUrl()).href),
    brand: { "@type": "Brand", name: SITE.name },
    offers: {
      "@type": "Offer",
      price: product.price,
      priceCurrency: "BDT",
      availability: totalStock(product) > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      url: `${siteUrl()}/product/${product.slug}`,
    },
  };

  return (
    <div className="shell pt-28 pb-28 md:pt-32">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap gap-2 text-sm text-muted">
        <Link href="/shop" className="link">Shop</Link>
        <span aria-hidden="true">/</span>
        {category && <Link href={`/shop?category=${category.id}`} className="link">{category.name}</Link>}
      </nav>

      <ProductView
        key={product.id}
        product={product}
        whatsapp={orderNumber()}
        categoryName={category?.name ?? "the shop"}
        delivery={
          <dl className="panel grid divide-y divide-line">
            <div className="flex justify-between gap-4 px-5 py-3.5">
              <dt>Inside Dhaka, {settings.etaDhaka}</dt>
              <dd className="price">{formatBDT(settings.deliveryDhaka)}</dd>
            </div>
            <div className="flex justify-between gap-4 px-5 py-3.5">
              <dt>Outside Dhaka, {settings.etaOutside}</dt>
              <dd className="price">{formatBDT(settings.deliveryOutside)}</dd>
            </div>
            {!orderNumber() && methods.includes("cod") && <div className="px-5 py-3.5 text-muted">You can pay in cash when it arrives.</div>}
          </dl>
        }
      />

      {related.length > 0 && (
        <section className="mt-28">
          <h2 className="t-2">Goes well with</h2>
          <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-4 md:gap-x-6">
            {related.slice(0, 4).map((p) => <li key={p.id}><ProductCard product={p} /></li>)}
          </ul>
        </section>
      )}
    </div>
  );
}
