import Image from "next/image";
import Link from "next/link";
import { totalStock } from "@/lib/catalog";
import { formatBDT } from "@/lib/money";
import type { Product } from "@/lib/types";

export function ProductCard({ product, sizes = "(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 320px", priority = false }: { product: Product; sizes?: string; priority?: boolean }) {
  const [first, second] = product.images;
  const soldOut = totalStock(product) === 0;
  const swatches = product.variants.filter((v) => v.swatch);
  return (
    <Link href={`/product/${product.slug}`} className="piece group block">
      <div className="piece-frame">
        {first && <Image src={first.src} alt={product.name} fill sizes={sizes} priority={priority} className="object-cover" />}
        {/* On hover, show the shop's own photo of the same piece. */}
        {second && <Image src={second.src} alt="" fill sizes={sizes} className="piece-second object-cover" />}
        {soldOut && <span className="absolute top-3 left-3 rounded-full bg-porcelain px-3 py-1 text-sm font-medium text-hibiscus">Sold out</span>}
      </div>
      <div className="mt-3.5 grid gap-0.5">
        <h3 className="font-body text-[1.05rem] leading-snug font-medium group-hover:underline group-hover:decoration-gold group-hover:underline-offset-4">{product.name}</h3>
        <p className="flex flex-wrap items-center justify-between gap-2">
          <span>
            <span className="price text-[1.1rem]">{formatBDT(product.price)}</span>
            {product.compareAt && product.compareAt > product.price && <s className="ml-2 text-sm text-muted">{formatBDT(product.compareAt)}</s>}
          </span>
          {swatches.length > 1 && (
            <span className="flex items-center gap-1" aria-label={`${swatches.length} colours`}>
              {swatches.slice(0, 5).map((v) => <span key={v.id} className="size-3 rounded-full border border-ink/15" style={{ background: v.swatch! }} />)}
              {swatches.length > 5 && <span className="text-xs text-muted">+{swatches.length - 5}</span>}
            </span>
          )}
        </p>
      </div>
    </Link>
  );
}
